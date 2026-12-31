import { describe, expect, it } from 'vitest';
import {
  estimateCost,
  normalizeModelName,
  resolveModelPricing,
} from '../../src/core/pricing.js';

describe('pricing & fuzzy model normalization', () => {
  it('normalizes Anthropic Claude variants with date suffixes and provider prefixes', () => {
    expect(normalizeModelName('claude-sonnet-4-5-20250929')).toEqual({
      model: 'claude-sonnet-4-5',
      provider: 'anthropic',
      displayName: 'Claude Sonnet 4.5',
    });
    expect(normalizeModelName('us.anthropic.claude-opus-4-6-v1:0')).toEqual({
      model: 'claude-opus-4-6',
      provider: 'anthropic',
      displayName: 'Claude Opus 4.6',
    });
    expect(normalizeModelName('openrouter/anthropic/claude-3.5-haiku:beta')).toEqual({
      model: 'claude-3-5-haiku',
      provider: 'anthropic',
      displayName: 'Claude 3.5 Haiku',
    });
    expect(normalizeModelName('claude-opus-5-5')).toEqual({
      model: 'claude-opus-5-5',
      provider: 'anthropic',
      displayName: 'Claude Opus 5.5',
    });
    expect(normalizeModelName('claude-fable-5-2')).toEqual({
      model: 'claude-fable-5-2',
      provider: 'anthropic',
      displayName: 'Claude Fable 5.2',
    });
    expect(normalizeModelName('gemini-4-neon-xhigh')).toEqual({
      model: 'gemini-4-neon',
      provider: 'google',
      displayName: 'Gemini 4 Neon',
    });
    expect(normalizeModelName('gemini-4-hydrogen-tiered-high')).toEqual({
      model: 'gemini-4-hydrogen',
      provider: 'google',
      displayName: 'Gemini 4 Hydrogen',
    });
    // Privacy hygiene: strip email/account proxy prefixes from custom model IDs
    const stripped = normalizeModelName('alice@gmail.com/models/gemini-4-neon-xhigh');
    expect(stripped).toEqual({
      model: 'gemini-4-neon',
      provider: 'google',
      displayName: 'Gemini 4 Neon',
    });
    expect(JSON.stringify(stripped)).not.toContain('alice');
    expect(JSON.stringify(stripped)).not.toContain('gmail');
  });

  it('normalizes OpenAI, Google Gemini, DeepSeek, Qwen, and Llama models', () => {
    expect(normalizeModelName('openai/gpt-5-codex-2026-01-15').provider).toBe('openai');
    expect(normalizeModelName('o3-2025-04-16').model).toBe('o3');
    expect(normalizeModelName('o4-mini-high').model).toBe('o4-mini');
    expect(normalizeModelName('models/gemini-2.5-pro-preview-05-06').model).toBe('gemini-2.5-pro');
    expect(normalizeModelName('gemini-3-flash-exp').model).toBe('gemini-3-flash');
    expect(normalizeModelName('deepseek/deepseek-reasoner').model).toBe('deepseek-r1');
    expect(normalizeModelName('qwen/qwen3-coder-480b').provider).toBe('qwen');
    expect(normalizeModelName('meta-llama/llama-4-maverick').provider).toBe('meta');
  });

  it('handles unknown/empty models gracefully with fallback pricing', () => {
    const empty = resolveModelPricing('');
    expect(empty.provider).toBe('other');
    expect(empty.inputPerMillion).toBeGreaterThan(0);

    const custom = resolveModelPricing('custom-local-7b');
    expect(custom.model).toBe('custom-local-7b');
    expect(custom.provider).toBe('other');
  });

  it('computes accurate actual cost, uncached cost, and cache savings', () => {
    // Claude Sonnet 4.5: $3/M input, $15/M output, $0.30/M cacheRead, $3.75/M cacheWrite
    const est = estimateCost('claude-sonnet-4-5', {
      inputTokens: 1_000_000, // $3.00
      outputTokens: 100_000, // $1.50
      cacheReadTokens: 10_000_000, // $3.00 actual vs $30.00 uncached
      cacheWriteTokens: 1_000_000, // $3.75 actual vs $3.00 uncached
    });

    expect(est.costUsd).toBeCloseTo(11.25, 4);
    expect(est.uncachedCostUsd).toBeCloseTo(37.5, 4);
    expect(est.cacheSavedUsd).toBeCloseTo(26.25, 4);
  });

  it('never produces negative cost or savings on cache-write-heavy turns', () => {
    const est = estimateCost('claude-sonnet-4-5', {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 1_000_000, // $3.75 write > $3.00 input
    });
    expect(est.costUsd).toBeCloseTo(3.75, 4);
    expect(est.cacheSavedUsd).toBe(0);
  });
});
