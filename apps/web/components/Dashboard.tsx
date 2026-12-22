'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AgentRun, RunStatus, RunStats } from '@taskloom/shared';
import { listRuns, deleteRun, formatCost, formatRelativeTime, formatTokens } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import {
  Rocket,
  CheckCircle2,
  DollarSign,
  Cpu,
  Clock,
  Zap,
  XCircle,
  Ban,
  ChevronLeft,
  ChevronRight,
  Bot,
  Plus,
  Lock,
  AlertTriangle,
  RefreshCw,
  Search,
  Trash2,
  Sparkles,
} from 'lucide-react';

const STATUS_ICONS: Record<RunStatus, React.ReactNode> = {
  queued:    <Clock size={14} style={{ color: '#94a3b8' }} />,
  running:   <Zap size={14} style={{ color: '#c4b5fd' }} />,
  completed: <CheckCircle2 size={14} style={{ color: '#34d399' }} />,
  failed:    <XCircle size={14} style={{ color: '#fda4af' }} />,
  cancelled: <Ban size={14} style={{ color: '#94a3b8' }} />,
};

const STATUS_DOT_CLASS: Record<RunStatus, string> = {
  queued:    'status-dot-queued',
  running:   'status-dot-running',
  completed: 'status-dot-completed',
  failed:    'status-dot-failed',
  cancelled: 'status-dot-cancelled',
};

