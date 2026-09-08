-- ============================================================
-- Taskloom — Standard PostgreSQL Schema
-- Compatible with local PostgreSQL, Docker, AWS RDS, Neon, Railway, etc.
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- PROFILES / USERS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email        TEXT NOT NULL UNIQUE,
  display_name TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- AGENT RUNS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.agent_runs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       TEXT,
  goal          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'queued'
                  CHECK (status IN ('queued','running','completed','failed','cancelled')),
  llm_provider  TEXT NOT NULL DEFAULT 'openai',
  model         TEXT NOT NULL DEFAULT 'gpt-4o',
  total_tokens  INTEGER NOT NULL DEFAULT 0,
  total_cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at    TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_user_id   ON public.agent_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_status    ON public.agent_runs(status);
CREATE INDEX IF NOT EXISTS idx_agent_runs_created_at ON public.agent_runs(created_at DESC);

-- ============================================================
-- RUN STEPS (each thought / action / observation in the agent loop)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.run_steps (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id        UUID NOT NULL REFERENCES public.agent_runs(id) ON DELETE CASCADE,
  step_index    INTEGER NOT NULL,
  step_type     TEXT NOT NULL
                  CHECK (step_type IN ('thought','action','observation','reflection','plan','error','final')),
  content       TEXT NOT NULL,
  tool_name     TEXT,
  tool_input    JSONB,
  tool_output   JSONB,
  prompt_tokens    INTEGER DEFAULT 0,
  completion_tokens INTEGER DEFAULT 0,
  cost_usd      NUMERIC(10,6) DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'running'
                  CHECK (status IN ('running','completed','failed')),
  error_message TEXT,
  duration_ms   INTEGER,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_run_steps_run_id     ON public.run_steps(run_id);
CREATE INDEX IF NOT EXISTS idx_run_steps_step_index ON public.run_steps(run_id, step_index);

-- ============================================================
-- TOOL CALLS (detailed log of every tool invocation)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.tool_calls (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  step_id       UUID NOT NULL REFERENCES public.run_steps(id) ON DELETE CASCADE,
  run_id        UUID NOT NULL REFERENCES public.agent_runs(id) ON DELETE CASCADE,
  tool_name     TEXT NOT NULL,
  input         JSONB NOT NULL,
  output        JSONB,
  status        TEXT NOT NULL DEFAULT 'running'
                  CHECK (status IN ('running','completed','failed','timeout')),
  error_message TEXT,
  duration_ms   INTEGER,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tool_calls_run_id  ON public.tool_calls(run_id);
CREATE INDEX IF NOT EXISTS idx_tool_calls_step_id ON public.tool_calls(step_id);

-- ============================================================
-- COST TRACKING (per LLM call, aggregated per run)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.cost_tracking (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id            UUID NOT NULL REFERENCES public.agent_runs(id) ON DELETE CASCADE,
  step_id           UUID REFERENCES public.run_steps(id) ON DELETE SET NULL,
  llm_provider      TEXT NOT NULL,
  model             TEXT NOT NULL,
  prompt_tokens     INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens      INTEGER GENERATED ALWAYS AS (prompt_tokens + completion_tokens) STORED,
  cost_usd          NUMERIC(10,6) NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cost_tracking_run_id ON public.cost_tracking(run_id);

-- ============================================================
-- FUNCTION: Update run totals after each cost entry
-- ============================================================
CREATE OR REPLACE FUNCTION update_run_totals()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.agent_runs
  SET
    total_tokens   = (SELECT COALESCE(SUM(total_tokens), 0)   FROM public.cost_tracking WHERE run_id = NEW.run_id),
    total_cost_usd = (SELECT COALESCE(SUM(cost_usd), 0)       FROM public.cost_tracking WHERE run_id = NEW.run_id)
  WHERE id = NEW.run_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_run_totals ON public.cost_tracking;
CREATE TRIGGER trg_update_run_totals
AFTER INSERT ON public.cost_tracking
FOR EACH ROW EXECUTE FUNCTION update_run_totals();
