'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { RunStep, RunStatus, AgentRun } from '@taskloom/shared';
import { useRunSocket } from '@/lib/socket';
import { getRun, cancelRun, formatRelativeTime, formatCost, formatTokens } from '@/lib/api';
import StepCard from './StepCard';
import CostBadge from './CostBadge';
import Link from 'next/link';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Ban,
  Radio,
  AlertTriangle,
  ArrowLeft,
  LayoutDashboard,
  Zap,
} from 'lucide-react';

interface RunTraceProps {
  runId: string;
  initialRun?: AgentRun;
}

const STATUS_CONFIG: Record<RunStatus, { label: string; color: string; dotClass: string; icon: React.ReactNode }> = {
  queued:    { label: 'Queued',    color: '#c4b5fd', dotClass: 'status-dot-queued',    icon: <Clock size={15} style={{ color: '#c4b5fd' }} /> },
  running:   { label: 'Running',   color: '#8b5cf6', dotClass: 'status-dot-running',   icon: <Zap size={15} style={{ color: '#8b5cf6' }} /> },
  completed: { label: 'Completed', color: '#10b981', dotClass: 'status-dot-completed', icon: <CheckCircle2 size={15} style={{ color: '#10b981' }} /> },
  failed:    { label: 'Failed',    color: '#f43f5e', dotClass: 'status-dot-failed',    icon: <XCircle size={15} style={{ color: '#f43f5e' }} /> },
  cancelled: { label: 'Cancelled', color: '#94a3b8', dotClass: 'status-dot-cancelled', icon: <Ban size={15} style={{ color: '#94a3b8' }} /> },
};

