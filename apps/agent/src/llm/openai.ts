import OpenAI from 'openai';
import { LLMResponse } from '@taskloom/shared';
import {
  BaseLLMProvider,
  LLMCallOptions,
  LLMError,
  LLMRateLimitError,
  calculateCost,
} from './base';

export class OpenAIProvider extends BaseLLMProvider {
  readonly providerName = 'openai' as const;
  readonly defaultModel = 'gpt-6.2-sol';

  private client: OpenAI;

  constructor() {
    super();
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey || apiKey === 'sk-...' || apiKey.includes('your-key')) {
      throw new Error('OPENAI_API_KEY environment variable is not configured');
    }
    this.client = new OpenAI({ apiKey });
  }

  async complete(options: LLMCallOptions): Promise<LLMResponse> {
    const model = options.model || this.defaultModel;
    const usesMaxCompletionTokens = model.startsWith('gpt-5') || model.startsWith('gpt-6') || model.startsWith('o');
    try {
      const response = await this.client.chat.completions.create({
        model,
        messages: options.messages as OpenAI.Chat.ChatCompletionMessageParam[],
        ...(usesMaxCompletionTokens
          ? { max_completion_tokens: options.maxTokens ?? 4096 }
          : { temperature: options.temperature ?? 0.2, max_tokens: options.maxTokens ?? 4096 }),
      });

      const content = response.choices[0]?.message?.content ?? '';
      const promptTokens = response.usage?.prompt_tokens ?? 0;
      const completionTokens = response.usage?.completion_tokens ?? 0;
      const totalTokens = response.usage?.total_tokens ?? 0;
      const costUsd = calculateCost(model, {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: totalTokens,
      });

      return {
        content,
        usage: {
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          total_tokens: totalTokens,
          cost_usd: costUsd,
        },
        provider: 'openai',
        model,
      };
    } catch (err: unknown) {
      let msg = err instanceof OpenAI.APIError ? err.message : String(err);
      // Redact sensitive API keys if echoed in error text
      msg = msg.replace(/(sk-[a-zA-Z0-9_-]{10,}|AIza[a-zA-Z0-9_-]{10,})/g, '[REDACTED_API_KEY]');

      if (err instanceof OpenAI.APIError) {
        if (err.status === 429) {
          const retryAfter = parseInt(err.headers?.['retry-after'] ?? '60', 10) * 1000;
          throw new LLMRateLimitError('openai', retryAfter);
        }
        throw new LLMError(msg, 'openai', err.status);
      }
      throw new LLMError(msg, 'openai');
    }
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.client.models.list();
      return true;
    } catch {
      return false;
    }
  }
}
