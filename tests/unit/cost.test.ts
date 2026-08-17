import { calculateUsageCost } from '../../src/services/cost.service';
import { PRICING_CONFIG } from '../../src/config/pricing.config';

describe('Cost Calculation Engine Unit Tests', () => {
  test('calculates API calls cost accurately with integer micro-cents', () => {
    // 100 API calls @ $0.001 per call = $0.1000 USD
    const cost = calculateUsageCost(100, 0, 0, 0, 0);
    expect(cost.api_calls_usd).toBe(0.1);
    expect(cost.total_cost_usd).toBe(0.1);
    expect(cost.total_cost_micro_cents).toBe(10_000_000);
  });

  test('calculates AI token pricing correctly according to rules', () => {
    // Standard Input: 1,000,000 tokens @ $2.50 = $2.50
    // Cached Input: 1,000,000 tokens @ $1.25 = $1.25
    // Output Tokens: 1,000,000 tokens @ $10.00 = $10.00
    // Reasoning Tokens: 1,000,000 tokens @ $10.00 = $10.00
    const cost = calculateUsageCost(0, 1_000_000, 1_000_000, 1_000_000, 1_000_000);

    expect(cost.input_tokens_usd).toBe(2.5);
    expect(cost.cached_input_tokens_usd).toBe(1.25);
    expect(cost.output_tokens_usd).toBe(10.0);
    expect(cost.reasoning_tokens_usd).toBe(10.0);

    // Total = $2.50 + $1.25 + $10.00 + $10.00 = $23.75
    expect(cost.total_cost_usd).toBe(23.75);
  });

  test('verifies reasoning tokens are priced at output token rate', () => {
    const costOutput = calculateUsageCost(0, 0, 0, 500_000, 0);
    const costReasoning = calculateUsageCost(0, 0, 0, 0, 500_000);

    expect(costOutput.total_cost_micro_cents).toEqual(costReasoning.total_cost_micro_cents);
    expect(costReasoning.reasoning_tokens_usd).toBe(5.0);
  });

  test('verifies cached input tokens are 50% cheaper than standard input tokens', () => {
    const costStandard = calculateUsageCost(0, 100_000, 0, 0, 0);
    const costCached = calculateUsageCost(0, 0, 100_000, 0, 0);

    expect(costCached.total_cost_micro_cents * 2).toEqual(costStandard.total_cost_micro_cents);
  });
});
