import { getDatabase } from '../db';
import { getTenantById } from './tenant.service';
import { PLANS } from '../config/pricing.config';
import { randomUUID } from 'crypto';

export interface MeterRequestPayload {
  tenantId: string;
  eventType?: 'api_call' | 'ai_tokens';
  apiCalls?: number;
  inputTokens?: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  idempotencyKey: string;
}

export interface MeterResponse {
  status: number;
  body: {
    success: boolean;
    message: string;
    event_id?: string;
    idempotent_replay?: boolean;
    usage?: {
      api_calls: number;
      input_tokens: number;
      cached_input_tokens: number;
      output_tokens: number;
      reasoning_tokens: number;
      total_tokens: number;
    };
    error?: string;
  };
}

export function recordUsageEvent(
  payload: MeterRequestPayload,
  dbPath?: string
): MeterResponse {
  const db = getDatabase(dbPath);
  const {
    tenantId,
    eventType = 'api_call',
    apiCalls = 1,
    inputTokens = 0,
    cachedInputTokens = 0,
    outputTokens = 0,
    reasoningTokens = 0,
    idempotencyKey,
  } = payload;

  if (!idempotencyKey || typeof idempotencyKey !== 'string' || idempotencyKey.trim() === '') {
    return {
      status: 400,
      body: {
        success: false,
        message: 'Idempotency-Key header or property is required',
        error: 'missing_idempotency_key',
      },
    };
  }

  // 1. Idempotency Check: Return original cached response if idempotency_key was already used
  const existingRecord = db
    .prepare('SELECT response_status, response_body FROM idempotency_records WHERE idempotency_key = ?')
    .get(idempotencyKey) as { response_status: number; response_body: string } | undefined;

  if (existingRecord) {
    const parsedBody = JSON.parse(existingRecord.response_body);
    return {
      status: existingRecord.response_status,
      body: {
        ...parsedBody,
        idempotent_replay: true,
      },
    };
  }

  // 2. Fetch Tenant
  const tenant = getTenantById(tenantId, dbPath);
  if (!tenant) {
    return {
      status: 404,
      body: {
        success: false,
        message: `Tenant '${tenantId}' not found`,
        error: 'tenant_not_found',
      },
    };
  }

  // 3. Status Enforcement: Past due or canceled subscriptions
  if (tenant.status === 'canceled' || tenant.status === 'past_due') {
    const response: MeterResponse = {
      status: 402,
      body: {
        success: false,
        message: `Tenant subscription status is '${tenant.status}'. Upgrade or payment required to resume usage.`,
        error: 'payment_required',
      },
    };
    saveIdempotencyRecord(db, idempotencyKey, tenantId, response.status, response.body);
    return response;
  }

  // 4. Calculate Current Monthly Usage
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const isoMonthStart = monthStart.toISOString();

  const currentUsageRow = db
    .prepare(`
      SELECT 
        COALESCE(SUM(api_calls), 0) as used_api_calls,
        COALESCE(SUM(total_tokens), 0) as used_tokens
      FROM usage_events
      WHERE tenant_id = ? AND timestamp >= ?
    `)
    .get(tenantId, isoMonthStart) as { used_api_calls: number; used_tokens: number };

  const requestedApiCalls = apiCalls;
  const requestedTotalTokens = inputTokens + cachedInputTokens + outputTokens + reasoningTokens;

  const planInfo = PLANS[tenant.plan] || PLANS.Free;

  const projectedApiCalls = currentUsageRow.used_api_calls + requestedApiCalls;
  const projectedTokens = currentUsageRow.used_tokens + requestedTotalTokens;

  // 5. Quota Enforcement Check
  if (projectedApiCalls > planInfo.monthly_api_calls) {
    const response: MeterResponse = {
      status: 429,
      body: {
        success: false,
        message: `API call quota exceeded for plan '${tenant.plan}'. Limit: ${planInfo.monthly_api_calls}, Used: ${currentUsageRow.used_api_calls}, Requested: ${requestedApiCalls}.`,
        error: 'quota_exceeded',
      },
    };
    saveIdempotencyRecord(db, idempotencyKey, tenantId, response.status, response.body);
    return response;
  }

  if (projectedTokens > planInfo.monthly_ai_tokens) {
    const response: MeterResponse = {
      status: 429,
      body: {
        success: false,
        message: `AI token quota exceeded for plan '${tenant.plan}'. Limit: ${planInfo.monthly_ai_tokens}, Used: ${currentUsageRow.used_tokens}, Requested: ${requestedTotalTokens}.`,
        error: 'quota_exceeded',
      },
    };
    saveIdempotencyRecord(db, idempotencyKey, tenantId, response.status, response.body);
    return response;
  }

  // 6. Record Usage Event & Idempotency Record
  const eventId = `evt_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  
  db.prepare(`
    INSERT INTO usage_events (
      id, tenant_id, event_type, api_calls, input_tokens, cached_input_tokens,
      output_tokens, reasoning_tokens, total_tokens, idempotency_key, timestamp
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    eventId,
    tenantId,
    eventType,
    requestedApiCalls,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningTokens,
    requestedTotalTokens,
    idempotencyKey
  );

  const response: MeterResponse = {
    status: 200,
    body: {
      success: true,
      message: 'Usage recorded successfully',
      event_id: eventId,
      idempotent_replay: false,
      usage: {
        api_calls: requestedApiCalls,
        input_tokens: inputTokens,
        cached_input_tokens: cachedInputTokens,
        output_tokens: outputTokens,
        reasoning_tokens: reasoningTokens,
        total_tokens: requestedTotalTokens,
      },
    },
  };

  saveIdempotencyRecord(db, idempotencyKey, tenantId, response.status, response.body);
  return response;
}

function saveIdempotencyRecord(
  db: any,
  idempotencyKey: string,
  tenantId: string,
  status: number,
  body: object
): void {
  db.prepare(`
    INSERT OR REPLACE INTO idempotency_records (idempotency_key, tenant_id, response_status, response_body)
    VALUES (?, ?, ?, ?)
  `).run(idempotencyKey, tenantId, status, JSON.stringify(body));
}
