/**
 * Pricing Constants and Plan Definitions
 * All money math is performed in Micro-Cents (integers) to guarantee 0 floating point errors.
 * 1 USD = 100 Cents = 100,000,000 Micro-Cents.
 */

export const MICRO_CENTS_PER_USD = 100_000_000;
export const CENTS_PER_USD = 100;

export const PRICING_CONFIG = {
  // Base cost per API call: $0.001 = 100,000 micro-cents
  API_CALL_MICRO_CENTS: 100_000,

  // Token pricing per token (in micro-cents)
  // Standard Input: $2.50 / 1,000,000 tokens = 250 micro-cents per token
  INPUT_TOKEN_MICRO_CENTS: 250,

  // Cached Input: $1.25 / 1,000,000 tokens = 125 micro-cents per token (50% cheaper)
  CACHED_INPUT_TOKEN_MICRO_CENTS: 125,

  // Output Tokens: $10.00 / 1,000,000 tokens = 1,000 micro-cents per token
  OUTPUT_TOKEN_MICRO_CENTS: 1_000,

  // Reasoning Tokens: Billed as Output Tokens ($10.00 / 1M) = 1,000 micro-cents per token
  REASONING_TOKEN_MICRO_CENTS: 1_000,
};

export interface PlanQuota {
  name: 'Free' | 'Pro';
  monthly_api_calls: number;
  monthly_ai_tokens: number;
  price_usd_cents: number;
}

export const PLANS: Record<'Free' | 'Pro', PlanQuota> = {
  Free: {
    name: 'Free',
    monthly_api_calls: 1_000,
    monthly_ai_tokens: 100_000,
    price_usd_cents: 0,
  },
  Pro: {
    name: 'Pro',
    monthly_api_calls: 50_000,
    monthly_ai_tokens: 5_000_000,
    price_usd_cents: 2900, // $29.00 / month
  },
};
