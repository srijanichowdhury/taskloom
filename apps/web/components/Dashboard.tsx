'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AgentRun, RunStatus } from '@taskloom/shared';
import { listRuns, formatCost, formatRelativeTime, formatTokens } from '@/lib/api';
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
} from 'lucide-react';

const STATUS_ICONS: Record<RunStatus, React.ReactNode> = {
  queued: <Clock size={14} style={{ color: '#94a3b8' }} />,
  running: <Zap size={14} style={{ color: '#c4b5fd' }} />,
  completed: <CheckCircle2 size={14} style={{ color: '#34d399' }} />,
  failed: <XCircle size={14} style={{ color: '#fda4af' }} />,
  cancelled: <Ban size={14} style={{ color: '#94a3b8' }} />,
};

const STATUS_DOT_CLASS: Record<RunStatus, string> = {
  queued: 'status-dot-queued',
  running: 'status-dot-running',
  completed: 'status-dot-completed',
  failed: 'status-dot-failed',
  cancelled: 'status-dot-cancelled',
};

export default function Dashboard() {
  const { user, loading: authLoading, signInWithGoogle, guestSignIn } = useAuth();
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const LIMIT = 20;

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    listRuns({ limit: LIMIT, offset, userId: user.id })
      .then(data => {
        setRuns(data.runs);
        setTotal(data.total);
      })
      .catch(err => {
        console.error('[Dashboard] listRuns error:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch runs');
      })
      .finally(() => setLoading(false));
  }, [offset, user, authLoading]);

  // Aggregate stats
  const stats = {
    totalRuns: total,
    completedRuns: runs.filter(r => r.status === 'completed').length,
    totalCost: runs.reduce((sum, r) => sum + (r.total_cost_usd ?? 0), 0),
    totalTokens: runs.reduce((sum, r) => sum + (r.total_tokens ?? 0), 0),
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
              <span>Try as Guest</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1060px', margin: '0 auto', padding: '0 24px 60px' }}>
      {/* Header */}
      <div style={{ marginBottom: '36px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '32px', fontWeight: 800, marginBottom: '6px', color: '#f8fafc', letterSpacing: '-0.02em' }}>
            Run Dashboard
          </h1>
          <p style={{ color: '#cbd5e1', fontSize: '15px' }}>
            All agent execution history, token analytics, and live traces.
          </p>
        </div>
        <Link
          href="/"
          className="btn-primary"
          style={{ textDecoration: 'none', padding: '10px 20px', fontSize: '14px', borderRadius: '10px' }}
        >
          <Plus size={16} />
          <span>New Agent Run</span>
        </Link>
      </div>

      {/* Stats row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          marginBottom: '36px',
        }}
      >
        {[
          { label: 'Total Runs', value: total, icon: <Rocket size={22} style={{ color: '#c4b5fd' }} /> },
          { label: 'Completed', value: stats.completedRuns, icon: <CheckCircle2 size={22} style={{ color: '#34d399' }} /> },
          { label: 'Total Cost', value: formatCost(stats.totalCost), icon: <DollarSign size={22} style={{ color: '#fcd34d' }} /> },
          { label: 'Total Tokens', value: formatTokens(stats.totalTokens), icon: <Cpu size={22} style={{ color: '#67e8f9' }} /> },
        ].map(stat => (
          <div
            key={stat.label}
            className="glass-card"
            style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '13px', color: '#94a3b8', fontWeight: 600 }}>
                {stat.label}
              </span>
              {stat.icon}
            </div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.02em' }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Runs table */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        {/* Table header */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 120px 110px 100px 100px',
            gap: '16px',
            padding: '14px 24px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            fontSize: '12px',
            fontWeight: 700,
            color: '#94a3b8',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            background: 'rgba(15, 23, 42, 0.9)',
          }}
        >
          <span>Goal</span>
          <span>Status</span>
          <span>Cost</span>
          <span>Tokens</span>
          <span>When</span>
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
              onClick={() => {
                if (!user) return;
                setLoading(true);
                setError(null);
                listRuns({ limit: LIMIT, offset, userId: user.id })
                  .then(data => { setRuns(data.runs); setTotal(data.total); })
                  .catch(err => setError(err instanceof Error ? err.message : 'Failed to fetch runs'))
                  .finally(() => setLoading(false));
              }}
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
            <p style={{ color: '#f8fafc', fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>No runs executed yet</p>
            <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '24px' }}>Start your first agent run to view step traces and logs here.</p>
            <Link href="/" className="btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', padding: '12px 24px', fontSize: '14px' }}>
              <Plus size={16} />
              <span>Start your first run</span>
            </Link>
          </div>
        ) : (
          runs.map((run, i) => (
            <Link
              key={run.id}
              href={`/runs/${run.id}`}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 120px 110px 100px 100px',
                gap: '16px',
                padding: '18px 24px',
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
            </Link>
          ))
        )}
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
