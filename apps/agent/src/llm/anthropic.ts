import axios from 'axios';
import { LLMResponse } from '@taskloom/shared';
import {
  BaseLLMProvider,
  LLMCallOptions,
  LLMError,
  LLMRateLimitError,
  calculateCost,
} from './base';

interface AnthropicTextBlock {
  type: string;
  text?: string;
}

interface AnthropicResponse {
  content?: AnthropicTextBlock[];
  model?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
}

export class AnthropicProvider extends BaseLLMProvider {
  readonly providerName = 'anthropic' as const;
  readonly defaultModel = 'claude-sonnet-5-6';

  private apiKey: string;

  constructor() {
    super();
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey || apiKey === 'sk-ant-...' || apiKey.includes('your-key')) {
      throw new Error('ANTHROPIC_API_KEY environment variable is not configured');
    }
    this.apiKey = apiKey;
  }

  async complete(options: LLMCallOptions): Promise<LLMResponse> {
    const model = options.model || this.defaultModel;
    try {
      const systemMessage = options.messages.find(m => m.role === 'system');
      const rawMessages = options.messages.filter(m => m.role !== 'system');

      // Ensure alternating user/assistant messages as required by Anthropic Messages API
      const formattedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
      for (const m of rawMessages) {
        const role: 'user' | 'assistant' = m.role === 'assistant' ? 'assistant' : 'user';
        const last = formattedMessages[formattedMessages.length - 1];
        if (last && last.role === role) {
          last.content += `\n\n${m.content}`;
        } else {
          formattedMessages.push({ role, content: m.content });
        }
      }

      if (formattedMessages.length === 0) {
        formattedMessages.push({ role: 'user', content: 'Begin.' });
      }

      const response = await axios.post<AnthropicResponse>(
        'https://api.anthropic.com/v1/messages',
        {
          model,
          max_tokens: options.maxTokens ?? 4096,
          temperature: options.temperature ?? 0.2,
          ...(systemMessage?.content ? { system: systemMessage.content } : {}),
          messages: formattedMessages,
        },
        {
          headers: {
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          timeout: 60_000,
        }
      );

      const data = response.data;
      const content = (data.content ?? [])
        .filter(block => block.type === 'text' && block.text)
        .map(block => block.text)
        .join('\n');

      const promptTokens = data.usage?.input_tokens ?? 0;
      const completionTokens = data.usage?.output_tokens ?? 0;
      const totalTokens = promptTokens + completionTokens;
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
        provider: 'anthropic',
        model: data.model || model,
      };
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const rawErr = err.response?.data as { error?: { message?: string } } | undefined;
        let msg = rawErr?.error?.message || err.message || 'Anthropic API error';
        msg = msg.replace(/(sk-ant-[a-zA-Z0-9_-]{10,}|sk-[a-zA-Z0-9_-]{10,}|AIza[a-zA-Z0-9_-]{10,})/g, '[REDACTED_API_KEY]');

        if (status === 429) {
          const retryAfter = parseInt(String(err.response?.headers?.['retry-after'] ?? '60'), 10) * 1000;
          throw new LLMRateLimitError('anthropic', Number.isFinite(retryAfter) ? retryAfter : 60_000);
        }
        throw new LLMError(msg, 'anthropic', status);
      }

      const msg = String(err).replace(/(sk-ant-[a-zA-Z0-9_-]{10,}|sk-[a-zA-Z0-9_-]{10,}|AIza[a-zA-Z0-9_-]{10,})/g, '[REDACTED_API_KEY]');
      throw new LLMError(msg, 'anthropic');
    }
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.complete({
        messages: [{ role: 'user', content: 'ping' }],
        model: this.defaultModel,
        maxTokens: 16,
      });
      return true;
    } catch {
      return false;
    }
  }
}
