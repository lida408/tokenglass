/**
 * TokenGlass 2025–2026 Model Pricing Table & Fuzzy Model Normalizer.
 * Pure TypeScript — zero Node.js dependencies.
 *
 * Rates are USD per 1,000,000 tokens:
 * - input: uncached prompt input
 * - output: completion tokens
 * - cacheRead: prompt cache hit read tokens
 * - cacheWrite: prompt cache creation/write tokens
 */

import type { ProviderId, ToolId } from '../types/report.js';

export interface ModelPricing {
  model: string;
  displayName: string;
  provider: ProviderId;
  inputPerMillion: number;
  outputPerMillion: number;
  cacheReadPerMillion: number;
  cacheWritePerMillion: number;
  isReasoning?: boolean;
}

export interface TokenUsageInput {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export interface CostEstimate {
  costUsd: number;
  uncachedCostUsd: number;
  cacheSavedUsd: number;
  pricing: ModelPricing;
}

export const MODEL_PRICING_LIST: ModelPricing[] = [
  // Anthropic Claude 5.x, 4.x & 3.x
  {
    model: 'claude-opus-5-6',
    displayName: 'Claude Opus 5.6',
    provider: 'anthropic',
    inputPerMillion: 5.0,
    outputPerMillion: 25.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 6.25,
    isReasoning: true,
  },
  {
    model: 'claude-opus-5-5',
    displayName: 'Claude Opus 5.5',
    provider: 'anthropic',
    inputPerMillion: 5.0,
    outputPerMillion: 25.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 6.25,
    isReasoning: true,
  },
  {
    model: 'claude-opus-5',
    displayName: 'Claude Opus 5',
    provider: 'anthropic',
    inputPerMillion: 5.0,
    outputPerMillion: 25.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 6.25,
    isReasoning: true,
  },
  {
    model: 'claude-sonnet-5-5',
    displayName: 'Claude Sonnet 5.5',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-sonnet-5',
    displayName: 'Claude Sonnet 5',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-haiku-5-5',
    displayName: 'Claude Haiku 5.5',
    provider: 'anthropic',
    inputPerMillion: 1.0,
    outputPerMillion: 5.0,
    cacheReadPerMillion: 0.1,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'claude-fable-5-2',
    displayName: 'Claude Fable 5.2',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-fable-5',
    displayName: 'Claude Fable 5',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-opus-4-6',
    displayName: 'Claude Opus 4.6',
    provider: 'anthropic',
    inputPerMillion: 5.0,
    outputPerMillion: 25.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 6.25,
    isReasoning: true,
  },
  {
    model: 'claude-opus-4-5',
    displayName: 'Claude Opus 4.5',
    provider: 'anthropic',
    inputPerMillion: 5.0,
    outputPerMillion: 25.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 6.25,
    isReasoning: true,
  },
  {
    model: 'claude-opus-4-1',
    displayName: 'Claude Opus 4.1',
    provider: 'anthropic',
    inputPerMillion: 15.0,
    outputPerMillion: 75.0,
    cacheReadPerMillion: 1.5,
    cacheWritePerMillion: 18.75,
    isReasoning: true,
  },
  {
    model: 'claude-opus-4',
    displayName: 'Claude Opus 4',
    provider: 'anthropic',
    inputPerMillion: 15.0,
    outputPerMillion: 75.0,
    cacheReadPerMillion: 1.5,
    cacheWritePerMillion: 18.75,
    isReasoning: true,
  },
  {
    model: 'claude-sonnet-4-6',
    displayName: 'Claude Sonnet 4.6',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-sonnet-4-5',
    displayName: 'Claude Sonnet 4.5',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-sonnet-4',
    displayName: 'Claude Sonnet 4',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-haiku-4-5',
    displayName: 'Claude Haiku 4.5',
    provider: 'anthropic',
    inputPerMillion: 1.0,
    outputPerMillion: 5.0,
    cacheReadPerMillion: 0.1,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'claude-3-7-sonnet',
    displayName: 'Claude 3.7 Sonnet',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-3-5-sonnet',
    displayName: 'Claude 3.5 Sonnet',
    provider: 'anthropic',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.3,
    cacheWritePerMillion: 3.75,
  },
  {
    model: 'claude-3-5-haiku',
    displayName: 'Claude 3.5 Haiku',
    provider: 'anthropic',
    inputPerMillion: 0.8,
    outputPerMillion: 4.0,
    cacheReadPerMillion: 0.08,
    cacheWritePerMillion: 1.0,
  },
  {
    model: 'claude-3-opus',
    displayName: 'Claude 3 Opus',
    provider: 'anthropic',
    inputPerMillion: 15.0,
    outputPerMillion: 75.0,
    cacheReadPerMillion: 1.5,
    cacheWritePerMillion: 18.75,
  },

  // OpenAI GPT-6 / GPT-5 / Codex / GPT-4.1 / GPT-4o / o-series
  {
    model: 'gpt-6.3-astra',
    displayName: 'GPT 6.3 Astra',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-6.2-astra',
    displayName: 'GPT 6.2 Astra',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-6.2-sol',
    displayName: 'GPT 6.2 Sol',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-6.1-sol',
    displayName: 'GPT 6.1 Sol',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-6-astra',
    displayName: 'GPT 6 Astra',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-6-luna',
    displayName: 'GPT 6 Luna',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-6-sol',
    displayName: 'GPT 6 Sol',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-5.6-sol',
    displayName: 'GPT 5.6 Sol',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-5.6-luna',
    displayName: 'GPT 5.6 Luna',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-5.6-terra',
    displayName: 'GPT 5.6 Terra',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-5.5',
    displayName: 'GPT 5.5',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-5.4',
    displayName: 'GPT 5.4',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-5.4-mini',
    displayName: 'GPT 5.4 Mini',
    provider: 'openai',
    inputPerMillion: 0.25,
    outputPerMillion: 2.0,
    cacheReadPerMillion: 0.025,
    cacheWritePerMillion: 0.25,
  },
  {
    model: 'gpt-5.3-codex',
    displayName: 'GPT 5.3 Codex',
    provider: 'openai',
    inputPerMillion: 1.5,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.15,
    cacheWritePerMillion: 1.5,
  },
  {
    model: 'gpt-5.3-codex-spark',
    displayName: 'GPT 5.3 Codex Spark',
    provider: 'openai',
    inputPerMillion: 1.5,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.15,
    cacheWritePerMillion: 1.5,
  },
  {
    model: 'gpt-5.2-codex',
    displayName: 'GPT 5.2 Codex',
    provider: 'openai',
    inputPerMillion: 1.5,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.15,
    cacheWritePerMillion: 1.5,
  },
  {
    model: 'gpt-5.2',
    displayName: 'GPT 5.2',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-reserve',
    displayName: 'GPT Reserve',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'codex-auto-review',
    displayName: 'Codex Auto Review',
    provider: 'openai',
    inputPerMillion: 1.5,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.15,
    cacheWritePerMillion: 1.5,
  },
  {
    model: 'gpt-5-codex',
    displayName: 'GPT-5 Codex',
    provider: 'openai',
    inputPerMillion: 1.5,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.15,
    cacheWritePerMillion: 1.5,
  },
  {
    model: 'gpt-5',
    displayName: 'GPT-5',
    provider: 'openai',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gpt-5-mini',
    displayName: 'GPT-5 mini',
    provider: 'openai',
    inputPerMillion: 0.25,
    outputPerMillion: 2.0,
    cacheReadPerMillion: 0.025,
    cacheWritePerMillion: 0.25,
  },
  {
    model: 'gpt-5-nano',
    displayName: 'GPT-5 nano',
    provider: 'openai',
    inputPerMillion: 0.05,
    outputPerMillion: 0.4,
    cacheReadPerMillion: 0.005,
    cacheWritePerMillion: 0.05,
  },
  {
    model: 'gpt-4.1',
    displayName: 'GPT-4.1',
    provider: 'openai',
    inputPerMillion: 2.0,
    outputPerMillion: 8.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 2.0,
  },
  {
    model: 'gpt-4.1-mini',
    displayName: 'GPT-4.1 mini',
    provider: 'openai',
    inputPerMillion: 0.4,
    outputPerMillion: 1.6,
    cacheReadPerMillion: 0.1,
    cacheWritePerMillion: 0.4,
  },
  {
    model: 'gpt-4.1-nano',
    displayName: 'GPT-4.1 nano',
    provider: 'openai',
    inputPerMillion: 0.1,
    outputPerMillion: 0.4,
    cacheReadPerMillion: 0.025,
    cacheWritePerMillion: 0.1,
  },
  {
    model: 'gpt-4o',
    displayName: 'GPT-4o',
    provider: 'openai',
    inputPerMillion: 2.5,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 1.25,
    cacheWritePerMillion: 2.5,
  },
  {
    model: 'gpt-4o-mini',
    displayName: 'GPT-4o mini',
    provider: 'openai',
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    cacheReadPerMillion: 0.075,
    cacheWritePerMillion: 0.15,
  },
  {
    model: 'o3-pro',
    displayName: 'OpenAI o3-pro',
    provider: 'openai',
    inputPerMillion: 20.0,
    outputPerMillion: 80.0,
    cacheReadPerMillion: 5.0,
    cacheWritePerMillion: 20.0,
    isReasoning: true,
  },
  {
    model: 'o3',
    displayName: 'OpenAI o3',
    provider: 'openai',
    inputPerMillion: 2.0,
    outputPerMillion: 8.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 2.0,
    isReasoning: true,
  },
  {
    model: 'o4-mini',
    displayName: 'OpenAI o4-mini',
    provider: 'openai',
    inputPerMillion: 1.1,
    outputPerMillion: 4.4,
    cacheReadPerMillion: 0.275,
    cacheWritePerMillion: 1.1,
    isReasoning: true,
  },
  {
    model: 'o3-mini',
    displayName: 'OpenAI o3-mini',
    provider: 'openai',
    inputPerMillion: 1.1,
    outputPerMillion: 4.4,
    cacheReadPerMillion: 0.55,
    cacheWritePerMillion: 1.1,
    isReasoning: true,
  },
  {
    model: 'o1',
    displayName: 'OpenAI o1',
    provider: 'openai',
    inputPerMillion: 15.0,
    outputPerMillion: 60.0,
    cacheReadPerMillion: 7.5,
    cacheWritePerMillion: 15.0,
    isReasoning: true,
  },

  // Google Gemini 4.x / 3.x & 2.5 / 2.0
  {
    model: 'gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    provider: 'google',
    inputPerMillion: 2.0,
    outputPerMillion: 12.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 2.0,
    isReasoning: true,
  },
  {
    model: 'gemini-4-carbon',
    displayName: 'Gemini 4 Carbon',
    provider: 'google',
    inputPerMillion: 2.0,
    outputPerMillion: 12.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 2.0,
    isReasoning: true,
  },
  {
    model: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    provider: 'google',
    inputPerMillion: 0.5,
    outputPerMillion: 3.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 0.5,
  },
  {
    model: 'gemini-helium',
    displayName: 'Gemini Helium',
    provider: 'google',
    inputPerMillion: 0.5,
    outputPerMillion: 3.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 0.5,
  },
  {
    model: 'gemini-flash-worker-agy',
    displayName: 'Gemini Flash Worker Agy',
    provider: 'google',
    inputPerMillion: 0.5,
    outputPerMillion: 3.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 0.5,
  },
  {
    model: 'gemini-pro-orchestrator',
    displayName: 'Gemini Pro Orchestrator',
    provider: 'google',
    inputPerMillion: 2.0,
    outputPerMillion: 12.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 2.0,
  },
  {
    model: 'gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash',
    provider: 'google',
    inputPerMillion: 0.5,
    outputPerMillion: 3.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 0.5,
  },
  {
    model: 'gemini-3-pro',
    displayName: 'Gemini 3 Pro',
    provider: 'google',
    inputPerMillion: 2.0,
    outputPerMillion: 12.0,
    cacheReadPerMillion: 0.5,
    cacheWritePerMillion: 2.0,
  },
  {
    model: 'gemini-3-flash',
    displayName: 'Gemini 3 Flash',
    provider: 'google',
    inputPerMillion: 0.5,
    outputPerMillion: 3.0,
    cacheReadPerMillion: 0.125,
    cacheWritePerMillion: 0.5,
  },
  {
    model: 'gemini-2.5-pro',
    displayName: 'Gemini 2.5 Pro',
    provider: 'google',
    inputPerMillion: 1.25,
    outputPerMillion: 10.0,
    cacheReadPerMillion: 0.31,
    cacheWritePerMillion: 1.25,
  },
  {
    model: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    provider: 'google',
    inputPerMillion: 0.3,
    outputPerMillion: 2.5,
    cacheReadPerMillion: 0.075,
    cacheWritePerMillion: 0.3,
  },
  {
    model: 'gemini-2.5-flash-lite',
    displayName: 'Gemini 2.5 Flash-Lite',
    provider: 'google',
    inputPerMillion: 0.1,
    outputPerMillion: 0.4,
    cacheReadPerMillion: 0.025,
    cacheWritePerMillion: 0.1,
  },
  {
    model: 'gemini-2.0-flash',
    displayName: 'Gemini 2.0 Flash',
    provider: 'google',
    inputPerMillion: 0.1,
    outputPerMillion: 0.4,
    cacheReadPerMillion: 0.025,
    cacheWritePerMillion: 0.1,
  },

  // DeepSeek
  {
    model: 'deepseek-r1',
    displayName: 'DeepSeek R1',
    provider: 'deepseek',
    inputPerMillion: 0.55,
    outputPerMillion: 2.19,
    cacheReadPerMillion: 0.14,
    cacheWritePerMillion: 0.55,
    isReasoning: true,
  },
  {
    model: 'deepseek-v3',
    displayName: 'DeepSeek V3',
    provider: 'deepseek',
    inputPerMillion: 0.27,
    outputPerMillion: 1.1,
    cacheReadPerMillion: 0.07,
    cacheWritePerMillion: 0.27,
  },

  // Qwen
  {
    model: 'qwen3-coder',
    displayName: 'Qwen3 Coder',
    provider: 'qwen',
    inputPerMillion: 0.4,
    outputPerMillion: 1.6,
    cacheReadPerMillion: 0.1,
    cacheWritePerMillion: 0.4,
  },
  {
    model: 'qwen3-max',
    displayName: 'Qwen3 Max',
    provider: 'qwen',
    inputPerMillion: 1.6,
    outputPerMillion: 6.4,
    cacheReadPerMillion: 0.4,
    cacheWritePerMillion: 1.6,
  },
  {
    model: 'qwen-plus',
    displayName: 'Qwen Plus',
    provider: 'qwen',
    inputPerMillion: 0.4,
    outputPerMillion: 1.2,
    cacheReadPerMillion: 0.1,
    cacheWritePerMillion: 0.4,
  },

  // Moonshot Kimi / Zhipu GLM / ByteDance Doubao / MiniMax (Domestic Frontier Models)
  {
    model: 'kimi-k2',
    displayName: 'Kimi K2',
    provider: 'moonshot',
    inputPerMillion: 0.6,
    outputPerMillion: 2.5,
    cacheReadPerMillion: 0.15,
    cacheWritePerMillion: 0.6,
  },
  {
    model: 'glm-4.6',
    displayName: 'GLM-4.6',
    provider: 'zhipu',
    inputPerMillion: 0.55,
    outputPerMillion: 2.1,
    cacheReadPerMillion: 0.12,
    cacheWritePerMillion: 0.55,
  },
  {
    model: 'doubao-seed-code',
    displayName: 'Doubao Seed Code',
    provider: 'bytedance',
    inputPerMillion: 0.35,
    outputPerMillion: 1.4,
    cacheReadPerMillion: 0.08,
    cacheWritePerMillion: 0.35,
  },
  {
    model: 'minimax-m2',
    displayName: 'MiniMax M2',
    provider: 'minimax',
    inputPerMillion: 0.3,
    outputPerMillion: 1.2,
    cacheReadPerMillion: 0.08,
    cacheWritePerMillion: 0.3,
  },

  // Meta Llama
  {
    model: 'llama-4-maverick',
    displayName: 'Llama 4 Maverick',
    provider: 'meta',
    inputPerMillion: 0.2,
    outputPerMillion: 0.6,
    cacheReadPerMillion: 0.05,
    cacheWritePerMillion: 0.2,
  },
  {
    model: 'llama-3.3-70b',
    displayName: 'Llama 3.3 70B',
    provider: 'meta',
    inputPerMillion: 0.59,
    outputPerMillion: 0.79,
    cacheReadPerMillion: 0.15,
    cacheWritePerMillion: 0.59,
  },

  // xAI & Mistral
  {
    model: 'grok-3',
    displayName: 'Grok 3',
    provider: 'xai',
    inputPerMillion: 3.0,
    outputPerMillion: 15.0,
    cacheReadPerMillion: 0.75,
    cacheWritePerMillion: 3.0,
  },
  {
    model: 'codestral',
    displayName: 'Codestral',
    provider: 'mistral',
    inputPerMillion: 0.3,
    outputPerMillion: 0.9,
    cacheReadPerMillion: 0.1,
    cacheWritePerMillion: 0.3,
  },
];

export const MODEL_PRICING_MAP: ReadonlyMap<string, ModelPricing> = new Map(
  MODEL_PRICING_LIST.map((p) => [p.model, p]),
);

const DEFAULT_FALLBACK_PRICING: ModelPricing = {
  model: 'unknown',
  displayName: 'Unknown Model',
  provider: 'other',
  inputPerMillion: 1.5,
  outputPerMillion: 6.0,
  cacheReadPerMillion: 0.3,
  cacheWritePerMillion: 1.5,
};

export const PROVIDER_DISPLAY_NAMES: Record<ProviderId, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  google: 'Google',
  deepseek: 'DeepSeek',
  qwen: 'Qwen 通义',
  moonshot: 'Moonshot Kimi',
  zhipu: 'Zhipu 智谱',
  bytedance: 'Doubao 豆包',
  minimax: 'MiniMax',
  xai: 'xAI',
  meta: 'Meta',
  mistral: 'Mistral',
  other: 'Other',
};

