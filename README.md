# FlyRank Capstone — Usage Metering & Billing Engine

An idempotent, production-grade Usage Metering and Billing Engine built with Node.js, Express, TypeScript, SQLite, and Stripe integration in test mode.

---

## 🏛️ Architecture Overview

```
                                 Client / API Consumer
                                           │
                    ┌──────────────────────┴──────────────────────┐
                    ▼                                             ▼
          POST /api/v1/meter                             GET /api/v1/usage
        (Idempotency-Key Header)                       (Monthly Rollup & Cost)
                    │                                             │
                    ▼                                             ▼
         Metering & Quota Service                       Billing & Cost Engine
         ┌──────────────────────┐                       ┌─────────────────────┐
         │ 1. Idempotency Check │                       │ - Integer Math      │
         │ 2. Status Guard      │                       │ - Cached Input (50%)│
         │ 3. Quota Boundary    │                       │ - Reasoning Tokens  │
         │ 4. Record Usage Event│                       └─────────────────────┘
         └──────────┬───────────┘                                 ▲
                    │                                             │
                    ▼                                             │
      ┌──────────────────────────┐                      Stripe Signed Webhooks
      │ Persistent SQLite DB     │◀───────────────────────────────┤
      │ - tenants                │                     POST /webhooks/stripe
      │ - usage_events           │                     - Signature Verify
      │ - idempotency_records    │                     - Deduplication ID
      │ - processed_webhooks     │                     - Plan Sync (Free -> Pro)
      └──────────────────────────┘
```

---

## 🎯 Features & Guarantees

1. **Exactly-Once Metering**: Requests with the same `Idempotency-Key` return the original response without double-counting usage events.
2. **Honest Quota Enforcement**:
   - `429 Too Many Requests`: When monthly API call limits or AI token limits are reached.
   - `402 Payment Required`: When tenant subscription is `canceled` or `past_due`.
3. **Micro-Cent Precision Money Math**:
   - Stored in micro-cents (`1 USD = 100,000,000 micro-cents`) to avoid floating-point inaccuracies.
   - **Cached Input Tokens**: 50% discount ($1.25 / 1M tokens).
   - **Reasoning Tokens**: Priced as output tokens ($10.00 / 1M tokens).
4. **Stripe Test Mode Integration**:
   - Signature verification using raw body buffers.
   - Stripe event deduplication using `event.id`.
   - Automatic plan upgrade (`Free` -> `Pro`) on `checkout.session.completed` / `customer.subscription.updated`.

---

## ⚡ Quick Start

### 1. Prerequisites
- Node.js (v18+) & npm

### 2. Installation
```bash
npm install
```

### 3. Environment Setup
Copy the `.env.example` template:
```bash
cp .env.example .env
```

### 4. Database Seeding
```bash
npm run seed
```

### 5. Running the Engine
```bash
npm start
```
Server starts on `http://localhost:3000`.

---

## 🧪 Running Automated Tests

Run the full test suite including unit cost tests and all 5 Layer 2 Acceptance Probes:

```bash
npm test
```

### Probes Summary:
- **Probe 1**: Idempotency retry deduplication test.
- **Probe 2**: Quota boundary 429 response test.
- **Probe 3**: Verified Stripe webhook subscription upgrade test.
- **Probe 4**: Webhook signature verification and replay deduplication test.
- **Probe 5**: Pinned cost calculation rollup test on `GET /usage`.

---

## 📡 API Endpoints Summary

| Method | Endpoint | Headers / Params | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/meter` | `Idempotency-Key`, `X-Tenant-Id` | Meter usage event & enforce quota |
| `POST` | `/generate` | `Idempotency-Key`, `X-Tenant-Id` | Alias billable endpoint for testing |
| `GET` | `/api/v1/usage` | `X-Tenant-Id` | Get current monthly rollup, usage, & itemized cost |
| `GET` | `/usage` | `X-Tenant-Id` | Alias rollup endpoint |
| `POST` | `/api/v1/checkout/session` | `X-Tenant-Id` | Create Stripe Checkout session for Pro upgrade |
| `POST` | `/webhooks/stripe` | `Stripe-Signature` | Signature-verified webhook receiver |

---

## 📝 Limitations & Trade-offs
- In-memory SQLite / local file database is used for zero-dependency instant test evaluation. Production setups can swap database layer to PostgreSQL via Docker without altering service logic.
- Stripe Test Mode keys are simulated in testing environments for offline probe execution.
