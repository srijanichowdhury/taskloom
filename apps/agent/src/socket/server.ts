import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import { WsEvent, WsStepEvent, WsRunStatusEvent, WsToolCallEvent } from '@taskloom/shared';

// ============================================================
// Socket.IO Real-time Server
// ============================================================
// Clients join a room per run_id.
// Agent emits events into that room as steps are processed.
// ============================================================

let io: SocketIOServer | null = null;

function parseAllowedOrigins(): string[] {
  const raw = process.env.FRONTEND_URL ?? 'http://localhost:3000';
  return raw
    .split(',')
    .map(s => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = parseAllowedOrigins();
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket: Socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    // Client joins a room for a specific run
    socket.on('subscribe_run', (runId: string) => {
      if (typeof runId === 'string' && runId.length > 0) {
        socket.join(`run:${runId}`);
        console.log(`[Socket] ${socket.id} subscribed to run:${runId}`);
        socket.emit('subscribed', { run_id: runId });
      }
    });

    socket.on('unsubscribe_run', (runId: string) => {
      socket.leave(`run:${runId}`);
    });

    socket.on('disconnect', () => {
      console.log(`[Socket] Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

// ── Emit Helpers (called by the agent loop) ──────────────────

export function emitStep(event: WsStepEvent): void {
  io?.to(`run:${event.run_id}`).emit('step', event);
}

export function emitRunStatus(event: WsRunStatusEvent): void {
  io?.to(`run:${event.run_id}`).emit('run_status', event);
}

export function emitToolCall(event: WsToolCallEvent): void {
  io?.to(`run:${event.run_id}`).emit('tool_call', event);
}

export function emitRawEvent(runId: string, eventName: string, data: unknown): void {
  io?.to(`run:${runId}`).emit(eventName, data);
}