export default function RunTrace({ runId, initialRun }: RunTraceProps) {
  const [run, setRun] = useState<AgentRun | null>(initialRun ?? null);
  const [steps, setSteps] = useState<RunStep[]>(initialRun?.steps ?? []);
  const [status, setStatus] = useState<RunStatus>(initialRun?.status ?? 'queued');
  const [totalCost, setTotalCost] = useState(initialRun?.total_cost_usd ?? 0);
  const [totalTokens, setTotalTokens] = useState(initialRun?.total_tokens ?? 0);
  const [cancelling, setCancelling] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to new steps
  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, []);

  // Load initial data
  useEffect(() => {
    if (!initialRun) {
      getRun(runId).then(data => {
        setRun(data);
        setSteps(data.steps ?? []);
        setStatus(data.status);
        setTotalCost(data.total_cost_usd);
        setTotalTokens(data.total_tokens);
      }).catch(console.error);
    }
  }, [runId, initialRun]);

  // Socket.IO: receive live steps
  const handleStep = useCallback((step: RunStep) => {
    setSteps(prev => {
      const exists = prev.findIndex(s => s.id === step.id);
      if (exists >= 0) {
        const updated = [...prev];
        updated[exists] = step;
        return updated;
      }
      return [...prev, step];
    });
    setTimeout(scrollToBottom, 100);
  }, [scrollToBottom]);

  const handleRunStatus = useCallback((
    newStatus: RunStatus,
    meta?: { total_cost_usd?: number; total_tokens?: number; error_message?: string }
  ) => {
    setStatus(newStatus);
    if (meta?.total_cost_usd != null) setTotalCost(meta.total_cost_usd);
    if (meta?.total_tokens != null) setTotalTokens(meta.total_tokens);
    setTimeout(scrollToBottom, 100);
  }, [scrollToBottom]);

  useRunSocket({
    runId,
    onStep: handleStep,
    onRunStatus: handleRunStatus,
    enabled: status === 'running' || status === 'queued',
  });

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await cancelRun(runId);
      setStatus('cancelled');
    } catch (err) {
      console.error('Failed to cancel:', err);
    } finally {
      setCancelling(false);
    }
  };

  const statusCfg = STATUS_CONFIG[status];
  const isLive = status === 'running' || status === 'queued';

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '0 24px 60px' }}>
      {/* Back button */}
      <div style={{ marginBottom: '20px' }}>
        <Link
          href="/runs"
          className="btn-secondary"
          style={{ textDecoration: 'none', padding: '6px 14px', fontSize: '13px', borderRadius: '8px' }}
        >
          <ArrowLeft size={14} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      {/* Run Header */}
      <div
        className="glass-card"
        style={{ padding: '28px', marginBottom: '28px' }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', marginBottom: '20px' }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <div className={`status-dot ${statusCfg.dotClass}`} />
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 700, color: statusCfg.color }}>
                {statusCfg.icon}
                <span>{statusCfg.label}</span>
              </div>
              {isLive && (
                <span style={{ fontSize: '12px', color: '#67e8f9', background: 'rgba(6, 182, 212, 0.15)', border: '1px solid rgba(6, 182, 212, 0.3)', padding: '2px 8px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Radio size={12} className="animate-pulse" />
                  <span>Live socket</span>
                </span>
              )}
            </div>
            <h1 style={{ fontSize: '22px', fontWeight: 800, lineHeight: 1.4, color: '#f8fafc', margin: 0, letterSpacing: '-0.01em' }}>
              {run?.goal ?? 'Loading agent goal...'}
            </h1>
          </div>

          {/* Cancel button */}
          {isLive && (
            <button
              id="cancel-run-btn"
              className="btn-secondary"
              onClick={handleCancel}
              disabled={cancelling}
              style={{ flexShrink: 0 }}
            >
              {cancelling ? 'Cancelling...' : 'Cancel Run'}
            </button>
          )}
        </div>

        {/* Meta row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <CostBadge costUsd={totalCost} tokens={totalTokens} size="sm" />

          <span style={{ fontSize: '13px', color: '#cbd5e1', fontWeight: 500 }}>
            {steps.length} step{steps.length !== 1 ? 's' : ''}
          </span>

          {run?.llm_provider && (
            <span
              style={{
                fontSize: '12px',
                color: '#c4b5fd',
                background: 'rgba(139, 92, 246, 0.15)',
                border: '1px solid rgba(139, 92, 246, 0.3)',
                padding: '3px 10px',
                borderRadius: '6px',
                fontFamily: 'JetBrains Mono, monospace',
                fontWeight: 600,
              }}
            >
              {run.llm_provider} / {run.model}
            </span>
          )}

          {run?.created_at && (
            <span style={{ fontSize: '12px', color: '#94a3b8' }}>
              {formatRelativeTime(run.created_at)}
            </span>
          )}
        </div>

        {/* Progress bar for running */}
        {isLive && (
          <div style={{ marginTop: '20px' }}>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{ width: `${Math.min((steps.length / 15) * 100, 95)}%` }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                Executing step {steps.length} / max 15 iterations
              </span>
              <span style={{ fontSize: '12px', color: '#c4b5fd' }}>
                Streaming live thoughts...
              </span>
            </div>
          </div>
        )}

        {/* Error message */}
        {status === 'failed' && run?.error_message && (
          <div
            style={{
              marginTop: '20px',
              background: 'rgba(244, 63, 94, 0.12)',
              border: '1px solid rgba(244, 63, 94, 0.35)',
              borderRadius: '12px',
              padding: '14px 18px',
              fontSize: '14px',
              color: '#fda4af',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <span>{run.error_message}</span>
          </div>
        )}
      </div>

      {/* Steps list */}
      <div>
        {steps.length === 0 && isLive && (
          <div
            style={{
              textAlign: 'center',
              padding: '60px 20px',
              color: '#cbd5e1',
            }}
          >
            <div className="spinner" style={{ margin: '0 auto 16px', width: '32px', height: '32px' }} />
            <p style={{ fontSize: '16px', fontWeight: 600, color: '#f8fafc' }}>Agent environment starting...</p>
            <p style={{ fontSize: '14px', color: '#94a3b8', marginTop: '6px' }}>Planning steps and spawning sandbox tools</p>
          </div>
        )}

        {steps
          .slice()
          .sort((a, b) => a.step_index - b.step_index)
          .map((step, i) => (
            <StepCard key={step.id} step={step} index={i} />
          ))
        }

        <div ref={bottomRef} />
      </div>

      {/* Completion summary */}
      {status === 'completed' && (
        <div
          style={{
            marginTop: '24px',
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            borderRadius: '16px',
            padding: '24px 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <CheckCircle2 size={20} style={{ color: '#34d399' }} />
              <p style={{ fontSize: '16px', fontWeight: 700, color: '#34d399', margin: 0 }}>
                Run completed successfully
              </p>
            </div>
            <p style={{ fontSize: '14px', color: '#cbd5e1', margin: 0 }}>
              Finished in {steps.length} steps · Total cost: {formatCost(totalCost)} ({formatTokens(totalTokens)} tokens)
            </p>
          </div>
          <Link
            href="/runs"
            className="btn-primary"
            style={{ textDecoration: 'none', padding: '10px 20px', fontSize: '14px', borderRadius: '10px' }}
          >
            <LayoutDashboard size={16} />
            <span>Dashboard</span>
          </Link>
        </div>
      )}
    </div>
  );
}
