'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createRun, checkBackendHealth, HealthStatus } from '@/lib/api';
import { LLMProvider } from '@taskloom/shared';
import CustomSelect, { SelectOption } from './CustomSelect';
import AuthModal from './AuthModal';
import { useAuth } from '@/context/AuthContext';
import {
  Zap,
  Sparkles,
  ArrowRight,
  Container,
  Globe,
  RefreshCw,
  Radio,
  DollarSign,
  History,
  AlertTriangle,
  KeyRound,
  UserPlus,
} from 'lucide-react';

const EXAMPLE_GOALS = [
  'Write a Python function to find all prime numbers up to N using the Sieve of Eratosthenes, test it, and explain the time complexity.',
  'Search for the latest developments in quantum computing and summarize the top 3 breakthroughs.',
  'Write and run a JavaScript program that implements a binary search tree with insert, search, and in-order traversal.',
  'Fetch the current Bitcoin price from a public API and calculate how much $1000 invested 1 year ago would be worth today.',
];

const PROVIDER_OPTIONS: SelectOption[] = [
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'anthropic', label: 'Anthropic Claude' },
  { value: 'openai', label: 'OpenAI' },
];

const MODEL_OPTIONS: Record<LLMProvider, SelectOption[]> = {
  gemini: [
    { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Recommended)', badge: 'Fastest' },
    { value: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview', badge: 'New' },
    { value: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview (Reasoning)' },
    { value: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' },
  ],
  anthropic: [
    { value: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6 (Recommended)', badge: 'Balanced' },
    { value: 'claude-opus-5-6', label: 'Claude Opus 5.6 (Flagship Agent)' },
    { value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (Fast & Light)' },
    { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
  ],
  openai: [
    { value: 'gpt-6.2-sol', label: 'GPT-6.2 Sol (Recommended)', badge: 'Balanced' },
    { value: 'gpt-6.3-astra', label: 'GPT-6.3 Astra (Flagship)' },
    { value: 'gpt-5-mini', label: 'GPT-5 Mini (Fast)' },
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini (Legacy Low Cost)' },
  ],
};

export default function GoalInput() {
  const router = useRouter();
  const [goal, setGoal] = useState('');
  const [provider, setProvider] = useState<LLMProvider>('gemini');
  const [model, setModel] = useState('gemini-3.5-flash-lite');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);

  const { user, guestRunCount, maxGuestRuns, isGuestQuotaExceeded, incrementGuestRunCount } = useAuth();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    checkBackendHealth()
      .then(data => {
        setHealth(data);
        setBackendOffline(false);
      })
      .catch(() => {
        setBackendOffline(true);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim()) {
      setError('Please describe what you want the agent to do.');
      return;
    }

    // Check Guest Quota
    if (user?.is_guest && isGuestQuotaExceeded) {
      setError(`Guest limit reached (${maxGuestRuns}/${maxGuestRuns} runs used). Please sign in with Google to continue!`);
      setQuotaModalOpen(true);
      return;
    }

    setError('');
    setLoading(true);
    try {
      const { run_id } = await createRun({
        goal: goal.trim(),
        llm_provider: provider,
        model,
        user_id: user?.id,
      });

      // Increment count if guest
      if (user?.is_guest) {
        incrementGuestRunCount();
      }

      router.push(`/runs/${run_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start run. Is the agent server running?');
      setLoading(false);
    }
  };

  const useExample = (example: string) => {
    setGoal(example);
    textareaRef.current?.focus();
  };

  const remainingGuestRuns = Math.max(0, maxGuestRuns - guestRunCount);

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '0 24px' }}>
      {/* Hero */}
      <div style={{ textAlign: 'center', marginBottom: '48px' }}>
        {/* Guest Quota Badge or Live Status */}
        {user?.is_guest ? (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: remainingGuestRuns === 0 ? 'rgba(244, 63, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)',
              border: remainingGuestRuns === 0 ? '1px solid rgba(244, 63, 94, 0.4)' : '1px solid rgba(245, 158, 11, 0.4)',
              borderRadius: '20px',
              padding: '8px 18px',
              marginBottom: '28px',
              fontSize: '13px',
              color: remainingGuestRuns === 0 ? '#fda4af' : '#fcd34d',
              fontWeight: 600,
              boxShadow: '0 0 20px rgba(245, 158, 11, 0.15)',
            }}
          >
            <KeyRound size={15} />
            <span>Guest Trial Mode: {guestRunCount} of {maxGuestRuns} runs used ({remainingGuestRuns} remaining)</span>
          </div>
        ) : (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(139, 92, 246, 0.12)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              borderRadius: '20px',
              padding: '8px 18px',
              marginBottom: '28px',
              fontSize: '13px',
              color: '#c4b5fd',
              fontWeight: 600,
              boxShadow: '0 0 20px rgba(139, 92, 246, 0.15)',
            }}
          >
            <span style={{ animation: 'pulse-dot 1.5s infinite', display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#8b5cf6' }} />
            Plan → Act → Observe — Live Reasoning
          </div>
        )}

        <h1
          style={{
            fontSize: 'clamp(36px, 5vw, 56px)',
            fontWeight: 800,
            lineHeight: 1.15,
            marginBottom: '20px',
            letterSpacing: '-0.02em',
            color: '#f8fafc',
          }}
        >
          Give the agent{' '}
          <span className="gradient-text">any goal.</span>
          <br />
          Watch it work.
        </h1>

        <p style={{ fontSize: '17px', color: '#cbd5e1', lineHeight: 1.7, maxWidth: '560px', margin: '0 auto' }}>
          Describe a task in plain English. The AI agent will plan, execute real tools in a sandbox environment, and stream its reasoning live.
        </p>
      </div>

      {/* Main Input Form */}
      <form onSubmit={handleSubmit}>
        <div className="glass-card" style={{ padding: '32px' }}>
          {/* Goal Textarea */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <label
                htmlFor="goal-input"
                style={{ fontSize: '12px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em' }}
              >
                Your Goal
              </label>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                Cmd+Enter to run
              </span>
            </div>
            <textarea
              id="goal-input"
              ref={textareaRef}
              className="goal-input"
              rows={4}
              placeholder="e.g. Write a Python function to sort a list of dictionaries by a specific key, test it with examples, and explain the algorithm..."
              value={goal}
              onChange={e => setGoal(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSubmit(e as unknown as React.FormEvent);
              }}
              maxLength={2000}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                {goal.length}/2000 characters
              </span>
            </div>
          </div>

          {/* Provider + Model Custom Dropdowns */}
          <div className="provider-model-grid" style={{ marginBottom: '24px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#94a3b8', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Provider
              </label>
              <CustomSelect
                id="provider-select"
                value={provider}
                options={PROVIDER_OPTIONS}
                onChange={val => {
                  const p = val as LLMProvider;
                  setProvider(p);
                  setModel(MODEL_OPTIONS[p][0].value);
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#94a3b8', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Model
              </label>
              <CustomSelect
                id="model-select"
                value={model}
                options={MODEL_OPTIONS[provider]}
                onChange={val => setModel(val)}
              />
            </div>
          </div>

          {/* Backend Connection Status */}
          {backendOffline && (
            <div
              style={{
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                borderRadius: '12px',
                padding: '12px 16px',
                color: '#fcd34d',
                fontSize: '13px',
                marginBottom: '18px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>Agent backend is currently unreachable or waking up. Please ensure the agent server is running.</span>
            </div>
          )}

          {health && health.status === 'ok' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', fontSize: '12px', color: '#94a3b8' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#6ee7b7' }}>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                Agent Engine Online · Providers: {health.providers.join(', ') || 'configured'}
              </span>
            </div>
          )}

          {/* Error */}
          {error && (
            <div
              style={{
                background: 'rgba(244, 63, 94, 0.12)',
                border: '1px solid rgba(244, 63, 94, 0.35)',
                borderRadius: '12px',
                padding: '14px 18px',
                color: '#fda4af',
                fontSize: '14px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
              {user?.is_guest && isGuestQuotaExceeded && (
                <button
                  type="button"
                  onClick={() => setQuotaModalOpen(true)}
                  className="btn-primary"
                  style={{ padding: '6px 14px', fontSize: '12px', flexShrink: 0, borderRadius: '8px' }}
                >
                  <UserPlus size={14} />
                  <span>Sign In with Google</span>
                </button>
              )}
            </div>
          )}

          {/* Submit */}
          <button
            id="run-agent-btn"
            type="submit"
            className="btn-primary"
            disabled={loading || !goal.trim()}
            style={{ width: '100%' }}
          >
            {loading ? (
              <>
                <div className="spinner" style={{ width: '18px', height: '18px' }} />
                <span>Starting Agent...</span>
              </>
            ) : user?.is_guest && isGuestQuotaExceeded ? (
              <>
                <UserPlus size={18} />
                <span>Quota Reached — Sign In with Google</span>
              </>
            ) : (
              <>
                <Zap size={18} fill="currentColor" />
                <span>Run Agent</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Example Goals */}
      <div style={{ marginTop: '48px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <Sparkles size={16} style={{ color: '#c4b5fd' }} />
          <p style={{ fontSize: '13px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0 }}>
            Try an example goal
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {EXAMPLE_GOALS.map((eg, i) => (
            <button
              key={i}
              id={`example-goal-${i}`}
              onClick={() => useExample(eg)}
              className="glass-card glass-card-hover"
              style={{
                textAlign: 'left',
                padding: '16px 20px',
                cursor: 'pointer',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '14px',
                color: '#cbd5e1',
                fontSize: '14px',
                lineHeight: 1.6,
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                <span style={{ color: '#8b5cf6', fontSize: '16px', marginTop: '2px', flexShrink: 0 }}>▸</span>
                <span>{eg}</span>
              </div>
              <ArrowRight size={16} style={{ color: '#94a3b8', flexShrink: 0, marginTop: '3px' }} />
            </button>
          ))}
        </div>
      </div>

      {/* Feature Pills */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          justifyContent: 'center',
          marginTop: '56px',
          paddingBottom: '60px',
        }}
      >
        {[
          { icon: <Container size={15} style={{ color: '#06b6d4' }} />, label: 'Docker Sandbox' },
          { icon: <Globe size={15} style={{ color: '#38bdf8' }} />, label: 'Web Search' },
          { icon: <RefreshCw size={15} style={{ color: '#c4b5fd' }} />, label: 'Auto-Failover LLM' },
          { icon: <Radio size={15} style={{ color: '#34d399' }} />, label: 'Live Streaming' },
          { icon: <DollarSign size={15} style={{ color: '#fcd34d' }} />, label: 'Cost Tracking' },
          { icon: <History size={15} style={{ color: '#a78bfa' }} />, label: 'Run History' },
        ].map(feat => (
          <div
            key={feat.label}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(30, 41, 59, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '24px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 500,
              color: '#cbd5e1',
              boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
            }}
          >
            {feat.icon}
            <span>{feat.label}</span>
          </div>
        ))}
      </div>

      {/* Auth Modal Triggered on Quota Exceeded */}
      <AuthModal
        isOpen={quotaModalOpen}
        onClose={() => setQuotaModalOpen(false)}
      />
    </div>
  );
}
