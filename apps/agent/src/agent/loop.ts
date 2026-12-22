import { v4 as uuidv4 } from 'uuid';
import { LLMMessage, AgentState, RunStep, LLMProvider } from '@taskloom/shared';
import { AgentPlanner } from './planner';
import { BaseTool } from '../tools/base';
import { CodeExecutionTool } from '../tools/code_exec';
import { WebSearchTool } from '../tools/web_search';
import { HttpCallTool } from '../tools/http_call';
import {
  createAgentRun,
  updateAgentRun,
  createRunStep,
  updateRunStep,
  createToolCall,
  updateToolCall,
  recordCost,
} from '../db/queries';
import { emitStep, emitRunStatus, emitToolCall } from '../socket/server';

// ============================================================
// Core Agent Loop — State Machine Implementation
// ============================================================
//
// State Machine:
//
//   START → plan → act → observe → reflect → (back to act or done)
//                                           ↓
//                                    [max iterations] → forced termination
//                   ↓
//              [error] → failed
//
// Each iteration:
//   1. Build conversation history from all previous steps
//   2. Call LLM (plan/reflect = thought + action decision)
//   3. If action = tool → execute tool → observe
//   4. If action = final_answer → done
//   5. Emit Socket.IO events for every state change
//   6. Persist to DB
// ============================================================

const MAX_ITERATIONS = 15;
const MAX_RETRIES_PER_STEP = 2;

export interface StartRunOptions {
  runId?: string;
  goal: string;
  userId?: string;
  llmProvider?: LLMProvider;
  model?: string;
  isCancelled?: () => boolean;
}

export interface AgentRunResult {
  run_id: string;
  status: 'completed' | 'failed' | 'cancelled';
  final_answer?: string;
  total_steps: number;
  total_cost_usd: number;
  total_tokens: number;
}

export class AgentLoop {
  private planner = new AgentPlanner();
  private tools: Map<string, BaseTool>;

  constructor() {
    // Register all available tools
    this.tools = new Map();
    this.registerTool(new WebSearchTool());
    this.registerTool(new HttpCallTool());

    // Code execution only if Docker is available
    try {
      this.registerTool(new CodeExecutionTool());
    } catch (err) {
      console.warn('[AgentLoop] CodeExecutionTool not available:', err instanceof Error ? err.message : err);
    }
  }

  private registerTool(tool: BaseTool): void {
    this.tools.set(tool.name, tool);
  }

