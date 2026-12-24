import { LLMMessage, LLMResponse, AgentDecision, LLMProvider } from '@taskloom/shared';
import { getLLMRouter } from '../llm/router';
import { BaseTool, formatToolsForPrompt } from '../tools/base';

// ============================================================
// Agent Planner
// Wraps LLM calls with the ReAct prompt framework:
//   Thought → Action → Observation → Reflection → Answer
// ============================================================

const SYSTEM_PROMPT = `You are an autonomous AI agent that completes tasks step by step.
You follow the ReAct framework: Reason about what to do, then Act using available tools.

## Rules
1. Always think before acting. Write your reasoning in a "Thought:" section.
2. Use exactly ONE tool per turn, or give a final answer.
3. After using a tool, wait for the observation before deciding the next step.
4. Be efficient — don't use more steps than necessary.
5. If a tool fails, try a different approach or use a different tool.
6. Stop if you reach the final answer — don't keep going unnecessarily.
7. Max iterations: {MAX_ITERATIONS}. If you're close to the limit, wrap up with what you have.
8. For any multi-line code or text in JSON values, properly escape control characters (e.g. \\n for newlines).

## Response Format
ALWAYS respond in this exact JSON format (no markdown, no code fences):
{
  "thought": "Your detailed reasoning about the current situation and what to do next",
  "action": "tool" | "final_answer",
  "tool": "tool_name_here",       // only when action is "tool"
  "tool_input": { ... },           // only when action is "tool"
  "final_answer": "..."            // only when action is "final_answer"
}

## Available Tools
{TOOLS_DESCRIPTION}

## Important
- tool_input must match the tool's parameter schema exactly.
- final_answer should be a complete, helpful response to the user's goal.
- If you cannot complete the task, explain why in final_answer.`;

export interface PlannerOptions {
  model: string;
  maxIterations: number;
  preferredProvider?: LLMProvider;
}

export class AgentPlanner {
  private router = getLLMRouter();

  buildSystemPrompt(tools: BaseTool[], maxIterations: number): string {
    return SYSTEM_PROMPT
      .replace('{MAX_ITERATIONS}', String(maxIterations))
      .replace('{TOOLS_DESCRIPTION}', formatToolsForPrompt(tools));
  }

  async plan(
    messages: LLMMessage[],
    options: PlannerOptions
  ): Promise<{ decision: AgentDecision; llmResponse: LLMResponse }> {
    const llmResponse = await this.router.complete({
      messages,
      model: options.model,
      temperature: 0.1, // Low temp for consistent JSON output
      maxTokens: 2048,
      preferredProvider: options.preferredProvider,
    });

    const decision = this.parseDecision(llmResponse.content);
    return { decision, llmResponse };
  }

  private cleanControlChars(jsonString: string): string {
    let inString = false;
    let escaped = false;
    let result = '';

    for (let i = 0; i < jsonString.length; i++) {
      const char = jsonString[i];

      if (escaped) {
        result += char;
        escaped = false;
        continue;
      }

      if (char === '\\') {
        result += char;
        escaped = true;
        continue;
      }

      if (char === '"') {
        inString = !inString;
        result += char;
        continue;
      }

      if (inString) {
        if (char === '\n') {
          result += '\\n';
        } else if (char === '\r') {
          result += '\\r';
        } else if (char === '\t') {
          result += '\\t';
        } else {
          const code = char.charCodeAt(0);
          if (code < 32) {
            result += '\\u' + code.toString(16).padStart(4, '0');
          } else {
            result += char;
          }
        }
      } else {
        result += char;
      }
    }

    return result;
  }

  parseDecision(content: string): AgentDecision {
    let cleaned = content.trim();

    // 1. Strip markdown fences if LLM wrapped JSON in ```json ... ```
    const jsonMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      cleaned = jsonMatch[1].trim();
    } else {
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.substring(firstBrace, lastBrace + 1);
      }
    }

    // 2. Standard JSON parse
    try {
      const parsed = JSON.parse(cleaned);
      return this.validateAndNormalizeDecision(parsed);
    } catch (e1) {
      // 3. Clean control chars and retry JSON parse
      try {
        const sanitized = this.cleanControlChars(cleaned);
        const parsed = JSON.parse(sanitized);
        return this.validateAndNormalizeDecision(parsed);
      } catch (e2) {
        console.warn('[Planner] Standard JSON parsing failed, attempting regex extraction fallback...');
        return this.extractFallbackDecision(content);
      }
    }
  }

  private extractFallbackDecision(rawContent: string): AgentDecision {
    // Attempt regex extraction for thought
    let thought = 'Analyzing goal and formulating response.';
    const thoughtMatch = rawContent.match(/"thought"\s*:\s*"((?:[^"\\]|\\.)*)"/s) ||
                         rawContent.match(/"thought"\s*:\s*`([\s\S]*?)`/s);
    if (thoughtMatch) {
      thought = this.unescapeString(thoughtMatch[1]);
    }

    // Attempt regex extraction for final_answer
    const finalAnswerMatch = rawContent.match(/"final_answer"\s*:\s*"([\s\S]*?)"\s*\}?\s*$/s) ||
                             rawContent.match(/"final_answer"\s*:\s*"([\s\S]*?)"\s*,\s*"/s) ||
                             rawContent.match(/"final_answer"\s*:\s*([\s\S]*)$/s);

    if (finalAnswerMatch) {
      let extracted = finalAnswerMatch[1].trim();
      // Remove trailing quotes/braces if present
      if (extracted.endsWith('"}') || extracted.endsWith('"}')) {
        extracted = extracted.slice(0, -2);
      } else if (extracted.endsWith('"')) {
        extracted = extracted.slice(0, -1);
      }
      extracted = this.unescapeString(extracted);

      return {
        thought,
        action: 'final_answer',
        final_answer: extracted,
      };
    }

    // If no final_answer field match, but text doesn't look like valid JSON at all, treat rawContent as the answer
    let cleanText = rawContent.trim();
    if (cleanText.startsWith('{') && cleanText.endsWith('}')) {
      // Strip outer braces if JSON-like
      try {
        const lines = cleanText.split('\n').filter(l => !l.includes('"thought":') && !l.includes('"action":'));
        cleanText = lines.join('\n').replace(/^[\s\{\}"]+/, '').replace(/[\s\}\}"]+$/, '');
      } catch {}
    }

    return {
      thought,
      action: 'final_answer',
      final_answer: cleanText,
    };
  }

  private unescapeString(str: string): string {
    return str
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }

  private validateAndNormalizeDecision(parsed: any): AgentDecision {
    if (!parsed.thought || !parsed.action) {
      throw new Error('Missing required fields: thought, action');
    }
    if (parsed.action === 'tool' && !parsed.tool) {
      throw new Error('Tool action requires a tool name');
    }
    if (parsed.action === 'final_answer' && !parsed.final_answer) {
      throw new Error('final_answer action requires final_answer text');
    }

    return parsed as AgentDecision;
  }
}
