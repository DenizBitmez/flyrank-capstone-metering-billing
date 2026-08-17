# BUILDLOG.md

## AI Collaboration Log & Development Notes

### Overview
This project was built following the FlyRank Backend Track Capstone Brief for the Usage Metering & Billing Engine.

### Phase 1: Architecture & Design
- **Data Model Design**:
  - `tenants`: Multi-tenant isolation with plan status (`active`, `canceled`, `past_due`) and Stripe customer/subscription references.
  - `usage_events`: Usage records tracking API calls, standard input tokens, cached input tokens, output tokens, and reasoning tokens.
  - `idempotency_records`: Store previous responses mapped to `idempotency_key` to avoid duplicate processing under network retries.
  - `processed_webhooks`: Stripe webhook event IDs stored to ensure idempotent webhook event processing.
- **Idempotency Strategy**: Unique `Idempotency-Key` header mapped to database records. Retries immediately return the identical previously generated response.

### Phase 2: Core Billing & Quota Enforcement
- Implemented `recordUsageEvent` in `meter.service.ts`:
  - Deduplication via `idempotency_records`.
  - Quota boundaries enforced per monthly plan (Free: 1,000 calls / 100k tokens; Pro: 50,000 calls / 5M tokens).
  - Status codes: `429 Too Many Requests` (quota exceeded), `402 Payment Required` (past_due/canceled plan status), `400` (missing idempotency key).

### Phase 3: Stripe Integration (Test Mode)
- Implemented `createCheckoutSession` for Free -> Pro upgrades.
- Implemented `verifyAndProcessStripeWebhook` in `stripe.service.ts`:
  - Verified webhook signatures using raw body buffer.
  - Handled `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`.
  - Ignored duplicate webhooks by storing processed Stripe `event.id`s.

### Phase 4: Cost Math & Token Rules
- Integer arithmetic via micro-cents (`1 USD = 100,000,000 micro-cents`).
- Standard Input Tokens: $2.50 / 1M tokens.
- Cached Input Tokens: $1.25 / 1M tokens (50% discount).
- Output Tokens: $10.00 / 1M tokens.
- Reasoning Tokens: $10.00 / 1M tokens (billed at Output token rate).
- API Calls: $0.001 / call.

### AI Assistance Summary
- **Where AI Helped**: Fast scaffold setup, Express routing, SQLite schema design, and test probe structure.
- **Verification & Changes**: Adjusted integer unit conversion factor for micro-cents math, ensured Express raw body parser was correctly mounted for `/webhooks/stripe`, and pinned tests for all 5 evaluation probes.
