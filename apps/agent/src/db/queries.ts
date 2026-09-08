import { AgentRun, RunStep, ToolCall, CostRecord, LLMProvider, RunStatus } from '@taskloom/shared';
import { db } from './client';

// ============================================================
// Database Query Helpers
// Typed wrappers around standard PostgreSQL operations (pg)
// ============================================================

// Helper to format NUMERIC types to floats from pg driver strings
function formatAgentRun(row: any): AgentRun {
  if (!row) return row;
  return {
    ...row,
    total_tokens: Number(row.total_tokens ?? 0),
    total_cost_usd: Number(row.total_cost_usd ?? 0),
  };
}

function formatRunStep(row: any): RunStep {
  if (!row) return row;
  return {
    ...row,
    prompt_tokens: Number(row.prompt_tokens ?? 0),
    completion_tokens: Number(row.completion_tokens ?? 0),
    cost_usd: Number(row.cost_usd ?? 0),
    duration_ms: row.duration_ms ? Number(row.duration_ms) : undefined,
  };
}

// ── Agent Runs ───────────────────────────────────────────────

export async function createAgentRun(params: {
  user_id?: string;
  goal: string;
  llm_provider: LLMProvider;
  model: string;
}): Promise<AgentRun> {
  const query = `
    INSERT INTO agent_runs (user_id, goal, llm_provider, model, status)
    VALUES ($1, $2, $3, $4, 'queued')
    RETURNING *
  `;
  const values = [params.user_id ?? null, params.goal, params.llm_provider, params.model];
  const { rows } = await db.query(query, values);
  return formatAgentRun(rows[0]);
}

export async function updateAgentRun(
  runId: string,
  updates: Partial<Pick<AgentRun, 'status' | 'error_message' | 'started_at' | 'completed_at' | 'total_tokens' | 'total_cost_usd'>>
): Promise<void> {
  const keys = Object.keys(updates);
  if (keys.length === 0) return;

  const setClause = keys.map((key, idx) => `${key} = $${idx + 2}`).join(', ');
  const values = Object.values(updates);

  await db.query(`UPDATE agent_runs SET ${setClause} WHERE id = $1`, [runId, ...values]);
}

export async function getAgentRun(runId: string): Promise<AgentRun | null> {
  const runRes = await db.query('SELECT * FROM agent_runs WHERE id = $1', [runId]);
  if (runRes.rows.length === 0) return null;

  const stepsRes = await db.query(
    'SELECT * FROM run_steps WHERE run_id = $1 ORDER BY step_index ASC',
    [runId]
  );

  const run = formatAgentRun(runRes.rows[0]);
  run.steps = stepsRes.rows.map(formatRunStep);
  return run;
}

export async function listAgentRuns(
  userId?: string,
  limit = 50,
  offset = 0
): Promise<{ runs: AgentRun[]; total: number }> {
  let countQuery = 'SELECT COUNT(*)::int AS total FROM agent_runs';
  let dataQuery = 'SELECT * FROM agent_runs';
  const params: any[] = [];

  if (userId) {
    countQuery += ' WHERE user_id = $1';
    dataQuery += ' WHERE user_id = $1';
    params.push(userId);
  }

  const countRes = await db.query(countQuery, params);
  const total = countRes.rows[0]?.total ?? 0;

  dataQuery += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
  params.push(limit, offset);

  const dataRes = await db.query(dataQuery, params);
  const runs = dataRes.rows.map(formatAgentRun);

  return { runs, total };
}

export async function cancelAgentRun(runId: string): Promise<void> {
  await updateAgentRun(runId, { status: 'cancelled', completed_at: new Date().toISOString() });
}

// ── Run Steps ────────────────────────────────────────────────

export async function createRunStep(params: Omit<RunStep, 'id' | 'created_at'>): Promise<RunStep> {
  const query = `
    INSERT INTO run_steps (
      run_id, step_index, step_type, content, tool_name, tool_input, tool_output,
      prompt_tokens, completion_tokens, cost_usd, status, error_message, duration_ms
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING *
  `;
  const values = [
    params.run_id,
    params.step_index,
    params.step_type,
    params.content,
    params.tool_name ?? null,
    params.tool_input ? JSON.stringify(params.tool_input) : null,
    params.tool_output ? JSON.stringify(params.tool_output) : null,
    params.prompt_tokens ?? 0,
    params.completion_tokens ?? 0,
    params.cost_usd ?? 0,
    params.status ?? 'running',
    params.error_message ?? null,
    params.duration_ms ?? null,
  ];

  const { rows } = await db.query(query, values);
  return formatRunStep(rows[0]);
}

