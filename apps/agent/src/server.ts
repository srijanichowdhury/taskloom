import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { createServer } from 'http';
import cors from 'cors';
import { initSocketServer } from './socket/server';
import { AgentLoop } from './agent/loop';
import {
  createAgentRun,
  updateAgentRun,
  getAgentRun,
  listAgentRuns,
  cancelAgentRun,
} from './db/queries';

// ============================================================
// Express Server — REST API + Socket.IO
// ============================================================

const app = express();
const httpServer = createServer(app);

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));

// Initialize Socket.IO
initSocketServer(httpServer);

// In-memory set of currently running agents (for cancellation)
const runningAgents = new Map<string, { cancel: () => void }>();

// ── Health Check ─────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// ── POST /api/runs — Create and start a new agent run ────────
app.post('/api/runs', async (req: Request, res: Response) => {
  try {
    const { goal, llm_provider = 'openai', model = 'gpt-4o-mini' } = req.body;

    if (!goal || typeof goal !== 'string' || goal.trim().length === 0) {
      return res.status(400).json({ error: 'goal is required and must be a non-empty string' });
    }
    if (goal.length > 2000) {
      return res.status(400).json({ error: 'goal must be under 2000 characters' });
    }

    // Get user_id from authorization header or request body
    let userId: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      // In production, decode/verify the JWT token
      userId = req.body.user_id;
    }

    // Kick off the agent run asynchronously
    const loop = new AgentLoop();

    // Create a placeholder run to return immediately
    const initialRun = await createAgentRun({
      user_id: userId,
      goal: goal.trim(),
      llm_provider: llm_provider as 'openai' | 'gemini',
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
            llmProvider: llm_provider as 'openai' | 'gemini',
            model,
          });
        }
      } catch (err) {
        console.error(`[Server] Agent run ${runId} crashed:`, err);
        await updateAgentRun(runId, {
          status: 'failed',
          completed_at: new Date().toISOString(),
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
    const limit = Math.min(parseInt(String(req.query.limit ?? '20')), 100);
    const offset = parseInt(String(req.query.offset ?? '0'));
    const userId = req.query.user_id as string | undefined;

    const { runs, total } = await listAgentRuns(userId, limit, offset);
    return res.json({ runs, total, limit, offset });
  } catch (err) {
    console.error('[Server] GET /api/runs error:', err);
    return res.status(500).json({ error: 'Failed to fetch runs' });
  }
});

// ── GET /api/runs/:id — Get a single run with steps ──────────
app.get('/api/runs/:id', async (req: Request, res: Response) => {
  try {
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
    const agent = runningAgents.get(id);
    if (agent) {
      agent.cancel();
      runningAgents.delete(id);
    }
    await cancelAgentRun(id);
    return res.json({ success: true });
  } catch (err) {
    console.error('[Server] POST /api/runs/:id/cancel error:', err);
    return res.status(500).json({ error: 'Failed to cancel run' });
  }
});

// ── Error Handler ─────────────────────────────────────────────
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server] Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start ─────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT ?? '3001', 10);
httpServer.listen(PORT, () => {
  console.log(`\n🚀 Taskloom Agent Server running on http://localhost:${PORT}`);
  console.log(`📡 Socket.IO ready`);
  console.log(`🗄️  Connected to PostgreSQL`);
  console.log(`\nEndpoints:`);
  console.log(`  POST   /api/runs`);
  console.log(`  GET    /api/runs`);
  console.log(`  GET    /api/runs/:id`);
  console.log(`  POST   /api/runs/:id/cancel\n`);
});

export default app;
