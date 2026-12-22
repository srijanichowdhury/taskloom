'use client';

import { RunStep } from '@taskloom/shared';
import { useState } from 'react';
import { formatDuration, formatCost } from '@/lib/api';
import MarkdownRenderer, { CodeBlockWithCopy, stripAnsiCodes } from './MarkdownRenderer';
import {
  Brain,
  Zap,
  Eye,
  RotateCw,
  ListChecks,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  Terminal,
  Code,
  Copy,
  Check,
} from 'lucide-react';

interface StepCardProps {
  step: RunStep;
  index: number;
}

const STEP_ICONS: Record<string, React.ReactNode> = {
  thought: <Brain size={15} style={{ color: '#c4b5fd' }} />,
  action: <Zap size={15} style={{ color: '#67e8f9' }} />,
  observation: <Eye size={15} style={{ color: '#6ee7b7' }} />,
  reflection: <RotateCw size={15} style={{ color: '#fcd34d' }} />,
  plan: <ListChecks size={15} style={{ color: '#a5b4fc' }} />,
  error: <AlertCircle size={15} style={{ color: '#fda4af' }} />,
  final: <CheckCircle2 size={15} style={{ color: '#34d399' }} />,
};

const STEP_LABELS: Record<string, string> = {
  thought: 'Thought',
  action: 'Action',
  observation: 'Observation',
  reflection: 'Reflection',
  plan: 'Plan',
  error: 'Error',
  final: 'Final Answer',
};

export default function StepCard({ step, index }: StepCardProps) {
  const [expanded, setExpanded] = useState(
    step.step_type === 'final' || step.step_type === 'error' || step.step_type === 'thought' || step.step_type === 'action'
  );
  const [copiedFinal, setCopiedFinal] = useState(false);

  const isRunning = step.status === 'running';
  const hasCost = step.cost_usd > 0;
  const isActionStep = step.step_type === 'action';
  const hasToolData = isActionStep && step.tool_name && (step.tool_input || step.tool_output);

  // Extract raw output string
  const getToolOutputString = (): string => {
    if (!step.tool_output) return '';
    if (typeof step.tool_output === 'object') {
      const obj = step.tool_output as { result?: string; error?: string };
      if (obj.result && obj.error) return stripAnsiCodes(`${obj.result}\n\n[Error]: ${obj.error}`);
      if (obj.result) return stripAnsiCodes(String(obj.result));
      if (obj.error) return stripAnsiCodes(String(obj.error));
      return stripAnsiCodes(JSON.stringify(step.tool_output, null, 2));
    }
    return stripAnsiCodes(String(step.tool_output));
  };

  const outputText = getToolOutputString();

  const handleCopyFinal = () => {
    navigator.clipboard.writeText(stripAnsiCodes(step.content));
    setCopiedFinal(true);
    setTimeout(() => setCopiedFinal(false), 2000);
  };

  return (
    <div
      className="step-enter glass-card"
      style={{
        marginBottom: '14px',
        border: step.step_type === 'final'
          ? '1px solid rgba(16, 185, 129, 0.45)'
          : step.step_type === 'error'
          ? '1px solid rgba(244, 63, 94, 0.45)'
          : '1px solid rgba(255, 255, 255, 0.1)',
      }}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          padding: '16px 20px',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        {/* Step number */}
        <span
          style={{
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
            fontWeight: 700,
            color: '#cbd5e1',
            flexShrink: 0,
          }}
        >
          {index + 1}
        </span>

        {/* Badge & Icon */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className={`step-badge step-badge-${step.step_type}`}>
            {STEP_ICONS[step.step_type]}
            <span>{STEP_LABELS[step.step_type]}</span>
          </span>
        </div>

        {/* Tool name for actions */}
        {step.step_type === 'action' && step.tool_name && (
          <span
            style={{
              fontSize: '13px',
              color: '#67e8f9',
              background: 'rgba(6, 182, 212, 0.15)',
              border: '1px solid rgba(6, 182, 212, 0.3)',
              padding: '3px 10px',
              borderRadius: '6px',
              fontFamily: 'JetBrains Mono, monospace',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Terminal size={13} />
            <span>{step.tool_name}()</span>
          </span>
        )}

        {/* Running indicator */}
        {isRunning && (
          <div
            className="spinner"
            style={{ width: '14px', height: '14px', marginLeft: '4px' }}
          />
        )}

        {/* Metadata pills */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
          {step.duration_ms != null && (
            <span style={{ fontSize: '12px', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Clock size={12} />
              <span>{formatDuration(step.duration_ms)}</span>
            </span>
          )}
          {hasCost && (
            <span
              style={{
                fontSize: '12px',
                color: '#fcd34d',
                background: 'rgba(245, 158, 11, 0.15)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                padding: '2px 8px',
                borderRadius: '6px',
                fontFamily: 'JetBrains Mono, monospace',
                fontWeight: 600,
              }}
            >
              {formatCost(step.cost_usd)}
            </span>
          )}
          <ChevronDown
            size={18}
            style={{
              color: '#94a3b8',
              transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease',
              flexShrink: 0,
            }}
          />
        </div>
      </button>

      {/* Body */}
      {expanded && (
        <div style={{ padding: '0 20px 20px', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
          {/* Main content */}
          <div style={{ marginTop: '16px' }}>
            {step.step_type === 'final' && step.content && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
                <button
                  type="button"
                  onClick={handleCopyFinal}
                  className="btn-secondary"
                  style={{ padding: '5px 12px', fontSize: '12px', borderRadius: '8px' }}
                >
                  {copiedFinal ? <Check size={13} style={{ color: '#34d399' }} /> : <Copy size={13} />}
                  <span>{copiedFinal ? 'Copied!' : 'Copy Answer'}</span>
                </button>
              </div>
            )}
            {isRunning && !step.content ? (
              <span className="typing-cursor" style={{ color: '#c4b5fd' }}>
                Agent processing step
              </span>
            ) : step.step_type === 'observation' ? (
              <CodeBlockWithCopy language="observation" code={step.content} />
            ) : (
              <MarkdownRenderer content={stripAnsiCodes(step.content)} />
            )}
          </div>

          {/* Tool Input: If execute_code, render full formatted code block! */}
          {hasToolData && step.tool_input && (
            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                <Code size={14} style={{ color: '#06b6d4' }} />
                <span>Tool Input</span>
              </div>
              {step.tool_name === 'execute_code' && step.tool_input.code ? (
                <CodeBlockWithCopy
                  language={(step.tool_input.language as string) || 'javascript'}
                  code={String(step.tool_input.code)}
                />
              ) : (
                <div className="code-block">
                  {JSON.stringify(step.tool_input, null, 2)}
                </div>
              )}
            </div>
          )}

          {/* Tool Output */}
          {hasToolData && outputText && (
            <div style={{ marginTop: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                <Terminal size={14} style={{ color: '#34d399' }} />
                <span>Tool Output</span>
              </div>
              <CodeBlockWithCopy language="terminal" code={outputText} />
            </div>
          )}

          {/* Token usage */}
          {(step.prompt_tokens > 0 || step.completion_tokens > 0) && (
            <div
              style={{
                marginTop: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '18px',
                fontSize: '12px',
                color: '#cbd5e1',
                fontFamily: 'JetBrains Mono, monospace',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ArrowUpRight size={14} style={{ color: '#8b5cf6' }} />
                {step.prompt_tokens} prompt tok
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ArrowDownRight size={14} style={{ color: '#06b6d4' }} />
                {step.completion_tokens} completion tok
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fcd34d' }}>
                <DollarSign size={13} />
                {formatCost(step.cost_usd)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
