'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { WsEvent, RunStep, RunStatus, ToolCall } from '@taskloom/shared';

// ============================================================
// Socket.IO Client Hook
// Manages connection lifecycle and event subscription per run
// ============================================================

const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL ?? 'http://localhost:3001';

// Singleton socket connection
let globalSocket: Socket | null = null;

function getSocket(): Socket {
  if (!globalSocket) {
    globalSocket = io(AGENT_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
  } else if (globalSocket.disconnected) {
    globalSocket.connect();
  }
  return globalSocket;
}

export interface UseRunSocketOptions {
  runId: string;
  onStep?: (step: RunStep) => void;
  onRunStatus?: (status: RunStatus, meta?: { total_cost_usd?: number; total_tokens?: number; error_message?: string }) => void;
  onToolCall?: (toolCall: ToolCall) => void;
  enabled?: boolean;
}

export function useRunSocket({
  runId,
  onStep,
  onRunStatus,
  onToolCall,
  enabled = true,
}: UseRunSocketOptions) {
  const socketRef = useRef<Socket | null>(null);

  const onStepRef = useRef(onStep);
  const onRunStatusRef = useRef(onRunStatus);
  const onToolCallRef = useRef(onToolCall);

  // Keep refs up to date without re-subscribing
  useEffect(() => { onStepRef.current = onStep; }, [onStep]);
  useEffect(() => { onRunStatusRef.current = onRunStatus; }, [onRunStatus]);
  useEffect(() => { onToolCallRef.current = onToolCall; }, [onToolCall]);

  useEffect(() => {
    if (!enabled || !runId) return;

    const socket = getSocket();
    socketRef.current = socket;

    const handleConnect = () => {
      socket.emit('subscribe_run', runId);
    };

    const handleStep = (event: WsEvent) => {
      if (event.event === 'step') {
        onStepRef.current?.(event.step);
      }
    };

    const handleRunStatus = (event: WsEvent) => {
      if (event.event === 'run_status') {
        onRunStatusRef.current?.(event.status, {
          total_cost_usd: event.total_cost_usd,
          total_tokens: event.total_tokens,
          error_message: event.error_message,
        });
      }
    };

    const handleToolCall = (event: WsEvent) => {
      if (event.event === 'tool_call') {
        onToolCallRef.current?.(event.tool_call);
      }
    };

    // Subscribe immediately if already connected
    if (socket.connected) {
      socket.emit('subscribe_run', runId);
    }

    socket.on('connect', handleConnect);
    socket.on('step', handleStep);
    socket.on('run_status', handleRunStatus);
    socket.on('tool_call', handleToolCall);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('step', handleStep);
      socket.off('run_status', handleRunStatus);
      socket.off('tool_call', handleToolCall);
      socket.emit('unsubscribe_run', runId);
    };
  }, [runId, enabled]);

  const disconnect = useCallback(() => {
    socketRef.current?.emit('unsubscribe_run', runId);
  }, [runId]);

  return { disconnect };
}
