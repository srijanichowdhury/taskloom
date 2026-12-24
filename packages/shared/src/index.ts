// ============================================================
// Taskloom — Shared TypeScript Types
// Used by both the agent backend and the Next.js frontend
// ============================================================

// ── Run Status ───────────────────────────────────────────────
export type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

// ── Step Types ───────────────────────────────────────────────
export type StepType = 'thought' | 'action' | 'observation' | 'reflection' | 'plan' | 'error' | 'final';

// ── LLM Providers ────────────────────────────────────────────
export type LLMProvider = 'openai' | 'gemini' | 'anthropic';

// ── Agent Run (matches agent_runs table) ─────────────────────
export interface AgentRun {
  id: string;
  user_id: string | null;
  goal: string;
  status: RunStatus;
  llm_provider: LLMProvider;
  model: string;
  total_tokens: number;
  total_cost_usd: number;
  error_message?: string;
  started_at?: string;
  completed_at?: string;
  created_at: string;
  // joined steps (optional, for detail view)
  steps?: RunStep[];
}

// ── Run Step (matches run_steps table) ───────────────────────
export interface RunStep {
  id: string;
  run_id: string;
  step_index: number;
  step_type: StepType;
  content: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_output?: Record<string, unknown>;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
  status: 'running' | 'completed' | 'failed';
  error_message?: string;
  duration_ms?: number;
  created_at: string;
}

// ── Tool Call (matches tool_calls table) ─────────────────────
export interface ToolCall {
  id: string;
  step_id: string;
  run_id: string;
  tool_name: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  status: 'running' | 'completed' | 'failed' | 'timeout';
  error_message?: string;
  duration_ms?: number;
  created_at: string;
}

// ── Cost Record ───────────────────────────────────────────────
export interface CostRecord {
  id: string;
  run_id: string;
  step_id?: string;
  llm_provider: LLMProvider;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost_usd: number;
  created_at: string;
}

// ── API Request/Response Types ────────────────────────────────
export interface CreateRunRequest {
  goal: string;
  llm_provider?: LLMProvider;
  model?: string;
  user_id?: string;
}

export interface CreateRunResponse {
  run_id: string;
  status: RunStatus;
}

export interface RunStats {
  total_runs: number;
  completed_runs: number;
  failed_runs: number;
  running_runs: number;
  cancelled_runs: number;
  total_cost_usd: number;
  total_tokens: number;
}

export interface GetRunsResponse {
  runs: AgentRun[];
  total: number;
  limit?: number;
  offset?: number;
  stats?: RunStats;
}

// ── WebSocket Event Payloads ──────────────────────────────────
export interface WsStepEvent {
  event: 'step';
  run_id: string;
  step: RunStep;
}

export interface WsRunStatusEvent {
  event: 'run_status';
  run_id: string;
  status: RunStatus;
  total_cost_usd?: number;
  total_tokens?: number;
  error_message?: string;
}

export interface WsToolCallEvent {
  event: 'tool_call';
  run_id: string;
  tool_call: ToolCall;
}

export type WsEvent = WsStepEvent | WsRunStatusEvent | WsToolCallEvent;

// ── Agent Internal State Machine Types ───────────────────────
export type AgentPhase = 'plan' | 'act' | 'observe' | 'reflect' | 'done' | 'failed';

export interface AgentState {
  run_id: string;
  goal: string;
  phase: AgentPhase;
  step_index: number;
  steps: RunStep[];
  max_iterations: number;
  llm_provider: LLMProvider;
  model: string;
}

// ── LLM Types ────────────────────────────────────────────────
export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost_usd: number;
}

export interface LLMResponse {
  content: string;
  usage: LLMUsage;
  provider: LLMProvider;
  model: string;
}

// ── Tool Types ────────────────────────────────────────────────
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, {
      type: string;
      description: string;
      enum?: string[];
    }>;
    required: string[];
  };
}

export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
  duration_ms: number;
}

// ── Agent Decision (parsed from LLM response) ────────────────
export interface AgentDecision {
  thought: string;
  action: 'tool' | 'final_answer';
  tool?: string;
  tool_input?: Record<string, unknown>;
  final_answer?: string;
}