const STATUS_FILTERS: Array<{ value: RunStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'completed', label: 'Completed' },
  { value: 'running', label: 'Running' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export default function Dashboard() {
  const { user, loading: authLoading, signInWithGoogle, guestSignIn, guestRunCount, maxGuestRuns } = useAuth();
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<RunStats>({
    total_runs: 0,
    completed_runs: 0,
    failed_runs: 0,
    running_runs: 0,
    cancelled_runs: 0,
    total_cost_usd: 0,
    total_tokens: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [statusFilter, setStatusFilter] = useState<RunStatus | 'all'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const LIMIT = 20;

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setOffset(0);
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchRuns = useCallback(async (isSilent = false) => {
    if (!user) return;
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const data = await listRuns({
        limit: LIMIT,
        offset,
        userId: user.id,
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: debouncedSearch || undefined,
      });
      setRuns(data.runs);
      setTotal(data.total);
      if (data.stats) {
        setStats(data.stats);
      } else {
        setStats({
          total_runs: data.total,
          completed_runs: data.runs.filter(r => r.status === 'completed').length,
          failed_runs: data.runs.filter(r => r.status === 'failed').length,
          running_runs: data.runs.filter(r => r.status === 'running' || r.status === 'queued').length,
          cancelled_runs: data.runs.filter(r => r.status === 'cancelled').length,
          total_cost_usd: data.runs.reduce((sum, r) => sum + (r.total_cost_usd ?? 0), 0),
          total_tokens: data.runs.reduce((sum, r) => sum + (r.total_tokens ?? 0), 0),
        });
      }
    } catch (err) {
      console.error('[Dashboard] listRuns error:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch runs');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, offset, statusFilter, debouncedSearch]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    fetchRuns(false);
  }, [authLoading, user, fetchRuns]);

  // Auto-poll every 4s while any run is active
  const hasActiveRuns = runs.some(r => r.status === 'running' || r.status === 'queued') || stats.running_runs > 0;
  useEffect(() => {
    if (!user || !hasActiveRuns) return;
    const interval = setInterval(() => {
      fetchRuns(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [user, hasActiveRuns, fetchRuns]);

  const handleDelete = async (e: React.MouseEvent, runId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDeletingId(runId);
    try {
      await deleteRun(runId);
      setRuns(prev => prev.filter(r => r.id !== runId));
      await fetchRuns(true);
    } catch (err) {
      console.error('[Dashboard] deleteRun error:', err);
    } finally {
      setDeletingId(null);
    }
  };

  if (authLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '50vh' }}>
        <div className="spinner" style={{ width: '32px', height: '32px' }} />
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ maxWidth: '540px', margin: '60px auto 0', padding: '0 24px', textAlign: 'center' }}>
        <div className="glass-card" style={{ padding: '48px 32px' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '20px',
              background: 'rgba(139, 92, 246, 0.15)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 24px',
              color: '#a78bfa',
            }}
          >
            <Lock size={32} />
          </div>
          <h2 style={{ fontSize: '24px', fontWeight: 800, color: '#f8fafc', marginBottom: '12px', letterSpacing: '-0.02em' }}>
            Account Sign-In Required
          </h2>
          <p style={{ color: '#cbd5e1', fontSize: '15px', lineHeight: '1.6', marginBottom: '32px' }}>
            The Dashboard is user-specific. Sign in with Google or continue as guest to view your personal execution history and token analytics.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <button
              onClick={signInWithGoogle}
              className="btn-primary"
              style={{ padding: '12px 24px', fontSize: '15px', justifyContent: 'center' }}
            >
              <span>Continue with Google</span>
            </button>
            <button
              onClick={guestSignIn}
              className="btn-secondary"
              style={{ padding: '12px 24px', fontSize: '14px', justifyContent: 'center' }}
            >
              <Sparkles size={15} style={{ color: '#f59e0b' }} />
              <span>Try as Guest (3 Free Runs)</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const completionRate = stats.total_runs > 0
    ? Math.round((stats.completed_runs / stats.total_runs) * 100)
    : 0;

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '0 24px 60px' }}>
      {/* Header */}
      <div style={{ marginBottom: '28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '30px', fontWeight: 800, margin: 0, color: '#f8fafc', letterSpacing: '-0.02em' }}>
              Run Dashboard
            </h1>
            {user.is_guest && (
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#fcd34d',
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  padding: '3px 10px',
                  borderRadius: '14px',
                }}
              >
                Guest · {Math.max(0, maxGuestRuns - guestRunCount)} runs left
              </span>
            )}
          </div>
          <p style={{ color: '#cbd5e1', fontSize: '14.5px', margin: 0 }}>
            All agent execution history, token analytics, and live traces.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => fetchRuns(true)}
            disabled={refreshing || loading}
            className="btn-secondary"
            style={{ padding: '10px 14px', fontSize: '13px', borderRadius: '10px' }}
            title="Refresh runs"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          <Link
            href="/"
            className="btn-primary"
            style={{ textDecoration: 'none', padding: '10px 20px', fontSize: '14px', borderRadius: '10px' }}
          >
            <Plus size={16} />
            <span>New Agent Run</span>
          </Link>
        </div>
      </div>

      {/* Stats row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '28px',
        }}
      >
        {[
          {
            label: 'Total Runs',
            value: stats.total_runs,
            sub: stats.running_runs > 0 ? `${stats.running_runs} active now` : `${stats.failed_runs} failed`,
            icon: <Rocket size={20} style={{ color: '#c4b5fd' }} />,
          },
          {
            label: 'Completed',
            value: stats.completed_runs,
            sub: `${completionRate}% success rate`,
            icon: <CheckCircle2 size={20} style={{ color: '#34d399' }} />,
          },
          {
            label: 'Total Cost',
            value: formatCost(stats.total_cost_usd),
            sub: 'Aggregated USD spend',
            icon: <DollarSign size={20} style={{ color: '#fcd34d' }} />,
          },
          {
            label: 'Total Tokens',
            value: formatTokens(stats.total_tokens),
            sub: 'Prompt + completion',
            icon: <Cpu size={20} style={{ color: '#67e8f9' }} />,
          },
        ].map(stat => (
          <div
            key={stat.label}
            className="glass-card"
            style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '8px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12.5px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {stat.label}
              </span>
              {stat.icon}
            </div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.02em' }}>
              {stat.value}
            </div>
            <div style={{ fontSize: '12px', color: '#94a3b8' }}>
              {stat.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Filter & Search Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          marginBottom: '18px',
          flexWrap: 'wrap',
        }}
      >
        {/* Status Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {STATUS_FILTERS.map(f => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => {
                  setOffset(0);
                  setStatusFilter(f.value);
                }}
                style={{
                  padding: '6px 14px',
                  borderRadius: '20px',
                  fontSize: '13px',
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                  border: active ? '1px solid rgba(139, 92, 246, 0.5)' : '1px solid rgba(255, 255, 255, 0.1)',
                  background: active ? 'rgba(139, 92, 246, 0.22)' : 'rgba(15, 23, 42, 0.7)',
                  color: active ? '#f8fafc' : '#94a3b8',
                  transition: 'all 0.15s ease',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 260px', maxWidth: '340px' }}>
          <Search size={15} style={{ position: 'absolute', left: '13px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Search runs by goal..."
            style={{
              width: '100%',
              background: 'rgba(15, 23, 42, 0.75)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '10px',
              padding: '8px 14px 8px 36px',
              fontSize: '13.5px',
              color: '#f8fafc',
              outline: 'none',
            }}
          />
        </div>
      </div>

      {/* Runs table */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        <div className="table-scroll-wrapper">
          <div style={{ minWidth: '720px' }}>
            {/* Table header */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 140px 115px 95px 85px 90px 44px',
                gap: '12px',
                padding: '14px 20px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                fontSize: '11.5px',
                fontWeight: 700,
                color: '#94a3b8',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                background: 'rgba(15, 23, 42, 0.9)',
              }}
            >
              <span>Goal</span>
              <span>Model</span>
              <span>Status</span>
              <span>Cost</span>
              <span>Tokens</span>
              <span>When</span>
              <span />
            </div>

            {/* Rows */}
            {error ? (
              <div style={{ padding: '50px 20px', textAlign: 'center' }}>
                <AlertTriangle size={32} style={{ color: '#f87171', margin: '0 auto 12px' }} />
                <p style={{ color: '#f8fafc', fontSize: '16px', fontWeight: 600, marginBottom: '6px' }}>
                  Unable to load runs
                </p>
                <p style={{ color: '#94a3b8', fontSize: '13.5px', marginBottom: '20px' }}>{error}</p>
                <button
                  onClick={() => fetchRuns(false)}
                  className="btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '13px', margin: '0 auto' }}
                >
                  <RefreshCw size={14} />
                  <span>Try Again</span>
                </button>
              </div>
            ) : loading ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: '#cbd5e1' }}>
                <div className="spinner" style={{ margin: '0 auto 16px', width: '26px', height: '26px' }} />
                <span>Loading runs...</span>
              </div>
            ) : runs.length === 0 ? (
              <div style={{ padding: '60px 20px', textAlign: 'center' }}>
                <Bot size={48} style={{ color: '#8b5cf6', margin: '0 auto 16px', opacity: 0.8 }} />
                <p style={{ color: '#f8fafc', fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
                  {debouncedSearch || statusFilter !== 'all' ? 'No matching runs found' : 'No runs executed yet'}
                </p>
                <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '24px' }}>
                  {debouncedSearch || statusFilter !== 'all'
                    ? 'Try clearing your search or selecting another status filter.'
                    : 'Start your first agent run to view live step traces and analytics here.'}
                </p>
                {debouncedSearch || statusFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setDebouncedSearch('');
                      setStatusFilter('all');
                    }}
                    className="btn-secondary"
                    style={{ margin: '0 auto' }}
                  >
                    Clear Filters
                  </button>
                ) : (
                  <Link href="/" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', padding: '12px 24px', fontSize: '14px' }}>
                    <Plus size={16} />
                    <span>Start your first run</span>
                  </Link>
                )}
              </div>
            ) : (
              runs.map((run, i) => (
                <Link
                  key={run.id}
                  href={`/runs/${run.id}`}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 140px 115px 95px 85px 90px 44px',
                    gap: '12px',
                    padding: '16px 20px',
                    borderBottom: i < runs.length - 1 ? '1px solid rgba(255, 255, 255, 0.05)' : 'none',
                    textDecoration: 'none',
                    transition: 'background 0.15s ease',
                    alignItems: 'center',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255, 255, 255, 0.04)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  {/* Goal */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                    <div style={{ flexShrink: 0 }}>{STATUS_ICONS[run.status]}</div>
                    <span
                      style={{
                        fontSize: '14px',
                        fontWeight: 500,
                        color: '#f8fafc',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {run.goal}
                    </span>
                  </div>

                  {/* Model */}
                  <span
                    style={{
                      fontSize: '11.5px',
                      fontFamily: 'JetBrains Mono, monospace',
                      color: '#c4b5fd',
                      background: 'rgba(139, 92, 246, 0.12)',
                      border: '1px solid rgba(139, 92, 246, 0.25)',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                    }}
                  >
                    {run.model}
                  </span>

                  {/* Status */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div className={`status-dot ${STATUS_DOT_CLASS[run.status]}`} />
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: '#cbd5e1',
                        textTransform: 'capitalize',
                      }}
                    >
                      {run.status}
                    </span>
                  </div>

                  {/* Cost */}
                  <span style={{ fontSize: '13px', fontFamily: 'JetBrains Mono, monospace', color: '#fcd34d', fontWeight: 600 }}>
                    {formatCost(run.total_cost_usd)}
                  </span>

                  {/* Tokens */}
                  <span style={{ fontSize: '13px', color: '#94a3b8', fontFamily: 'JetBrains Mono, monospace' }}>
                    {formatTokens(run.total_tokens)}
                  </span>

                  {/* When */}
                  <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                    {formatRelativeTime(run.created_at)}
                  </span>

                  {/* Delete button */}
                  <button
                    type="button"
                    onClick={e => handleDelete(e, run.id)}
                    disabled={deletingId === run.id}
                    title="Delete run"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#64748b',
                      cursor: 'pointer',
                      padding: '6px',
                      borderRadius: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.15s ease',
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.color = '#fda4af';
                      e.currentTarget.style.background = 'rgba(244, 63, 94, 0.12)';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.color = '#64748b';
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Pagination */}
      {total > LIMIT && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', marginTop: '32px' }}>
          <button
            className="btn-secondary"
            onClick={() => setOffset(Math.max(0, offset - LIMIT))}
            disabled={offset === 0}
          >
            <ChevronLeft size={16} />
            <span>Prev</span>
          </button>
          <span style={{ fontSize: '14px', color: '#cbd5e1', fontWeight: 500 }}>
            {offset + 1}–{Math.min(offset + LIMIT, total)} of {total}
          </span>
          <button
            className="btn-secondary"
            onClick={() => setOffset(offset + LIMIT)}
            disabled={offset + LIMIT >= total}
          >
            <span>Next</span>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