  async run(options: StartRunOptions): Promise<AgentRunResult> {
    const { goal, userId, llmProvider = 'openai', model = 'gpt-4o-mini', isCancelled } = options;
    const checkCancelled = () => Boolean(isCancelled?.());

    // 1. Use existing run ID or create DB record
    let runId: string;
    if (options.runId) {
      runId = options.runId;
    } else {
      const run = await createAgentRun({ user_id: userId, goal, llm_provider: llmProvider, model });
      runId = run.id;
    }

    console.log(`[AgentLoop] Starting run ${runId}: "${goal}"`);

    // 2. Mark as running
    await updateAgentRun(runId, { status: 'running', started_at: new Date().toISOString() });
    emitRunStatus({ event: 'run_status', run_id: runId, status: 'running' });

    // 3. Initialize state
    const state: AgentState = {
      run_id: runId,
      goal,
      phase: 'plan',
      step_index: 0,
      steps: [],
      max_iterations: MAX_ITERATIONS,
      llm_provider: llmProvider,
      model,
    };

    const conversationHistory: LLMMessage[] = [];
    let totalCostUsd = 0;
    let totalTokens = 0;
    let finalAnswer: string | undefined;
    let runFailed = false;
    let failureReason: string | undefined;

    // Build system message
    const systemMessage: LLMMessage = {
      role: 'system',
      content: this.planner.buildSystemPrompt(
        Array.from(this.tools.values()),
        MAX_ITERATIONS
      ),
    };

    conversationHistory.push(systemMessage);
    conversationHistory.push({ role: 'user', content: `Goal: ${goal}` });

    // 4. Main agent loop
    while (state.step_index < MAX_ITERATIONS && state.phase !== 'done' && state.phase !== 'failed' && !checkCancelled()) {
      state.step_index++;
      let stepSucceeded = false;
      let lastError: string | undefined;

      let thoughtStep: RunStep | null = null;

      // Retry loop for transient LLM errors
      for (let attempt = 0; attempt < MAX_RETRIES_PER_STEP; attempt++) {
        if (checkCancelled()) break;
        try {
          // ── PLAN/REFLECT PHASE: Call LLM ─────────────────────
          if (!thoughtStep) {
            thoughtStep = await createRunStep({
              run_id: runId,
              step_index: state.step_index * 10,      // leave gap for sub-steps
              step_type: 'thought',
              content: '...',                          // placeholder while LLM runs
              prompt_tokens: 0,
              completion_tokens: 0,
              cost_usd: 0,
              status: 'running',
            });

            emitStep({
              event: 'step',
              run_id: runId,
              step: { ...thoughtStep, content: 'Thinking...' },
            });
          }

          const { decision, llmResponse } = await this.planner.plan(
            conversationHistory,
            { model, maxIterations: MAX_ITERATIONS, preferredProvider: llmProvider }
          );

          // Update thought step with real content in DB as well as live socket
          await updateRunStep(thoughtStep.id, {
            content: decision.thought,
            status: 'completed',
            prompt_tokens: llmResponse.usage.prompt_tokens,
            completion_tokens: llmResponse.usage.completion_tokens,
            cost_usd: llmResponse.usage.cost_usd,
          });

          // Record cost
          await recordCost({
            run_id: runId,
            step_id: thoughtStep.id,
            llm_provider: llmResponse.provider,
            model: llmResponse.model,
            prompt_tokens: llmResponse.usage.prompt_tokens,
            completion_tokens: llmResponse.usage.completion_tokens,
            cost_usd: llmResponse.usage.cost_usd,
          });

          totalCostUsd += llmResponse.usage.cost_usd;
          totalTokens += llmResponse.usage.total_tokens;

          // Emit live cost/token update during the run
          emitRunStatus({
            event: 'run_status',
            run_id: runId,
            status: 'running',
            total_cost_usd: totalCostUsd,
            total_tokens: totalTokens,
          });

          const updatedThoughtStep: RunStep = {
            ...thoughtStep,
            content: decision.thought,
            status: 'completed',
            prompt_tokens: llmResponse.usage.prompt_tokens,
            completion_tokens: llmResponse.usage.completion_tokens,
            cost_usd: llmResponse.usage.cost_usd,
          };
          state.steps.push(updatedThoughtStep);
          emitStep({ event: 'step', run_id: runId, step: updatedThoughtStep });

          if (checkCancelled()) break;

          // ── FINAL ANSWER: Done ───────────────────────────────
          if (decision.action === 'final_answer') {
            finalAnswer = decision.final_answer;
            state.phase = 'done';

            const finalStep = await createRunStep({
              run_id: runId,
              step_index: state.step_index * 10 + 5,
              step_type: 'final',
              content: finalAnswer ?? '',
              prompt_tokens: 0,
              completion_tokens: 0,
              cost_usd: 0,
              status: 'completed',
            });

            state.steps.push(finalStep);
            emitStep({ event: 'step', run_id: runId, step: finalStep });

            // Add to conversation history
            conversationHistory.push({ role: 'assistant', content: JSON.stringify(decision) });
            stepSucceeded = true;
            break;
          }

          // ── ACT PHASE: Execute Tool ──────────────────────────
          const toolName = decision.tool!;
          const toolInput = decision.tool_input ?? {};
          const tool = this.tools.get(toolName);

          const actionStep = await createRunStep({
            run_id: runId,
            step_index: state.step_index * 10 + 1,
            step_type: 'action',
            content: `Using tool: ${toolName}`,
            tool_name: toolName,
            tool_input: toolInput,
            prompt_tokens: 0,
            completion_tokens: 0,
            cost_usd: 0,
            status: 'running',
          });

          emitStep({ event: 'step', run_id: runId, step: actionStep });

          // Create tool call record
          const toolCallRecord = await createToolCall({
            step_id: actionStep.id,
            run_id: runId,
            tool_name: toolName,
            input: toolInput,
            status: 'running',
          });

          emitToolCall({ event: 'tool_call', run_id: runId, tool_call: toolCallRecord });

          let toolResult: { success: boolean; output: string; error?: string; duration_ms: number };

          if (!tool) {
            toolResult = {
              success: false,
              output: '',
              error: `Unknown tool: ${toolName}. Available tools: ${Array.from(this.tools.keys()).join(', ')}`,
              duration_ms: 0,
            };
          } else {
            toolResult = await tool.execute(toolInput);
          }

          // Update tool call record
          await updateToolCall(toolCallRecord.id, {
            status: toolResult.success ? 'completed' : 'failed',
            output: { result: toolResult.output, error: toolResult.error },
            error_message: toolResult.error,
            duration_ms: toolResult.duration_ms,
          });

          const updatedToolCall = {
            ...toolCallRecord,
            status: (toolResult.success ? 'completed' : 'failed') as 'completed' | 'failed',
            output: { result: toolResult.output, error: toolResult.error },
            error_message: toolResult.error,
            duration_ms: toolResult.duration_ms,
          };
          emitToolCall({ event: 'tool_call', run_id: runId, tool_call: updatedToolCall });

          // Update action step
          await updateRunStep(actionStep.id, {
            status: toolResult.success ? 'completed' : 'failed',
            tool_output: { result: toolResult.output, error: toolResult.error },
            error_message: toolResult.error,
            duration_ms: toolResult.duration_ms,
          });

          const updatedActionStep: RunStep = {
            ...actionStep,
            status: toolResult.success ? 'completed' : 'failed',
            tool_output: { result: toolResult.output, error: toolResult.error },
            error_message: toolResult.error,
            duration_ms: toolResult.duration_ms,
          };
          state.steps.push(updatedActionStep);
          emitStep({ event: 'step', run_id: runId, step: updatedActionStep });

          if (checkCancelled()) break;

          // ── OBSERVE PHASE: Feed result back to LLM ───────────
          const observationContent = toolResult.success
            ? `Tool "${toolName}" succeeded:\n${toolResult.output}`
            : `Tool "${toolName}" failed:\n${toolResult.error}\n\nPlease try a different approach.`;

          const observationStep = await createRunStep({
            run_id: runId,
            step_index: state.step_index * 10 + 2,
            step_type: 'observation',
            content: observationContent,
            tool_name: toolName,
            tool_output: { result: toolResult.output, error: toolResult.error },
            prompt_tokens: 0,
            completion_tokens: 0,
            cost_usd: 0,
            status: 'completed',
          });

          state.steps.push(observationStep);
          emitStep({ event: 'step', run_id: runId, step: observationStep });

          // Update conversation history
          conversationHistory.push({
            role: 'assistant',
            content: JSON.stringify(decision),
          });
          conversationHistory.push({
            role: 'user',
            content: `Observation: ${observationContent}`,
          });

          stepSucceeded = true;
          break; // Success, no retry needed

        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
          console.error(`[AgentLoop] Step ${state.step_index} attempt ${attempt + 1} failed:`, lastError);

          if (attempt < MAX_RETRIES_PER_STEP - 1) {
            // Brief wait before retry
            await new Promise(res => setTimeout(res, 1000 * (attempt + 1)));
          } else if (thoughtStep) {
            await updateRunStep(thoughtStep.id, {
              content: `Step failed: ${lastError}`,
              status: 'failed',
              error_message: lastError,
            });
            emitStep({
              event: 'step',
              run_id: runId,
              step: {
                ...thoughtStep,
                content: `Step failed: ${lastError}`,
                status: 'failed',
                error_message: lastError,
              },
            });
          }
        }
      }

      if (checkCancelled()) {
        break;
      }

      if (!stepSucceeded && state.phase !== 'done') {
        // All retries exhausted
        runFailed = true;
        failureReason = lastError ?? 'Unknown error';
        state.phase = 'failed';

        const errorStep = await createRunStep({
          run_id: runId,
          step_index: state.step_index * 10 + 9,
          step_type: 'error',
          content: `Agent failed after ${MAX_RETRIES_PER_STEP} retries: ${failureReason}`,
          prompt_tokens: 0,
          completion_tokens: 0,
          cost_usd: 0,
          status: 'failed',
          error_message: failureReason,
        });

        emitStep({ event: 'step', run_id: runId, step: errorStep });
        break;
      }
    }

    // ── Handle cancellation ───────────────────────────────────
    if (checkCancelled()) {
      await updateAgentRun(runId, {
        status: 'cancelled',
        completed_at: new Date().toISOString(),
        total_cost_usd: totalCostUsd,
        total_tokens: totalTokens,
      });

      emitRunStatus({
        event: 'run_status',
        run_id: runId,
        status: 'cancelled',
        total_cost_usd: totalCostUsd,
        total_tokens: totalTokens,
      });

      console.log(`[AgentLoop] Run ${runId} cancelled. Steps: ${state.step_index}, Cost: $${totalCostUsd.toFixed(6)}`);

      return {
        run_id: runId,
        status: 'cancelled',
        total_steps: state.step_index,
        total_cost_usd: totalCostUsd,
        total_tokens: totalTokens,
      };
    }

    // ── Handle max iterations exceeded ───────────────────────
    if (state.step_index >= MAX_ITERATIONS && state.phase !== 'done') {
      runFailed = true;
      failureReason = `Reached maximum iteration limit (${MAX_ITERATIONS}). Task may be incomplete.`;
      state.phase = 'failed';

      const maxIterStep = await createRunStep({
        run_id: runId,
        step_index: state.step_index * 10 + 9,
        step_type: 'error',
        content: failureReason,
        prompt_tokens: 0,
        completion_tokens: 0,
        cost_usd: 0,
        status: 'failed',
        error_message: failureReason,
      });
      emitStep({ event: 'step', run_id: runId, step: maxIterStep });
    }

    // 5. Finalize run in DB
    const finalStatus = state.phase === 'done' ? 'completed' : 'failed';

    await updateAgentRun(runId, {
      status: finalStatus,
      completed_at: new Date().toISOString(),
      error_message: failureReason,
      total_cost_usd: totalCostUsd,
      total_tokens: totalTokens,
    });

    emitRunStatus({
      event: 'run_status',
      run_id: runId,
      status: finalStatus,
      total_cost_usd: totalCostUsd,
      total_tokens: totalTokens,
      error_message: failureReason,
    });

    console.log(`[AgentLoop] Run ${runId} ${finalStatus}. Steps: ${state.step_index}, Cost: $${totalCostUsd.toFixed(6)}`);

    return {
      run_id: runId,
      status: finalStatus,
      final_answer: finalAnswer,
      total_steps: state.step_index,
      total_cost_usd: totalCostUsd,
      total_tokens: totalTokens,
    };
  }
}
