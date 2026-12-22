'use client';

import { useAuth } from '@/context/AuthContext';
import { X, Mail, Calendar, ShieldCheck, LogOut, KeyRound } from 'lucide-react';
import { formatRelativeTime } from '@/lib/api';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function UserProfileModal({ isOpen, onClose }: UserProfileModalProps) {
  const { user, signOut, guestRunCount, maxGuestRuns } = useAuth();

  if (!isOpen || !user) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(5, 8, 15, 0.75)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        padding: '20px',
        animation: 'fade-in 0.2s ease',
      }}
      onClick={onClose}
    >
      <div
        className="glass-card"
        style={{
          width: '100%',
          maxWidth: '440px',
          padding: '28px',
          position: 'relative',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 40px rgba(139, 92, 246, 0.2)',
          border: '1px solid rgba(139, 92, 246, 0.35)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: 'rgba(255, 255, 255, 0.08)',
            border: 'none',
            borderRadius: '50%',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#94a3b8',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseEnter={e => (e.currentTarget.style.color = '#ffffff')}
          onMouseLeave={e => (e.currentTarget.style.color = '#94a3b8')}
        >
          <X size={18} />
        </button>

        {/* Header Avatar */}
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          {user.picture ? (
            <img
              src={user.picture}
              alt={user.display_name}
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                objectFit: 'cover',
                margin: '0 auto 14px',
                border: '2px solid rgba(139, 92, 246, 0.5)',
                boxShadow: '0 0 25px rgba(139, 92, 246, 0.35)',
              }}
            />
          ) : (
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                background: user.is_guest
                  ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                  : 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                margin: '0 auto 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '28px',
                color: '#ffffff',
                boxShadow: '0 0 25px rgba(139, 92, 246, 0.4)',
                fontWeight: 700,
              }}
            >
              {user.display_name.charAt(0).toUpperCase()}
            </div>
          )}
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#f8fafc', margin: '0 0 4px' }}>
            {user.display_name}
          </h2>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#c4b5fd', background: 'rgba(139, 92, 246, 0.15)', padding: '3px 10px', borderRadius: '12px', fontWeight: 600 }}>
            {user.is_guest ? (
              <>
                <KeyRound size={12} />
                <span>Guest Account</span>
              </>
            ) : (
              <>
                <ShieldCheck size={12} />
                <span>Verified User</span>
              </>
            )}
          </div>
        </div>

        {/* Details Grid */}
        <div style={{ background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '14px', padding: '16px', marginBottom: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px' }}>
            <Mail size={16} style={{ color: '#94a3b8', flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.06em' }}>Email Address</div>
              <div style={{ color: '#f8fafc', fontWeight: 500 }}>{user.email}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px' }}>
            <Calendar size={16} style={{ color: '#94a3b8', flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.06em' }}>Member Since</div>
              <div style={{ color: '#f8fafc', fontWeight: 500 }}>{formatRelativeTime(user.created_at)}</div>
            </div>
          </div>

          {user.is_guest && (
            <div style={{ paddingTop: '8px', borderTop: '1px solid rgba(255, 255, 255, 0.06)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                <span style={{ color: '#94a3b8' }}>Guest Trial Runs</span>
                <span style={{ color: '#fcd34d', fontWeight: 600 }}>{guestRunCount} / {maxGuestRuns} used</span>
              </div>
              <div className="progress-bar-track">
                <div
                  className="progress-bar-fill"
                  style={{ width: `${Math.min(100, (guestRunCount / maxGuestRuns) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Sign Out Button */}
        <button
          type="button"
          onClick={() => {
            signOut();
            onClose();
          }}
          className="btn-secondary"
          style={{ width: '100%', justifyContent: 'center', color: '#fda4af', borderColor: 'rgba(244, 63, 94, 0.3)' }}
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
