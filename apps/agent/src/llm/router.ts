import { LLMProvider, LLMResponse } from '@taskloom/shared';
import { BaseLLMProvider, LLMCallOptions, LLMRateLimitError, LLMError } from './base';
import { OpenAIProvider } from './openai';
import { GeminiProvider } from './gemini';
import { AnthropicProvider } from './anthropic';

// ============================================================
// LLM Router — Provider-Agnostic Abstraction with Auto-Failover
// ============================================================
//
// Strategy:
//   1. Try the preferred provider first.
//   2. On RateLimitError or unavailability, immediately failover to the next.
//   3. If all providers fail, throw a combined error.
//
// Providers are tried in order of their availability score (decreasing).
// ============================================================

interface ProviderState {
  provider: BaseLLMProvider;
  rateLimitedUntil: number | null;  // epoch ms, null = not rate-limited
  consecutiveFailures: number;
}

export class LLMRouter {
  private providers: Map<LLMProvider, ProviderState> = new Map();
  private preferredProvider: LLMProvider;

  constructor(preferredProvider: LLMProvider = 'gemini') {
    this.preferredProvider = preferredProvider;

    // Register all available providers
    try {
      this.providers.set('gemini', {
        provider: new GeminiProvider(),
        rateLimitedUntil: null,
        consecutiveFailures: 0,
      });
    } catch (e) {
      console.warn('[LLMRouter] Gemini provider unavailable:', e instanceof Error ? e.message : e);
    }

    try {
      this.providers.set('anthropic', {
        provider: new AnthropicProvider(),
        rateLimitedUntil: null,
        consecutiveFailures: 0,
      });
    } catch (e) {
      console.warn('[LLMRouter] Anthropic provider unavailable:', e instanceof Error ? e.message : e);
    }

    try {
      this.providers.set('openai', {
        provider: new OpenAIProvider(),
        rateLimitedUntil: null,
        consecutiveFailures: 0,
      });
    } catch (e) {
      console.warn('[LLMRouter] OpenAI provider unavailable:', e instanceof Error ? e.message : e);
    }

    if (this.providers.size === 0) {
      throw new Error('No LLM providers are configured. Set GOOGLE_GEMINI_API_KEY, ANTHROPIC_API_KEY, and/or OPENAI_API_KEY.');
    }
  }

  /**
   * Returns providers ordered: preferred first, then others, skipping rate-limited ones.
   */
  private getOrderedProviders(preferred?: LLMProvider): ProviderState[] {
    const now = Date.now();
    const targetPreferred = preferred ?? this.preferredProvider;
    const all = Array.from(this.providers.entries());

    // Sort: preferred first, then by fewest failures, skip currently rate-limited
    return all
      .sort(([aKey], [bKey]) => {
        if (aKey === targetPreferred) return -1;
        if (bKey === targetPreferred) return 1;
        return 0;
      })
      .map(([, state]) => state)
      // Put rate-limited providers at the end (they are still tried as last resort)
      .sort((a, b) => {
        const aLimited = a.rateLimitedUntil !== null && a.rateLimitedUntil > now ? 1 : 0;
        const bLimited = b.rateLimitedUntil !== null && b.rateLimitedUntil > now ? 1 : 0;
        return aLimited - bLimited;
      });
  }

  resolveModelForProvider(provider: BaseLLMProvider, requestedModel: string): string {
    const lower = (requestedModel || '').toLowerCase();
    if (provider.providerName === 'gemini' && !lower.startsWith('gemini')) {
      return provider.defaultModel;
    }
    if (provider.providerName === 'anthropic' && !lower.startsWith('claude')) {
      return provider.defaultModel;
    }
    if (provider.providerName === 'openai' && (lower.startsWith('gemini') || lower.startsWith('claude'))) {
      return provider.defaultModel;
    }
    return requestedModel || provider.defaultModel;
  }

  async complete(options: LLMCallOptions): Promise<LLMResponse> {
    const ordered = this.getOrderedProviders(options.preferredProvider);
    const errors: string[] = [];
    const now = Date.now();

    for (const state of ordered) {
      const isRateLimited = state.rateLimitedUntil !== null && state.rateLimitedUntil > now;
      const providerName = state.provider.providerName;

      if (isRateLimited) {
        const waitSec = Math.ceil(((state.rateLimitedUntil ?? 0) - now) / 1000);
        console.log(`[LLMRouter] Skipping ${providerName} — rate limited for ${waitSec}s more`);
        // Still try it as a last-resort if it's the only option
        if (ordered.length > 1) continue;
      }

      const resolvedModel = this.resolveModelForProvider(state.provider, options.model);

      try {
        console.log(`[LLMRouter] Attempting ${providerName} with model ${resolvedModel}`);
        const result = await state.provider.complete({
          ...options,
          model: resolvedModel,
        });
        // Success — reset failure count
        state.consecutiveFailures = 0;
        state.rateLimitedUntil = null;
        return result;
      } catch (err) {
        if (err instanceof LLMRateLimitError) {
          state.rateLimitedUntil = Date.now() + err.retryAfterMs;
          errors.push(`${providerName}: rate limited (retry after ${err.retryAfterMs}ms)`);
          console.warn(`[LLMRouter] ${providerName} rate limited — failing over`);
        } else if (err instanceof LLMError) {
          state.consecutiveFailures++;
          const cleanMsg = err.message
            .replace(/(sk-ant-[a-zA-Z0-9_-]{10,}|sk-[a-zA-Z0-9_-]{10,}|AIza[a-zA-Z0-9_-]{10,}|AQ\.[a-zA-Z0-9_-]{10,})/g, '[REDACTED_API_KEY]')
            .split('\n')[0];
          errors.push(`${providerName}: ${cleanMsg}`);
          console.error(`[LLMRouter] ${providerName} error:`, cleanMsg);
        } else {
          state.consecutiveFailures++;
          const cleanMsg = String(err)
            .replace(/(sk-ant-[a-zA-Z0-9_-]{10,}|sk-[a-zA-Z0-9_-]{10,}|AIza[a-zA-Z0-9_-]{10,}|AQ\.[a-zA-Z0-9_-]{10,})/g, '[REDACTED_API_KEY]')
            .split('\n')[0];
          errors.push(`${providerName}: ${cleanMsg}`);
        }
      }
    }

    throw new LLMError(
      `All LLM providers failed:\n${errors.join('\n')}`,
      this.preferredProvider
    );
  }

  /**
   * Convenience method: complete with a specific provider key.
   * Useful when the user has explicitly selected a provider.
   */
  async completeWith(provider: LLMProvider, options: LLMCallOptions): Promise<LLMResponse> {
    const state = this.providers.get(provider);
    if (!state) {
      // Fallback to auto-router if requested provider isn't available
      console.warn(`[LLMRouter] Provider ${provider} not available, falling back to auto-router`);
      return this.complete(options);
    }
    return state.provider.complete(options);
  }

  getAvailableProviders(): LLMProvider[] {
    return Array.from(this.providers.keys());
  }
}

// Singleton instance
let _router: LLMRouter | null = null;

export function getLLMRouter(preferred?: LLMProvider): LLMRouter {
  if (!_router) {
    _router = new LLMRouter(preferred ?? 'openai');
  }
  return _router;
}
