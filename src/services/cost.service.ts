import { getDatabase } from '../db';
import { PRICING_CONFIG, PLANS, MICRO_CENTS_PER_USD, CENTS_PER_USD } from '../config/pricing.config';

export interface UsageSummary {
  tenant_id: string;
  plan: 'Free' | 'Pro';
  status: string;
  period: string;
  usage: {
    api_calls: number;
    input_tokens: number;
    cached_input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
    total_tokens: number;
  };
  limits: {
    api_calls: number;
    ai_tokens: number;
  };
  cost: {
    api_calls_usd: number;
    input_tokens_usd: number;
    cached_input_tokens_usd: number;
    output_tokens_usd: number;
    reasoning_tokens_usd: number;
    total_cost_usd: number;
    total_cost_micro_cents: number;
  };
}

export function calculateUsageCost(
  apiCalls: number,
  inputTokens: number,
  cachedInputTokens: number,
  outputTokens: number,
  reasoningTokens: number
) {
  const apiCallsMicroCents = apiCalls * PRICING_CONFIG.API_CALL_MICRO_CENTS;
  const inputTokensMicroCents = inputTokens * PRICING_CONFIG.INPUT_TOKEN_MICRO_CENTS;
  const cachedInputTokensMicroCents = cachedInputTokens * PRICING_CONFIG.CACHED_INPUT_TOKEN_MICRO_CENTS;
  const outputTokensMicroCents = outputTokens * PRICING_CONFIG.OUTPUT_TOKEN_MICRO_CENTS;
  const reasoningTokensMicroCents = reasoningTokens * PRICING_CONFIG.REASONING_TOKEN_MICRO_CENTS;

  const totalMicroCents =
    apiCallsMicroCents +
    inputTokensMicroCents +
    cachedInputTokensMicroCents +
    outputTokensMicroCents +
    reasoningTokensMicroCents;

  const microCentsToUsd = (microCents: number) =>
    Number((microCents / MICRO_CENTS_PER_USD).toFixed(6));

  return {
    api_calls_usd: microCentsToUsd(apiCallsMicroCents),
    input_tokens_usd: microCentsToUsd(inputTokensMicroCents),
    cached_input_tokens_usd: microCentsToUsd(cachedInputTokensMicroCents),
    output_tokens_usd: microCentsToUsd(outputTokensMicroCents),
    reasoning_tokens_usd: microCentsToUsd(reasoningTokensMicroCents),
    total_cost_usd: Number((totalMicroCents / MICRO_CENTS_PER_USD).toFixed(4)),
    total_cost_micro_cents: totalMicroCents,
  };
}

export function getTenantUsageRollup(tenantId: string, dbPath?: string): UsageSummary {
  const db = getDatabase(dbPath);

  const tenant = db
    .prepare('SELECT id, plan, status FROM tenants WHERE id = ?')
    .get(tenantId) as { id: string; plan: 'Free' | 'Pro'; status: string } | undefined;

  if (!tenant) {
    throw new Error(`Tenant '${tenantId}' not found`);
  }

  // Calculate usage for current calendar month (YYYY-MM)
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const isoMonthStart = monthStart.toISOString();

  const usageRow = db
    .prepare(`
      SELECT 
        COALESCE(SUM(api_calls), 0) as total_api_calls,
        COALESCE(SUM(input_tokens), 0) as total_input_tokens,
        COALESCE(SUM(cached_input_tokens), 0) as total_cached_input_tokens,
        COALESCE(SUM(output_tokens), 0) as total_output_tokens,
        COALESCE(SUM(reasoning_tokens), 0) as total_reasoning_tokens,
        COALESCE(SUM(total_tokens), 0) as total_tokens
      FROM usage_events
      WHERE tenant_id = ? AND timestamp >= ?
    `)
    .get(tenantId, isoMonthStart) as {
    total_api_calls: number;
    total_input_tokens: number;
    total_cached_input_tokens: number;
    total_output_tokens: number;
    total_reasoning_tokens: number;
    total_tokens: number;
  };

  const planInfo = PLANS[tenant.plan] || PLANS.Free;
  const cost = calculateUsageCost(
    usageRow.total_api_calls,
    usageRow.total_input_tokens,
    usageRow.total_cached_input_tokens,
    usageRow.total_output_tokens,
    usageRow.total_reasoning_tokens
  );

  return {
    tenant_id: tenant.id,
    plan: tenant.plan,
    status: tenant.status,
    period: new Date().toISOString().substring(0, 7), // YYYY-MM
    usage: {
      api_calls: usageRow.total_api_calls,
      input_tokens: usageRow.total_input_tokens,
      cached_input_tokens: usageRow.total_cached_input_tokens,
      output_tokens: usageRow.total_output_tokens,
      reasoning_tokens: usageRow.total_reasoning_tokens,
      total_tokens: usageRow.total_tokens,
    },
    limits: {
      api_calls: planInfo.monthly_api_calls,
      ai_tokens: planInfo.monthly_ai_tokens,
    },
    cost,
  };
}
