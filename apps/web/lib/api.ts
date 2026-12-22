import { AgentRun, RunStatus, CreateRunRequest, CreateRunResponse, GetRunsResponse } from '@taskloom/shared';

// ============================================================
// API Client — Typed fetch helpers for the agent backend
// ============================================================

export const AGENT_BASE_URL = (process.env.NEXT_PUBLIC_AGENT_URL ?? 'http://localhost:3001').replace(/\/+$/, '');

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${AGENT_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(error.error ?? `HTTP ${res.status}`);
  }

  return res.json();
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  database: string;
  providers: string[];
  version: string;
}

export async function checkBackendHealth(): Promise<HealthStatus> {
  return apiFetch<HealthStatus>('/health');
}

// ── Create a new agent run ────────────────────────────────────
export async function createRun(request: CreateRunRequest): Promise<CreateRunResponse> {
  return apiFetch<CreateRunResponse>('/api/runs', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

// ── Get a single run by ID (with steps) ──────────────────────
export async function getRun(runId: string): Promise<AgentRun> {
  return apiFetch<AgentRun>(`/api/runs/${runId}`);
}

// ── List all runs ─────────────────────────────────────────────
export async function listRuns(params?: {
  limit?: number;
  offset?: number;
  userId?: string;
  status?: RunStatus;
  search?: string;
}): Promise<GetRunsResponse> {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.offset != null) qs.set('offset', String(params.offset));
  if (params?.userId) qs.set('user_id', params.userId);
  if (params?.status) qs.set('status', params.status);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  return apiFetch<GetRunsResponse>(`/api/runs?${qs.toString()}`);
}

// ── Cancel a run ──────────────────────────────────────────────
export async function cancelRun(runId: string): Promise<void> {
  await apiFetch(`/api/runs/${runId}/cancel`, { method: 'POST' });
}

// ── Delete a run ──────────────────────────────────────────────
export async function deleteRun(runId: string): Promise<void> {
  await apiFetch(`/api/runs/${runId}`, { method: 'DELETE' });
}

// ── Format cost for display ───────────────────────────────────
export function formatCost(usd: number): string {
  if (!usd || usd === 0) return '$0.00';
  if (usd < 0.001) return `$${(usd * 1000).toFixed(4)}m`;
  return `$${usd.toFixed(4)}`;
}

// ── Format token count ────────────────────────────────────────
export function formatTokens(tokens: number): string {
  if (!tokens) return '0';
  if (tokens < 1000) return String(tokens);
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  return `${(tokens / 1000).toFixed(1)}k`;
}

// ── Format relative time ──────────────────────────────────────
export function formatRelativeTime(dateStr: string): string {
  const parsed = new Date(dateStr).getTime();
  if (Number.isNaN(parsed)) return 'just now';
  const diff = Math.max(0, Date.now() - parsed);
  const secs = Math.floor(diff / 1000);
  if (secs < 10) return 'just now';
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatDuration(ms?: number): string {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
