'use client';

import { useAuth } from '@/context/AuthContext';
import {
  Zap,
  Sparkles,
  Container,
  Globe,
  RefreshCw,
  Radio,
  DollarSign,
  History,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

export default function LandingPage() {
  const { signInWithGoogle, guestSignIn, loading, error } = useAuth();

  const handleGoogle = async () => {
    try {
      await signInWithGoogle();
    } catch {}
  };

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '20px 24px 80px' }}>
      {/* Hero Section */}
      <div style={{ textAlign: 'center', marginBottom: '48px', paddingTop: '20px' }}>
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
            boxShadow: '0 0 25px rgba(139, 92, 246, 0.15)',
          }}
        >
          <span style={{ animation: 'pulse-dot 1.5s infinite', display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#8b5cf6' }} />
          Autonomous AI Agent Platform · Real Sandboxes & Live Traces
        </div>

        <h1
          style={{
            fontSize: 'clamp(40px, 5.5vw, 64px)',
            fontWeight: 800,
            lineHeight: 1.12,
            marginBottom: '20px',
            letterSpacing: '-0.02em',
            color: '#f8fafc',
          }}
        >
          Empower your work with <br />
          <span className="gradient-text">Autonomous AI Agents.</span>
        </h1>

        <p style={{ fontSize: '18px', color: '#cbd5e1', lineHeight: 1.7, maxWidth: '620px', margin: '0 auto' }}>
          Describe any goal in plain English. The agent plans steps, runs real code in sandboxes, browses the web, and streams reasoning live.
        </p>
      </div>

      {/* Main Grid: 1-Click Google Auth Card + Value Props */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '32px', alignItems: 'center', marginBottom: '64px' }}>
        {/* Google Auth Card */}
        <div
          className="glass-card"
          style={{
            padding: '40px 32px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 50px rgba(139, 92, 246, 0.25)',
            border: '1px solid rgba(139, 92, 246, 0.4)',
            textAlign: 'center',
          }}
        >
          {/* Header */}
          <div style={{ marginBottom: '28px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
                color: '#ffffff',
                boxShadow: '0 0 20px rgba(139, 92, 246, 0.4)',
              }}
            >
              <Zap size={26} fill="#ffffff" />
            </div>
            <h2 style={{ fontSize: '24px', fontWeight: 800, color: '#f8fafc', marginBottom: '8px' }}>
              Get started with Taskloom
            </h2>
            <p style={{ fontSize: '14px', color: '#cbd5e1', margin: 0, lineHeight: 1.6 }}>
              Sign in or create your account in 1-click with Google to unlock unlimited AI agent runs.
            </p>
          </div>

          {/* Error Alert */}
          {error && (
            <div
              style={{
                background: 'rgba(244, 63, 94, 0.12)',
                border: '1px solid rgba(244, 63, 94, 0.35)',
                borderRadius: '12px',
                padding: '12px 16px',
                color: '#fda4af',
                fontSize: '13px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                textAlign: 'left',
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* Main Google Button */}
          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            style={{
              width: '100%',
              background: '#ffffff',
              color: '#0f172a',
              border: 'none',
              borderRadius: '14px',
              padding: '16px 24px',
              fontSize: '16px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              boxShadow: '0 4px 20px rgba(255, 255, 255, 0.2), 0 2px 8px rgba(0, 0, 0, 0.4)',
              transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 6px 25px rgba(255, 255, 255, 0.3)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 4px 20px rgba(255, 255, 255, 0.2)';
            }}
          >
            {loading ? (
              <div className="spinner" style={{ width: '20px', height: '20px', borderTopColor: '#0f172a' }} />
            ) : (
              <>
                <svg width="20" height="20" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Divider */}
          <div style={{ display: 'flex', alignItems: 'center', margin: '24px 0', gap: '12px' }}>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.08)' }} />
            <span style={{ fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase' }}>or</span>
            <div style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.08)' }} />
          </div>

          {/* Try as Guest Button */}
          <button
            type="button"
            onClick={guestSignIn}
            className="btn-secondary"
            style={{ width: '100%', justifyContent: 'center', borderRadius: '12px', padding: '12px' }}
          >
            <Sparkles size={16} style={{ color: '#f59e0b' }} />
            <span>Try as Guest (3 Free Runs)</span>
          </button>

          <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: '16px', marginBottom: 0 }}>
            Instant access · No password required
          </p>
        </div>

        {/* Feature Highlights */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {[
            {
              title: 'ReAct Agent Reasoning',
              desc: 'Plans multi-step actions, executes code, observes results, and reflects until the goal is completed.',
              icon: <Zap size={22} style={{ color: '#8b5cf6' }} />,
            },
            {
              title: 'Docker Sandbox Code Execution',
              desc: 'Isolated containers safely execute Python & JavaScript algorithms with stdout/stderr capture.',
              icon: <Container size={22} style={{ color: '#06b6d4' }} />,
            },
            {
              title: 'Real-Time Streaming & Cost Tracking',
              desc: 'Live websocket step updates, prompt/completion token analytics, and granular USD cost tracking.',
              icon: <Radio size={22} style={{ color: '#34d399' }} />,
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="glass-card"
              style={{ padding: '20px 24px', display: 'flex', alignItems: 'flex-start', gap: '16px' }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {item.icon}
              </div>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#f8fafc', margin: '0 0 4px' }}>
                  {item.title}
                </h3>
                <p style={{ fontSize: '14px', color: '#cbd5e1', margin: 0, lineHeight: 1.5 }}>
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live ReAct Pipeline Preview */}
      <div className="glass-card" style={{ padding: '28px', marginBottom: '56px', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '20px', flexWrap: 'wrap' }}>
          <div>
            <span style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#67e8f9' }}>
              Sample Execution Trace
            </span>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#f8fafc', margin: '4px 0 0' }}>
              &ldquo;Compute the first 10 Fibonacci numbers in Python and verify the 10th term&rdquo;
            </h3>
          </div>
          <span className="step-badge step-badge-final">Completed · $0.0004</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          {[
            { badge: 'thought', label: '1. Thought', text: 'I should write a Python script using execute_code to generate the sequence and print fib(10).' },
            { badge: 'action', label: '2. Action · execute_code()', text: 'Running Python inside isolated Docker container (128MB RAM, no network).' },
            { badge: 'observation', label: '3. Observation', text: 'stdout: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34] · exit_code: 0 (24ms)' },
            { badge: 'final', label: '4. Final Answer', text: 'Verified output delivered via Socket.IO with per-step token and USD breakdown.' },
          ].map(item => (
            <div
              key={item.label}
              style={{
                background: 'rgba(9, 13, 22, 0.65)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '12px',
                padding: '14px 16px',
              }}
            >
              <span className={`step-badge step-badge-${item.badge}`} style={{ marginBottom: '10px' }}>
                {item.label}
              </span>
              <p style={{ fontSize: '13px', color: '#cbd5e1', margin: 0, lineHeight: 1.55 }}>
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Feature Showcase Grid */}
      <div style={{ marginTop: '40px' }}>
        <h2 style={{ fontSize: '28px', fontWeight: 800, textAlign: 'center', color: '#f8fafc', marginBottom: '32px' }}>
          Everything you need for <span className="gradient-text">Autonomous AI Workflows</span>
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
          {[
            { icon: <Container size={24} style={{ color: '#06b6d4' }} />, title: 'Docker Sandboxes', desc: 'Secure environment for code execution with memory & CPU limits.' },
            { icon: <Globe size={24} style={{ color: '#38bdf8' }} />, title: 'Web Search Tool', desc: 'Autonomous web research, live query searching, and summaries.' },
            { icon: <RefreshCw size={24} style={{ color: '#c4b5fd' }} />, title: 'Auto-Failover LLM', desc: 'Seamless multi-provider router supporting Gemini 3.5/3.1, Claude 5.6, and OpenAI GPT-6/5.' },
            { icon: <Radio size={24} style={{ color: '#34d399' }} />, title: 'Live Streaming', desc: 'Websocket streaming of thought, action, and observation steps.' },
            { icon: <DollarSign size={24} style={{ color: '#fcd34d' }} />, title: 'Cost Analytics', desc: 'Transparent token usage breakdown and USD cost tracking.' },
            { icon: <History size={24} style={{ color: '#a78bfa' }} />, title: 'Run History', desc: 'Full searchable logs, step replays, and execution traces.' },
          ].map((feat, idx) => (
            <div key={idx} className="glass-card glass-card-hover" style={{ padding: '24px' }}>
              <div style={{ marginBottom: '14px' }}>{feat.icon}</div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#f8fafc', marginBottom: '6px' }}>{feat.title}</h3>
              <p style={{ fontSize: '14px', color: '#cbd5e1', margin: 0, lineHeight: 1.5 }}>{feat.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <footer style={{ marginTop: '64px', paddingTop: '24px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', color: '#94a3b8', fontSize: '13px' }}>
        <span>Taskloom · Autonomous ReAct Agent Platform</span>
        <a
          href="https://github.com/srijanichowdhury/taskloom"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: '#c4b5fd', textDecoration: 'none', fontWeight: 500 }}
        >
          github.com/srijanichowdhury/taskloom
        </a>
      </footer>
    </div>
  );
}
