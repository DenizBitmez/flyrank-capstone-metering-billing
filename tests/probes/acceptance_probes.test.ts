import request from 'supertest';
import { createApp } from '../../src/app';
import { getDatabase, closeDatabase } from '../../src/db';
import { seedDatabase } from '../../src/db/seed';

describe('Layer 2 Acceptance Probes (Probes 1 to 5)', () => {
  let app: ReturnType<typeof createApp>;
  const dbPath = ':memory:';

  beforeEach(() => {
    closeDatabase();
    getDatabase(dbPath);
    seedDatabase(dbPath);
    app = createApp();
  });

  afterAll(() => {
    closeDatabase();
  });

  /**
   * PROBE 1: Send the same billable request twice with one idempotency key
   * -> exactly one usage event; the second response mirrors the first.
   */
  test('PROBE 1 - Idempotency guarantees exactly-once usage recording', async () => {
    const idempotencyKey = 'probe-1-idempotency-key-unique-999';
    const payload = {
      tenant_id: 'tenant-free-001',
      event_type: 'api_call',
      api_calls: 10,
    };

    // First Call
    const res1 = await request(app)
      .post('/generate')
      .set('Idempotency-Key', idempotencyKey)
      .send(payload);

    expect(res1.status).toBe(200);
    expect(res1.body.success).toBe(true);
    expect(res1.body.idempotent_replay).toBe(false);

    // Second Call with SAME Idempotency-Key
    const res2 = await request(app)
      .post('/generate')
      .set('Idempotency-Key', idempotencyKey)
      .send(payload);

    expect(res2.status).toBe(200);
    expect(res2.body.success).toBe(true);
    expect(res2.body.idempotent_replay).toBe(true);
    expect(res2.body.event_id).toBe(res1.body.event_id);

    // Verify DB usage event count
    const db = getDatabase(dbPath);
    const events = db
      .prepare('SELECT * FROM usage_events WHERE idempotency_key = ?')
      .all(idempotencyKey);
    expect(events.length).toBe(1);
  });

  /**
   * PROBE 2: Drive a tenant to its exact quota
   * -> the request at the boundary behaves per documented rule; the one after returns 429/402.
   */
  test('PROBE 2 - Quota enforcement returns 429 when quota limit is exceeded', async () => {
    // tenant-near-quota-002 was seeded with 999 API calls (Free limit is 1,000)
    // 1. Call at exact boundary (1 call) -> total becomes 1,000 -> Allowed (200 OK)
    const boundaryRes = await request(app)
      .post('/generate')
      .set('Idempotency-Key', 'probe-2-boundary-key-1000')
      .send({
        tenant_id: 'tenant-near-quota-002',
        event_type: 'api_call',
        api_calls: 1,
      });

    expect(boundaryRes.status).toBe(200);
    expect(boundaryRes.body.success).toBe(true);

    // 2. Call after boundary (1 call) -> total would be 1,001 -> Blocked (429 Too Many Requests)
    const exceededRes = await request(app)
      .post('/generate')
      .set('Idempotency-Key', 'probe-2-exceeded-key-1001')
      .send({
        tenant_id: 'tenant-near-quota-002',
        event_type: 'api_call',
        api_calls: 1,
      });

    expect(exceededRes.status).toBe(429);
    expect(exceededRes.body.success).toBe(false);
    expect(exceededRes.body.error).toBe('quota_exceeded');
    expect(exceededRes.body.message).toContain('API call quota exceeded');
  });

  /**
   * PROBE 3: Complete a Stripe test Checkout
   * -> the webhook flips the tenant Free -> Pro; GET /usage shows the new limits.
   */
  test('PROBE 3 - Verified Stripe Webhook upgrades tenant Free to Pro', async () => {
    // Initial status: Free plan (limit 1,000)
    const initialUsage = await request(app)
      .get('/usage')
      .set('X-Tenant-Id', 'tenant-free-001');
    expect(initialUsage.body.plan).toBe('Free');
    expect(initialUsage.body.limits.api_calls).toBe(1_000);

    // Simulate Stripe Webhook checkout.session.completed
    const webhookPayload = JSON.stringify({
      id: 'evt_stripe_test_checkout_001',
      type: 'checkout.session.completed',
      data: {
        object: {
          client_reference_id: 'tenant-free-001',
          subscription: 'sub_stripe_pro_123',
          customer_email: 'free@acme.com',
        },
      },
    });

    const webhookRes = await request(app)
      .post('/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 'mock_signature')
      .send(webhookPayload);

    expect(webhookRes.status).toBe(200);

    // GET /usage now shows Pro plan (limit 50,000)
    const updatedUsage = await request(app)
      .get('/usage')
      .set('X-Tenant-Id', 'tenant-free-001');
    expect(updatedUsage.body.plan).toBe('Pro');
    expect(updatedUsage.body.limits.api_calls).toBe(50_000);
    expect(updatedUsage.body.limits.ai_tokens).toBe(5_000_000);
  });

  /**
   * PROBE 4: Send a forged webhook (bad signature) -> 400, nothing changes. Replay a real event twice -> processed once.
   */
  test('PROBE 4 - Rejects forged webhooks and deduplicates event replays', async () => {
    // 1. Send forged webhook (bad signature)
    const forgedRes = await request(app)
      .post('/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 'invalid_signature')
      .send(JSON.stringify({ id: 'evt_forged_1', type: 'checkout.session.completed' }));

    expect(forgedRes.status).toBe(400);

    // 2. Process valid event first time
    const eventPayload = JSON.stringify({
      id: 'evt_valid_replay_100',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_test_pro_003',
          customer: 'cus_test_pro_003',
          status: 'active',
        },
      },
    });

    const firstRun = await request(app)
      .post('/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 'mock_signature')
      .send(eventPayload);

    expect(firstRun.status).toBe(200);
    expect(firstRun.body.duplicate).toBe(false);

    // 3. Replay exact same event second time -> deduplicated and ignored
    const secondRun = await request(app)
      .post('/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 'mock_signature')
      .send(eventPayload);

    expect(secondRun.status).toBe(200);
    expect(secondRun.body.duplicate).toBe(true);
  });

  /**
   * PROBE 5: Run the pinned pricing tests
   * -> cached-input and reasoning-token rules produce the exact expected totals; GET /usage matches.
   */
  test('PROBE 5 - Cost calculation engine produces exact expected totals on GET /usage', async () => {
    // Record AI token usage event
    const meterRes = await request(app)
      .post('/api/v1/meter')
      .set('Idempotency-Key', 'probe-5-pricing-test-key-555')
      .send({
        tenant_id: 'tenant-pro-003',
        event_type: 'ai_tokens',
        api_calls: 10, // $0.010
        input_tokens: 100_000, // $0.250
        cached_input_tokens: 100_000, // $0.125
        output_tokens: 50_000, // $0.500
        reasoning_tokens: 50_000, // $0.500 (billed as output)
      });

    expect(meterRes.status).toBe(200);

    // Fetch GET /usage rollup
    const usageRes = await request(app)
      .get('/api/v1/usage')
      .set('X-Tenant-Id', 'tenant-pro-003');

    expect(usageRes.status).toBe(200);
    expect(usageRes.body.usage.input_tokens).toBe(100_000);
    expect(usageRes.body.usage.cached_input_tokens).toBe(100_000);
    expect(usageRes.body.usage.output_tokens).toBe(50_000);
    expect(usageRes.body.usage.reasoning_tokens).toBe(50_000);

    // Expected costs:
    // API Calls: 10 * $0.001 = $0.01
    // Input: 100k / 1M * $2.50 = $0.25
    // Cached Input: 100k / 1M * $1.25 = $0.125
    // Output: 50k / 1M * $10.00 = $0.50
    // Reasoning: 50k / 1M * $10.00 = $0.50
    // Total = $0.01 + $0.25 + $0.125 + $0.50 + $0.50 = $1.385 USD
    expect(usageRes.body.cost.total_cost_usd).toBe(1.385);
  });
});
