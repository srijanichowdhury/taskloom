import { LLMMessage, LLMResponse, LLMUsage, LLMProvider } from '@taskloom/shared';

// ============================================================
// LLM Provider Base Interface
// All providers must implement this contract
// ============================================================

export interface LLMCallOptions {
  messages: LLMMessage[];
  model: string;
  temperature?: number;
  maxTokens?: number;
  preferredProvider?: LLMProvider;
}

export abstract class BaseLLMProvider {
  abstract readonly providerName: LLMProvider;
  abstract readonly defaultModel: string;

  /**
   * Send messages to the LLM and get a response.
   * Must throw on rate-limit (LLMRateLimitError) or general failure (LLMError).
   */
  abstract complete(options: LLMCallOptions): Promise<LLMResponse>;

  /**
   * Check if the provider is currently available (health check).
   */
  abstract isAvailable(): Promise<boolean>;
}

// ── Custom Error Classes ─────────────────────────────────────
export class LLMError extends Error {
  constructor(
    message: string,
    public readonly provider: LLMProvider,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = 'LLMError';
  }
}

export class LLMRateLimitError extends LLMError {
  public readonly retryAfterMs: number;
  constructor(provider: LLMProvider, retryAfterMs = 60_000) {
    super(`Rate limited by ${provider}`, provider, 429);
    this.name = 'LLMRateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

// ── Token Cost Table (USD per 1M tokens) ────────────────────
// Update as pricing changes
export const COST_TABLE: Record<string, { prompt: number; completion: number }> = {
  'gpt-4o':              { prompt: 2.50,  completion: 10.00 },
  'gpt-4o-mini':         { prompt: 0.15,  completion: 0.60  },
  'gpt-4-turbo':         { prompt: 10.00, completion: 30.00 },
  'gemini-3.5-flash-lite': { prompt: 0.075, completion: 0.30 },
  'gemini-3.5-flash':    { prompt: 0.10,  completion: 0.40  },
  'gemini-3.6-flash':    { prompt: 0.10,  completion: 0.40  },
  'gemini-flash-latest': { prompt: 0.10,  completion: 0.40  },
  'gemini-pro-latest':   { prompt: 1.25,  completion: 10.00 },
  'gemini-2.5-flash':    { prompt: 0.15,  completion: 0.60  },
  'gemini-2.5-pro':      { prompt: 1.25,  completion: 10.00 },
  'gemini-2.0-flash':    { prompt: 0.10,  completion: 0.40  },
  'gemini-1.5-flash':    { prompt: 0.075, completion: 0.30  },
  'gemini-1.5-pro':      { prompt: 1.25,  completion: 5.00  },
};

export function calculateCost(model: string, usage: Omit<LLMUsage, 'cost_usd'>): number {
  const pricing = COST_TABLE[model];
  if (!pricing) return 0;
  return (
    (usage.prompt_tokens / 1_000_000) * pricing.prompt +
    (usage.completion_tokens / 1_000_000) * pricing.completion
  );
}