export async function updateRunStep(
  stepId: string,
  updates: Partial<Pick<RunStep, 'status' | 'error_message' | 'tool_output' | 'duration_ms' | 'prompt_tokens' | 'completion_tokens' | 'cost_usd'>>
): Promise<void> {
  const formattedUpdates: Record<string, any> = { ...updates };
  if (formattedUpdates.tool_output !== undefined) {
    formattedUpdates.tool_output = JSON.stringify(formattedUpdates.tool_output);
  }

  const keys = Object.keys(formattedUpdates);
  if (keys.length === 0) return;

  const setClause = keys.map((key, idx) => `${key} = $${idx + 2}`).join(', ');
  const values = Object.values(formattedUpdates);

  await db.query(`UPDATE run_steps SET ${setClause} WHERE id = $1`, [stepId, ...values]);
}

export async function getRunSteps(runId: string): Promise<RunStep[]> {
  const { rows } = await db.query(
    'SELECT * FROM run_steps WHERE run_id = $1 ORDER BY step_index ASC',
    [runId]
  );
  return rows.map(formatRunStep);
}

// ── Tool Calls ───────────────────────────────────────────────

export async function createToolCall(params: Omit<ToolCall, 'id' | 'created_at'>): Promise<ToolCall> {
  const query = `
    INSERT INTO tool_calls (step_id, run_id, tool_name, input, output, status, error_message, duration_ms)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *
  `;
  const values = [
    params.step_id,
    params.run_id,
    params.tool_name,
    params.input ? JSON.stringify(params.input) : '{}',
    params.output ? JSON.stringify(params.output) : null,
    params.status ?? 'running',
    params.error_message ?? null,
    params.duration_ms ?? null,
  ];

  const { rows } = await db.query(query, values);
  return rows[0] as ToolCall;
}

export async function updateToolCall(
  callId: string,
  updates: Partial<Pick<ToolCall, 'status' | 'output' | 'error_message' | 'duration_ms'>>
): Promise<void> {
  const formattedUpdates: Record<string, any> = { ...updates };
  if (formattedUpdates.output !== undefined) {
    formattedUpdates.output = JSON.stringify(formattedUpdates.output);
  }

  const keys = Object.keys(formattedUpdates);
  if (keys.length === 0) return;

  const setClause = keys.map((key, idx) => `${key} = $${idx + 2}`).join(', ');
  const values = Object.values(formattedUpdates);

  await db.query(`UPDATE tool_calls SET ${setClause} WHERE id = $1`, [callId, ...values]);
}

// ── Cost Tracking ────────────────────────────────────────────

export async function recordCost(params: {
  run_id: string;
  step_id?: string;
  llm_provider: LLMProvider;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
}): Promise<void> {
  try {
    const query = `
      INSERT INTO cost_tracking (run_id, step_id, llm_provider, model, prompt_tokens, completion_tokens, cost_usd)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `;
    const values = [
      params.run_id,
      params.step_id ?? null,
      params.llm_provider,
      params.model,
      params.prompt_tokens,
      params.completion_tokens,
      params.cost_usd,
    ];
    await db.query(query, values);
  } catch (error: any) {
    console.error('[DB] Failed to record cost:', error.message);
  }
}

export async function getCostSummary(runId: string): Promise<{ total_tokens: number; total_cost_usd: number }> {
  try {
    const query = `
      SELECT COALESCE(SUM(prompt_tokens + completion_tokens), 0)::int AS total_tokens,
             COALESCE(SUM(cost_usd), 0)::float AS total_cost_usd
      FROM cost_tracking
      WHERE run_id = $1
    `;
    const { rows } = await db.query(query, [runId]);
    if (rows.length === 0) return { total_tokens: 0, total_cost_usd: 0 };
    return {
      total_tokens: Number(rows[0].total_tokens ?? 0),
      total_cost_usd: Number(rows[0].total_cost_usd ?? 0),
    };
  } catch {
    return { total_tokens: 0, total_cost_usd: 0 };
  }
}