export const TOOL_DISPLAY_NAMES: Record<ToolId, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  'gemini-cli': 'Gemini CLI',
  opencode: 'OpenCode',
  cursor: 'Cursor',
  cline: 'Cline',
  'roo-code': 'Roo Code',
  windsurf: 'Windsurf',
  antigravity: 'Antigravity',
  aider: 'Aider',
  'qwen-code': 'Qwen Code',
  'kimi-cli': 'Kimi CLI',
  trae: 'Trae',
  openclaw: 'OpenClaw',
  other: 'Other',
};

export function getProviderLabel(provider: ProviderId): string {
  return PROVIDER_DISPLAY_NAMES[provider] ?? 'Other';
}

export function getToolLabel(tool: ToolId): string {
  return TOOL_DISPLAY_NAMES[tool] ?? tool;
}

function titleCaseModel(id: string): string {
  return id
    .split(/[-_/]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^(gpt|o\d|r\d|v\d)$/i.test(part)) return part.toUpperCase();
      if (/^\d/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function stripDecorators(raw: string): string {
  let s = raw.trim().toLowerCase();
  // Privacy hygiene: strip any email/account or Vertex/proxy path prefix before `/models/`
  // e.g. `user@gmail.com/models/gemini-4-neon` or `projects/p/locations/us/models/gemini-2.5-pro`
  if (s.includes('/models/')) {
    s = s.slice(s.lastIndexOf('/models/') + '/models/'.length);
  }
  // Also handle flattened account/proxy prefixes like `user-gmail-com-models-gemini-4-neon`
  s = s.replace(/^.+?(?:gmail|outlook|icloud|yahoo|proton|qq|163|hotmail)[._-]com[/:._-]*(?:models[/:._-])?/i, '');
  // Strip any leading email-like or account-like segment (e.g. `user@domain.com/claude-...`)
  s = s.replace(/^[^/\s]+@[^/\s]+[/:._-]+/, '');
  // Strip Bedrock/Vertex/OpenRouter prefixes
  s = s.replace(/^(us|eu|ap|global)\.(anthropic|openai|google|meta|deepseek)\./, '');
  s = s.replace(
    /^(anthropic|openai|google|deepseek|meta-llama|meta|qwen|mistralai|mistral|x-ai|xai|openrouter|models|bedrock|vertex|azure|litellm)\//,
    '',
  );
  // Handle nested openrouter paths e.g. openrouter/anthropic/claude-...
  s = s.replace(
    /^(anthropic|openai|google|deepseek|meta-llama|meta|qwen|mistralai|mistral|x-ai|xai)\//,
    '',
  );
  // Strip any remaining proxy namespace prefix containing a domain/email before a slash
  if (s.includes('/')) {
    const tail = s.slice(s.lastIndexOf('/') + 1);
    if (tail) s = tail;
  }
  // Strip version suffixes like :0, @20250514, -20250514, -2025-04-14, -latest, -preview-05-06
  s = s.replace(/:[a-z0-9._-]+$/, '');
  s = s.replace(/@[0-9a-z._-]+$/, '');
  s = s.replace(/-v\d+:\d+$/, '');
  s = s.replace(/-(20\d{2})[-]?(\d{2})[-]?(\d{2})$/, '');
  // Strip repeated trailing effort/tier/channel decorators (e.g. -tiered-xhigh, -high, -preview)
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(
      /-(preview|exp|experimental|latest|thinking|xhigh|high|medium|low|fast|chat|tiered|control)$/,
      '',
    );
  }
  // Normalize dots in Claude versions: claude-sonnet-4.5 -> claude-sonnet-4-5
  if (s.includes('claude')) {
    s = s.replace(/(\d)\.(\d)/g, '$1-$2');
  }
  return s;
}

function formatClaudeDisplayName(canonical: string): string {
  // e.g. claude-opus-5-5 -> Claude Opus 5.5, claude-fable-5-2 -> Claude Fable 5.2
  const dotted = canonical.replace(/-(\d+)-(\d+)$/, '-$1.$2');
  return titleCaseModel(dotted);
}

/**
 * Fuzzy matches any raw model string from local logs to canonical model ID,
 * provider, display name, and pricing tier.
 */
export function resolveModelPricing(rawModel: string | undefined | null): ModelPricing {
  if (!rawModel || !rawModel.trim()) {
    return DEFAULT_FALLBACK_PRICING;
  }

  const cleaned = stripDecorators(rawModel);
  const direct = MODEL_PRICING_MAP.get(cleaned);
  if (direct) return direct;

  // Anthropic Claude family (exact 3.x/4.x plus future 5.x / Fable / Opus / Sonnet / Haiku)
  if (cleaned.includes('claude')) {
    if (cleaned.includes('opus-4-6') || cleaned.includes('4-6-opus')) {
      return MODEL_PRICING_MAP.get('claude-opus-4-6')!;
    }
    if (cleaned.includes('opus-4-5') || cleaned.includes('4-5-opus')) {
      return MODEL_PRICING_MAP.get('claude-opus-4-5')!;
    }
    if (cleaned.includes('opus-4-1') || cleaned.includes('4-1-opus')) {
      return MODEL_PRICING_MAP.get('claude-opus-4-1')!;
    }
    if (cleaned === 'claude-opus-4' || cleaned.includes('4-opus')) {
      return MODEL_PRICING_MAP.get('claude-opus-4')!;
    }
    if (cleaned.includes('sonnet-4-6') || cleaned.includes('4-6-sonnet')) {
      return MODEL_PRICING_MAP.get('claude-sonnet-4-6')!;
    }
    if (cleaned.includes('sonnet-4-5') || cleaned.includes('4-5-sonnet')) {
      return MODEL_PRICING_MAP.get('claude-sonnet-4-5')!;
    }
    if (cleaned === 'claude-sonnet-4' || cleaned.includes('4-sonnet')) {
      return MODEL_PRICING_MAP.get('claude-sonnet-4')!;
    }
    if (cleaned.includes('haiku-4-5') || cleaned.includes('4-5-haiku')) {
      return MODEL_PRICING_MAP.get('claude-haiku-4-5')!;
    }
    if (cleaned.includes('3-7-sonnet') || cleaned.includes('sonnet-3-7')) {
      return MODEL_PRICING_MAP.get('claude-3-7-sonnet')!;
    }
    if (cleaned.includes('3-5-sonnet') || cleaned.includes('sonnet-3-5')) {
      return MODEL_PRICING_MAP.get('claude-3-5-sonnet')!;
    }
    if (cleaned.includes('3-5-haiku') || cleaned.includes('haiku-3-5')) {
      return MODEL_PRICING_MAP.get('claude-3-5-haiku')!;
    }
    // Preserve newer Claude generations (e.g. claude-opus-5-5, claude-opus-5-6, claude-fable-5, claude-sonnet-5-5, claude-haiku-5-5)
    if (cleaned.includes('opus')) {
      const base = MODEL_PRICING_MAP.get('claude-opus-4-6')!;
      return {
        ...base,
        model: cleaned,
        displayName: formatClaudeDisplayName(cleaned),
      };
    }
    if (cleaned.includes('haiku')) {
      const base = MODEL_PRICING_MAP.get('claude-haiku-4-5')!;
      return {
        ...base,
        model: cleaned,
        displayName: formatClaudeDisplayName(cleaned),
      };
    }
    const base = MODEL_PRICING_MAP.get('claude-sonnet-4-6')!;
    return {
      ...base,
      model: cleaned,
      displayName: formatClaudeDisplayName(cleaned),
    };
  }

  // OpenAI GPT / Codex / o-series (including newer GPT-5.x / GPT-6.x variants)
  if (cleaned === 'codex-account') {
    return { ...DEFAULT_FALLBACK_PRICING, model: cleaned, provider: 'openai', displayName: 'Codex · Account' };
  }
  if (
    cleaned.startsWith('gpt-') ||
    cleaned.includes('codex') ||
    /^o[134](-|$)/.test(cleaned)
  ) {
    if (cleaned === 'codex-auto-review') {
      return { ...MODEL_PRICING_MAP.get('gpt-5-codex')!, model: cleaned, displayName: 'Codex Auto Review' };
    }
    if (cleaned.includes('codex')) {
      return {
        ...MODEL_PRICING_MAP.get('gpt-5-codex')!,
        model: cleaned.startsWith('gpt-5') && cleaned !== 'gpt-5-codex' ? cleaned : 'gpt-5-codex',
        displayName:
          cleaned === 'gpt-5-codex' || cleaned === 'codex'
            ? 'GPT-5 Codex'
            : titleCaseModel(cleaned),
      };
    }
    if (cleaned.startsWith('o3-pro')) return MODEL_PRICING_MAP.get('o3-pro')!;
    if (cleaned.startsWith('o3-mini')) return MODEL_PRICING_MAP.get('o3-mini')!;
    if (cleaned === 'o3' || cleaned.startsWith('o3-')) return MODEL_PRICING_MAP.get('o3')!;
    if (cleaned.startsWith('o4-mini')) return MODEL_PRICING_MAP.get('o4-mini')!;
    if (cleaned === 'o1' || cleaned.startsWith('o1-')) return MODEL_PRICING_MAP.get('o1')!;
    if (cleaned.includes('gpt-5-nano')) return MODEL_PRICING_MAP.get('gpt-5-nano')!;
    if (cleaned.includes('gpt-5-mini')) return MODEL_PRICING_MAP.get('gpt-5-mini')!;
    if (cleaned.startsWith('gpt-5') || cleaned.startsWith('gpt-6')) {
      const base = MODEL_PRICING_MAP.get('gpt-5')!;
      return {
        ...base,
        model: cleaned,
        displayName: titleCaseModel(cleaned),
      };
    }
    if (cleaned.includes('gpt-4.1-nano')) return MODEL_PRICING_MAP.get('gpt-4.1-nano')!;
    if (cleaned.includes('gpt-4.1-mini')) return MODEL_PRICING_MAP.get('gpt-4.1-mini')!;
    if (cleaned.includes('gpt-4.1')) return MODEL_PRICING_MAP.get('gpt-4.1')!;
    if (cleaned.includes('gpt-4o-mini')) return MODEL_PRICING_MAP.get('gpt-4o-mini')!;
    if (cleaned.includes('gpt-4o') || cleaned.includes('gpt-4')) {
      return MODEL_PRICING_MAP.get('gpt-4o')!;
    }
  }

  // Google Gemini family (2.0 / 2.5 / 3.x / 4.x Neon, Carbon, Helium, Hydrogen)
  if (cleaned.includes('gemini')) {
    if (cleaned.includes('flash-lite')) return MODEL_PRICING_MAP.get('gemini-2.5-flash-lite')!;
    if (
      cleaned.includes('gemini-4') ||
      cleaned.includes('neon') ||
      cleaned.includes('carbon') ||
      cleaned.includes('helium') ||
      cleaned.includes('hydrogen') ||
      cleaned.includes('3.8')
    ) {
      const isLight =
        cleaned.includes('flash') || cleaned.includes('hydrogen') || cleaned.includes('helium');
      const base = MODEL_PRICING_MAP.get(isLight ? 'gemini-3-flash' : 'gemini-3-pro')!;
      // Unify shorthand like "gemini-helium" -> "gemini-4-helium" only if it already has a number, else preserve cleanly
      return {
        ...base,
        model: cleaned,
        displayName: titleCaseModel(cleaned),
        isReasoning: cleaned.includes('neon') || cleaned.includes('carbon'),
      };
    }
    if (cleaned.includes('3') && cleaned.includes('pro')) {
      return MODEL_PRICING_MAP.get('gemini-3-pro')!;
    }
    if (cleaned.includes('3') && cleaned.includes('flash')) {
      return MODEL_PRICING_MAP.get('gemini-3-flash')!;
    }
    if (cleaned.includes('2.5') && cleaned.includes('pro')) {
      return MODEL_PRICING_MAP.get('gemini-2.5-pro')!;
    }
    if (cleaned.includes('2.5') && cleaned.includes('flash')) {
      return MODEL_PRICING_MAP.get('gemini-2.5-flash')!;
    }
    if (cleaned.includes('2.0') || cleaned.includes('flash')) {
      return MODEL_PRICING_MAP.get('gemini-2.0-flash')!;
    }
    return {
      ...MODEL_PRICING_MAP.get('gemini-2.5-pro')!,
      model: cleaned,
      displayName: titleCaseModel(cleaned),
    };
  }

  // DeepSeek
  if (cleaned.includes('deepseek')) {
    if (cleaned.includes('r1') || cleaned.includes('reasoner')) {
      return MODEL_PRICING_MAP.get('deepseek-r1')!;
    }
    if (cleaned.includes('v3.2') || cleaned.includes('v3-2')) {
      return {
        ...MODEL_PRICING_MAP.get('deepseek-v3')!,
        model: 'deepseek-v3.2',
        displayName: 'DeepSeek V3.2',
      };
    }
    return MODEL_PRICING_MAP.get('deepseek-v3')!;
  }

  // Qwen / QwQ
  if (cleaned.includes('qwen') || cleaned.startsWith('qwq')) {
    if (cleaned.includes('coder')) {
      return {
        ...MODEL_PRICING_MAP.get('qwen3-coder')!,
        model: cleaned,
        displayName: titleCaseModel(cleaned),
      };
    }
    if (cleaned.includes('max')) {
      return {
        ...MODEL_PRICING_MAP.get('qwen3-max')!,
        model: cleaned,
        displayName: titleCaseModel(cleaned),
      };
    }
    return {
      ...MODEL_PRICING_MAP.get('qwen-plus')!,
      model: cleaned,
      displayName: titleCaseModel(cleaned),
    };
  }

  // Moonshot Kimi
  if (cleaned.includes('kimi') || cleaned.includes('moonshot')) {
    return {
      ...MODEL_PRICING_MAP.get('kimi-k2')!,
      model: cleaned,
      displayName: titleCaseModel(cleaned),
    };
  }

  // Zhipu GLM
  if (cleaned.includes('glm')) {
    return {
      ...MODEL_PRICING_MAP.get('glm-4.6')!,
      model: cleaned,
      displayName: cleaned.toUpperCase().replace(/^GLM[-_]?/, 'GLM-'),
      isReasoning: cleaned.includes('z1') || cleaned.includes('thinking'),
    };
  }

  // ByteDance Doubao / Seed
  if (cleaned.includes('doubao') || cleaned.includes('seed-code') || cleaned.includes('seed-1')) {
    return {
      ...MODEL_PRICING_MAP.get('doubao-seed-code')!,
      model: cleaned,
      displayName: titleCaseModel(cleaned),
    };
  }

  // MiniMax
  if (cleaned.includes('minimax') || cleaned.includes('abab')) {
    return {
      ...MODEL_PRICING_MAP.get('minimax-m2')!,
      model: cleaned,
      displayName: titleCaseModel(cleaned),
    };
  }

  // Meta Llama
  if (cleaned.includes('llama')) {
    if (cleaned.includes('llama-4') || cleaned.includes('maverick') || cleaned.includes('scout')) {
      return MODEL_PRICING_MAP.get('llama-4-maverick')!;
    }
    return MODEL_PRICING_MAP.get('llama-3.3-70b')!;
  }

  // xAI Grok
  if (cleaned.includes('grok')) {
    return {
      ...MODEL_PRICING_MAP.get('grok-3')!,
      model: cleaned,
      displayName: titleCaseModel(cleaned),
    };
  }

  // Mistral
  if (cleaned.includes('mistral') || cleaned.includes('codestral') || cleaned.includes('devstral')) {
    return {
      ...MODEL_PRICING_MAP.get('codestral')!,
      model: cleaned,
      displayName: titleCaseModel(cleaned),
    };
  }

  return {
    ...DEFAULT_FALLBACK_PRICING,
    model: cleaned || 'unknown',
    displayName: cleaned ? titleCaseModel(cleaned) : 'Unknown Model',
  };
}

export function normalizeModelName(raw: string): {
  model: string;
  provider: ProviderId;
  displayName: string;
} {
  const pricing = resolveModelPricing(raw);
  return {
    model: pricing.model,
    provider: pricing.provider,
    displayName: pricing.displayName,
  };
}

export function isReasoningModel(model: string): boolean {
  const pricing = resolveModelPricing(model);
  return Boolean(pricing.isReasoning);
}

/**
 * Estimates actual API cost, uncached equivalent cost, and prompt-cache savings.
 * Convention: `inputTokens` is strictly uncached prompt tokens.
 */
export function estimateCost(model: string, usage: TokenUsageInput): CostEstimate {
  const pricing = resolveModelPricing(model);
  const inputTokens = Math.max(0, usage.inputTokens || 0);
  const outputTokens = Math.max(0, usage.outputTokens || 0);
  const cacheReadTokens = Math.max(0, usage.cacheReadTokens || 0);
  const cacheWriteTokens = Math.max(0, usage.cacheWriteTokens || 0);

  const actual =
    (inputTokens / 1_000_000) * pricing.inputPerMillion +
    (outputTokens / 1_000_000) * pricing.outputPerMillion +
    (cacheReadTokens / 1_000_000) * pricing.cacheReadPerMillion +
    (cacheWriteTokens / 1_000_000) * pricing.cacheWritePerMillion;

  const totalPromptTokens = inputTokens + cacheReadTokens + cacheWriteTokens;
  const uncached =
    (totalPromptTokens / 1_000_000) * pricing.inputPerMillion +
    (outputTokens / 1_000_000) * pricing.outputPerMillion;

  const saved = Math.max(0, uncached - actual);

  return {
    costUsd: actual,
    uncachedCostUsd: uncached,
    cacheSavedUsd: saved,
    pricing,
  };
}
