import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { createServer } from 'http';
import cors from 'cors';
import { RunStatus, LLMProvider } from '@taskloom/shared';
import { initSocketServer, emitRunStatus } from './socket/server';
import { AgentLoop } from './agent/loop';
import { getLLMRouter } from './llm/router';
import { db } from './db/client';
import { ensureDatabaseSchema } from './db/migrate';
import {
  createAgentRun,
  updateAgentRun,
  getAgentRun,
  listAgentRuns,
  cancelAgentRun,
  deleteAgentRun,
} from './db/queries';

// ============================================================
// Express Server — REST API + Socket.IO
// ============================================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUSES: RunStatus[] = ['queued', 'running', 'completed', 'failed', 'cancelled'];
const VALID_PROVIDERS: LLMProvider[] = ['openai', 'gemini', 'anthropic'];

function getAllowedOrigins(): string[] {
  const raw = process.env.FRONTEND_URL ?? 'http://localhost:3000';
  return raw
    .split(',')
    .map(s => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const app = express();
const httpServer = createServer(app);
const allowedOrigins = getAllowedOrigins();

// Middleware
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, '');
    if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));

// Initialize Socket.IO
initSocketServer(httpServer);

// In-memory set of currently running agents (for cancellation)
const runningAgents = new Map<string, { cancel: () => void }>();

// ── Health Check ─────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  let dbConnected = false;
  try {
    await db.query('SELECT 1');
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  let providers: string[] = [];
  try {
    providers = getLLMRouter().getAvailableProviders();
  } catch {
    providers = [];
  }

  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? 'ok' : 'degraded',
    database: dbConnected ? 'connected' : 'disconnected',
    providers,
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// ── POST /api/runs — Create and start a new agent run ────────
app.post('/api/runs', async (req: Request, res: Response) => {
  try {
    const { goal, llm_provider = 'gemini', model = 'gemini-3.5-flash-lite', user_id } = req.body;
    const provider: LLMProvider = VALID_PROVIDERS.includes(llm_provider) ? llm_provider : 'gemini';

    if (!goal || typeof goal !== 'string' || goal.trim().length === 0) {
      return res.status(400).json({ error: 'goal is required and must be a non-empty string' });
    }
    if (goal.length > 2000) {
      return res.status(400).json({ error: 'goal must be under 2000 characters' });
    }

    // Read user_id cleanly (supports Google OAuth IDs and Guest IDs)
    const userId =
      typeof user_id === 'string' && user_id.trim().length > 0 && user_id.trim().length <= 128
        ? user_id.trim()
        : undefined;

    // Kick off the agent run asynchronously
    const loop = new AgentLoop();

    // Create a placeholder run to return immediately
    const initialRun = await createAgentRun({
      user_id: userId,
      goal: goal.trim(),
      llm_provider: provider,
      model,
    });

    const runId = initialRun.id;

    // Track cancellation
    let cancelled = false;
    runningAgents.set(runId, {
      cancel: () => { cancelled = true; },
    });

    // Start agent loop in background
    (async () => {
      try {
        if (!cancelled) {
          await loop.run({
            runId,
            goal: goal.trim(),
            userId,
            llmProvider: provider,
            model,
            isCancelled: () => cancelled,
          });
        }
      } catch (err) {
        console.error(`[Server] Agent run ${runId} crashed:`, err);
        await updateAgentRun(runId, {
          status: 'failed',
          completed_at: new Date().toISOString(),
          error_message: err instanceof Error ? err.message : String(err),
        });
        emitRunStatus({
          event: 'run_status',
          run_id: runId,
          status: 'failed',
          error_message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        runningAgents.delete(runId);
      }
    })();

    return res.status(201).json({ run_id: runId, status: 'queued' });
  } catch (err) {
    console.error('[Server] POST /api/runs error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// ── GET /api/runs — List all runs ────────────────────────────
app.get('/api/runs', async (req: Request, res: Response) => {
  try {
    const rawLimit = parseInt(String(req.query.limit ?? '20'), 10);
    const rawOffset = parseInt(String(req.query.offset ?? '0'), 10);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
    const userId = typeof req.query.user_id === 'string' && req.query.user_id.trim()
      ? req.query.user_id.trim()
      : undefined;
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : undefined;
    const status = rawStatus && VALID_STATUSES.includes(rawStatus as RunStatus)
      ? (rawStatus as RunStatus)
      : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;

    const { runs, total, stats } = await listAgentRuns(userId, limit, offset, { status, search });
    return res.json({ runs, total, limit, offset, stats });
  } catch (err) {
    console.error('[Server] GET /api/runs error:', err);
    return res.status(500).json({ error: 'Failed to fetch runs' });
  }
});

// ── GET /api/runs/:id — Get a single run with steps ──────────
app.get('/api/runs/:id', async (req: Request, res: Response) => {
  try {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid run ID format' });
    }
    const run = await getAgentRun(req.params.id);
    if (!run) return res.status(404).json({ error: 'Run not found' });
    return res.json(run);
  } catch (err) {
    console.error('[Server] GET /api/runs/:id error:', err);
    return res.status(500).json({ error: 'Failed to fetch run' });
  }
});

// ── POST /api/runs/:id/cancel — Cancel a running run ─────────
app.post('/api/runs/:id/cancel', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid run ID format' });
    }
    const agent = runningAgents.get(id);
    if (agent) {
      agent.cancel();
      runningAgents.delete(id);
    }
    await cancelAgentRun(id);
    emitRunStatus({ event: 'run_status', run_id: id, status: 'cancelled' });
    return res.json({ success: true });
  } catch (err) {
    console.error('[Server] POST /api/runs/:id/cancel error:', err);
    return res.status(500).json({ error: 'Failed to cancel run' });
  }
});

// ── DELETE /api/runs/:id — Delete a run ──────────────────────
app.delete('/api/runs/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid run ID format' });
    }
    const agent = runningAgents.get(id);
    if (agent) {
      agent.cancel();
      runningAgents.delete(id);
    }
    const deleted = await deleteAgentRun(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Run not found' });
    }
    return res.json({ success: true });
  } catch (err) {
    console.error('[Server] DELETE /api/runs/:id error:', err);
    return res.status(500).json({ error: 'Failed to delete run' });
  }
});

// ── Error Handler ─────────────────────────────────────────────
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server] Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start ─────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT ?? '3001', 10);

async function start() {
  await ensureDatabaseSchema();
  httpServer.listen(PORT, () => {
    console.log(`\n🚀 Taskloom Agent Server running on http://localhost:${PORT}`);
    console.log(`📡 Socket.IO ready`);
    console.log(`🗄️  Connected to PostgreSQL`);
    console.log(`\nEndpoints:`);
    console.log(`  POST   /api/runs`);
    console.log(`  GET    /api/runs`);
    console.log(`  GET    /api/runs/:id`);
    console.log(`  POST   /api/runs/:id/cancel`);
    console.log(`  DELETE /api/runs/:id\n`);
  });
}

start().catch(err => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});

export default app;
