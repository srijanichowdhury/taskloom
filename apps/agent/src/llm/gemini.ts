import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { LLMResponse } from '@taskloom/shared';
import {
  BaseLLMProvider,
  LLMCallOptions,
  LLMError,
  LLMRateLimitError,
  calculateCost,
} from './base';

export class GeminiProvider extends BaseLLMProvider {
  readonly providerName = 'gemini' as const;
  readonly defaultModel = 'gemini-3.5-flash-lite';

  private client: GoogleGenerativeAI;

  constructor() {
    super();
    const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
    if (!apiKey || apiKey === 'AIza...' || apiKey.includes('your-key')) {
      throw new Error('GOOGLE_GEMINI_API_KEY environment variable is not configured');
    }
    this.client = new GoogleGenerativeAI(apiKey);
  }

  async complete(options: LLMCallOptions): Promise<LLMResponse> {
    const model = options.model || this.defaultModel;
    try {
      const systemMessage = options.messages.find(m => m.role === 'system');
      const conversationMessages = options.messages.filter(m => m.role !== 'system');

      const genModel = this.client.getGenerativeModel({
        model,
        systemInstruction: systemMessage?.content
          ? { role: 'system', parts: [{ text: systemMessage.content }] }
          : undefined,
        safetySettings: [
          { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,       threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
          { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
          { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
          { category: HarmCategory.HARM_CATEGORY_HARASSMENT,        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
        ],
        generationConfig: {
          temperature: options.temperature ?? 0.2,
          maxOutputTokens: options.maxTokens ?? 4096,
        },
      });

      const chat = genModel.startChat({
        history: conversationMessages.slice(0, -1).map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
      });

      const lastMessage = conversationMessages[conversationMessages.length - 1];
      const result = await chat.sendMessage(lastMessage?.content ?? '');
      const response = result.response;

      const content = response.text();
      const usage = response.usageMetadata;

      const promptTokens = usage?.promptTokenCount ?? 0;
      const completionTokens = usage?.candidatesTokenCount ?? 0;
      const totalTokens = usage?.totalTokenCount ?? (promptTokens + completionTokens);
      const costUsd = calculateCost(model, { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: totalTokens });

      return {
        content,
        usage: {
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          total_tokens: totalTokens,
          cost_usd: costUsd,
        },
        provider: 'gemini',
        model,
      };
    } catch (err: unknown) {
      let msg = err instanceof Error ? err.message : String(err);

      // Clean up sensitive data or giant system prompt / field violation dumps
      if (msg.includes('fieldViolations') || msg.includes('system_instruction')) {
        msg = 'Gemini API Error: Invalid request parameter format';
      } else {
        // Redact any API key tokens from error message
        msg = msg.replace(/(sk-[a-zA-Z0-9_-]{10,}|AIza[a-zA-Z0-9_-]{10,})/g, '[REDACTED_API_KEY]');
      }

      if (msg.includes('429') || msg.toLowerCase().includes('quota')) {
        throw new LLMRateLimitError('gemini', 60_000);
      }
      throw new LLMError(msg, 'gemini');
    }
  }

  async isAvailable(): Promise<boolean> {
    try {
      const genModel = this.client.getGenerativeModel({ model: this.defaultModel });
      await genModel.generateContent('ping');
      return true;
    } catch {
      return false;
    }
  }
}
