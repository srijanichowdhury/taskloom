'use client';

import { formatCost, formatTokens } from '@/lib/api';
import { DollarSign, Cpu } from 'lucide-react';

interface CostBadgeProps {
  costUsd: number;
  tokens?: number;
  size?: 'sm' | 'md' | 'lg';
}

export default function CostBadge({ costUsd, tokens, size = 'md' }: CostBadgeProps) {
  const sizes = {
    sm: { fontSize: '11px', padding: '3px 10px', gap: '6px', iconSize: 12 },
    md: { fontSize: '13px', padding: '5px 14px', gap: '8px', iconSize: 14 },
    lg: { fontSize: '15px', padding: '8px 18px', gap: '10px', iconSize: 16 },
  };

  const s = sizes[size];

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: s.gap,
        background: 'rgba(245, 158, 11, 0.12)',
        border: '1px solid rgba(245, 158, 11, 0.3)',
        borderRadius: '20px',
        padding: s.padding,
        fontSize: s.fontSize,
        color: '#fcd34d',
        fontWeight: 600,
        fontFamily: 'JetBrains Mono, monospace',
        boxShadow: '0 2px 8px rgba(245, 158, 11, 0.1)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <DollarSign size={s.iconSize} style={{ color: '#f59e0b' }} />
        <span>{formatCost(costUsd)}</span>
      </div>
      {tokens != null && tokens > 0 && (
        <>
          <span style={{ color: 'rgba(255, 255, 255, 0.25)' }}>·</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#cbd5e1' }}>
            <Cpu size={s.iconSize} style={{ color: '#67e8f9' }} />
            <span>{formatTokens(tokens)} tok</span>
          </div>
        </>
      )}
    </div>
  );
}
