import { Router, Request, Response } from 'express';
import { recordUsageEvent } from '../services/meter.service';

export const meterRouter = Router();

// Handle metering request (works for both POST /api/v1/meter and POST /generate)
const handleMeterRequest = (req: Request, res: Response): void => {
  const tenantId =
    (req.headers['x-tenant-id'] as string) ||
    req.body.tenant_id ||
    req.body.tenantId ||
    'tenant-free-001';

  const idempotencyKey =
    (req.headers['idempotency-key'] as string) ||
    (req.headers['x-idempotency-key'] as string) ||
    req.body.idempotency_key ||
    req.body.idempotencyKey;

  const eventType = req.body.event_type || req.body.eventType || 'api_call';
  const apiCalls = req.body.api_calls ?? req.body.apiCalls ?? (eventType === 'api_call' ? 1 : 0);
  const inputTokens = req.body.input_tokens ?? req.body.inputTokens ?? 0;
  const cachedInputTokens = req.body.cached_input_tokens ?? req.body.cachedInputTokens ?? 0;
  const outputTokens = req.body.output_tokens ?? req.body.outputTokens ?? 0;
  const reasoningTokens = req.body.reasoning_tokens ?? req.body.reasoningTokens ?? 0;

  const result = recordUsageEvent({
    tenantId,
    eventType,
    apiCalls,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningTokens,
    idempotencyKey,
  });

  res.status(result.status).json(result.body);
};

meterRouter.post('/api/v1/meter', handleMeterRequest);
meterRouter.post('/generate', handleMeterRequest);
