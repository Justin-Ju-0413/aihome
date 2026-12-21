import { describe, it, expect } from 'vitest';
import { getPricingWithStatus, BUNDLED_PRICING, PROVIDER_FALLBACK_PRICING } from './pricing';

describe('pricing fallback strategy (P0-2)', () => {
  it('layer 3: bundled pricing for known models', () => {
    const result = getPricingWithStatus('claude-opus-4-7');
    expect(result.source).toBe('bundled');
    expect(result.pricing).toEqual(BUNDLED_PRICING['claude-opus-4-7']);
  });

  it('layer 4: provider fallback for unknown claude models', () => {
    const result = getPricingWithStatus('claude-sonnet-5-9');
    expect(result.source).toBe('fallback');
    expect(result.pricing).toEqual(
      PROVIDER_FALLBACK_PRICING.find((f) => f.prefix === 'claude-')!.pricing
    );
  });

  it('layer 4: provider fallback for unknown gpt models', () => {
    const result = getPricingWithStatus('gpt-6');
    expect(result.source).toBe('fallback');
    expect(result.pricing).toEqual(
      PROVIDER_FALLBACK_PRICING.find((f) => f.prefix === 'gpt-')!.pricing
    );
  });

  it('layer 4: provider fallback for deepseek models', () => {
    const result = getPricingWithStatus('deepseek-v5');
    expect(result.source).toBe('fallback');
    expect(result.pricing?.inputPerM).toBe(0.5);
  });

  it('layer 4: provider fallback for glm models', () => {
    const result = getPricingWithStatus('glm-6');
    expect(result.source).toBe('fallback');
    expect(result.pricing?.inputPerM).toBe(0.6);
  });

  it('layer 4: provider fallback for gemini models', () => {
    const result = getPricingWithStatus('gemini-2.0-flash');
    expect(result.source).toBe('fallback');
    expect(result.pricing?.inputPerM).toBe(1.25);
  });

  it('layer 5: unknown for unrecognized models', () => {
    const result = getPricingWithStatus('totally-unknown-model-xyz');
    expect(result.source).toBe('unknown');
    expect(result.pricing).toBeNull();
  });

  it('layer 5: unknown for empty string', () => {
    const result = getPricingWithStatus('');
    expect(result.source).toBe('unknown');
    expect(result.pricing).toBeNull();
  });

  it('provider fallback covers all 5 providers', () => {
    expect(PROVIDER_FALLBACK_PRICING).toHaveLength(5);
    const prefixes = PROVIDER_FALLBACK_PRICING.map((f) => f.prefix);
    expect(prefixes).toContain('claude-');
    expect(prefixes).toContain('gpt-');
    expect(prefixes).toContain('deepseek-');
    expect(prefixes).toContain('glm-');
    expect(prefixes).toContain('gemini-');
  });

  it('all provider fallbacks have valid pricing', () => {
    for (const { prefix, pricing } of PROVIDER_FALLBACK_PRICING) {
      expect(pricing.inputPerM).toBeGreaterThanOrEqual(0);
      expect(pricing.outputPerM).toBeGreaterThanOrEqual(0);
      expect(pricing.cacheReadPerM).toBeGreaterThanOrEqual(0);
      expect(pricing.cacheWritePerM).toBeGreaterThanOrEqual(0);
    }
  });
});
