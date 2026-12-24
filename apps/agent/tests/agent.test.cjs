const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

// Ensure at least a dummy key is set so LLMRouter constructor doesn't throw during unit tests
process.env.GOOGLE_GEMINI_API_KEY = process.env.GOOGLE_GEMINI_API_KEY || 'AIzaTestDummyKey1234567890';

const { AgentPlanner } = require('../dist/agent/planner.js');
const { calculateCost } = require('../dist/llm/base.js');
const { LLMRouter } = require('../dist/llm/router.js');
const { GeminiProvider } = require('../dist/llm/gemini.js');
const { AnthropicProvider } = require('../dist/llm/anthropic.js');
const { HttpCallTool } = require('../dist/tools/http_call.js');
const { CodeExecutionTool } = require('../dist/tools/code_exec.js');

describe('AgentPlanner.parseDecision', () => {
  const planner = new AgentPlanner();

  it('parses valid JSON decision directly', () => {
    const raw = JSON.stringify({
      thought: 'I should search the web.',
      action: 'tool',
      tool: 'web_search',
      tool_input: { query: 'quantum computing 2025' },
    });

    const result = planner.parseDecision(raw);
    assert.equal(result.action, 'tool');
    assert.equal(result.tool, 'web_search');
    assert.deepEqual(result.tool_input, { query: 'quantum computing 2025' });
  });

  it('strips markdown json code fences', () => {
    const raw = '```json\n{"thought":"Done","action":"final_answer","final_answer":"42"}\n```';
    const result = planner.parseDecision(raw);
    assert.equal(result.action, 'final_answer');
    assert.equal(result.final_answer, '42');
  });

  it('handles unescaped literal newlines inside multi-line code strings', () => {
    const raw = `{
  "thought": "Calculate Fibonacci(10) in Python",
  "action": "tool",
  "tool": "execute_code",
  "tool_input": {
    "language": "python",
    "code": "def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)
print(fib(10))"
  }
}`;

    const result = planner.parseDecision(raw);
    assert.equal(result.action, 'tool');
    assert.equal(result.tool, 'execute_code');
    assert.equal(result.tool_input?.language, 'python');
    assert.match(String(result.tool_input?.code), /def fib\(n\):/);
    assert.match(String(result.tool_input?.code), /print\(fib\(10\)\)/);
  });

  it('falls back gracefully when JSON is malformed', () => {
    const raw = '{"thought": "Wrapping up", "action": "final_answer", "final_answer": "Here is the summary with "unescaped" quotes"}';
    const result = planner.parseDecision(raw);
    assert.equal(result.action, 'final_answer');
    assert.ok(result.final_answer && result.final_answer.length > 0);
  });
});

describe('calculateCost', () => {
  it('computes accurate USD cost for supported models', () => {
    const cost = calculateCost('gpt-4o-mini', {
      prompt_tokens: 1_000_000,
      completion_tokens: 1_000_000,
      total_tokens: 2_000_000,
    });
    assert.equal(Number(cost.toFixed(4)), 0.75);
  });

  it('computes accurate USD cost for gemini-2.5-flash', () => {
    const cost = calculateCost('gemini-2.5-flash', {
      prompt_tokens: 500_000,
      completion_tokens: 500_000,
      total_tokens: 1_000_000,
    });
    assert.equal(Number(cost.toFixed(4)), 0.375);
  });

  it('computes accurate USD cost for claude-sonnet-5-6', () => {
    const cost = calculateCost('claude-sonnet-5-6', {
      prompt_tokens: 1_000_000,
      completion_tokens: 1_000_000,
      total_tokens: 2_000_000,
    });
    assert.equal(Number(cost.toFixed(4)), 18);
  });

  it('returns 0 for unknown models', () => {
    const cost = calculateCost('unknown-model', {
      prompt_tokens: 1000,
      completion_tokens: 1000,
      total_tokens: 2000,
    });
    assert.equal(cost, 0);
  });
});

describe('LLMRouter cross-provider model fallback', () => {
  it('maps cross-provider model IDs to each fallback provider default model', () => {
    process.env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'sk-ant-testdummykey123456';
    const router = new LLMRouter('gemini');
    const gemini = new GeminiProvider();
    const anthropic = new AnthropicProvider();

    assert.equal(router.resolveModelForProvider(gemini, 'claude-sonnet-5-6'), 'gemini-3.5-flash-lite');
    assert.equal(router.resolveModelForProvider(gemini, 'gpt-6.2-sol'), 'gemini-3.5-flash-lite');
    assert.equal(router.resolveModelForProvider(gemini, 'gemini-3-flash-preview'), 'gemini-3-flash-preview');
    assert.equal(router.resolveModelForProvider(anthropic, 'gemini-3.5-flash-lite'), 'claude-sonnet-5-6');
    assert.equal(router.resolveModelForProvider(anthropic, 'claude-opus-5-6'), 'claude-opus-5-6');
  });
});

describe('HttpCallTool SSRF guard', () => {
  const httpTool = new HttpCallTool();

  it('blocks localhost and private IPv4 ranges', async () => {
    for (const url of [
      'http://localhost:3001/health',
      'http://127.0.0.1:5432',
      'http://10.0.0.1/admin',
      'http://192.168.1.1/',
      'http://172.16.0.5/',
      'not-a-valid-url',
    ]) {
      const res = await httpTool.execute({ url, method: 'GET' });
      assert.equal(res.success, false);
      assert.match(res.error ?? '', /Blocked/);
    }
  });
});

describe('CodeExecutionTool fallback', () => {
  const codeTool = new CodeExecutionTool();

  it('executes JavaScript cleanly', async () => {
    const res = await codeTool.execute({
      language: 'javascript',
      code: 'console.log(6 * 7);',
      timeout: 5,
    });
    assert.equal(res.success, true);
    assert.equal(res.output.trim(), '42');
  });

  it('executes Python cleanly', async () => {
    const res = await codeTool.execute({
      language: 'python',
      code: 'print(sum(range(1, 6)))',
      timeout: 5,
    });
    assert.equal(res.success, true);
    assert.equal(res.output.trim(), '15');
  });
});
