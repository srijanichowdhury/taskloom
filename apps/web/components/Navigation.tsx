'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import UserProfileModal from './UserProfileModal';
import { Zap, PlusCircle, LayoutDashboard, Star } from 'lucide-react';

export default function Navigation() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  return (
    <>
      <header
        style={{
          background: 'rgba(9, 13, 22, 0.85)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          position: 'sticky',
          top: 0,
          zIndex: 50,
        }}
      >
        <div
          style={{
            maxWidth: '1200px',
            margin: '0 auto',
            padding: '0 24px',
            height: '64px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {/* Logo */}
          <Link href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                background: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                boxShadow: '0 0 15px rgba(139, 92, 246, 0.4)',
              }}
            >
              <Zap size={20} fill="#ffffff" />
            </div>
            <span
              style={{
                fontWeight: 800,
                fontSize: '20px',
                letterSpacing: '-0.02em',
                background: 'linear-gradient(135deg, #ffffff 0%, #c4b5fd 60%, #67e8f9 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
            >
              Taskloom
            </span>
          </Link>

          {/* Nav Links & Auth Controls */}
          <nav style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {user && (
              <>
                <Link
                  href="/"
                  className={`nav-link ${pathname === '/' ? 'active' : ''}`}
                >
                  <PlusCircle size={16} />
                  <span className="nav-label">New Run</span>
                </Link>
                <Link
                  href="/runs"
                  className={`nav-link ${pathname.startsWith('/runs') ? 'active' : ''}`}
                >
                  <LayoutDashboard size={16} />
                  <span className="nav-label">Dashboard</span>
                </Link>
              </>
            )}

            <a
              href="https://github.com/srijanichowdhury/taskloom"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
              style={{
                padding: '8px 12px',
                fontSize: '13px',
                borderRadius: '10px',
              }}
              title="View on GitHub"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ opacity: 0.9 }}>
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
              </svg>
              <Star size={14} style={{ color: '#fcd34d', fill: '#fcd34d' }} />
            </a>

            {/* Profile Avatar Badge — ONLY shown when user is logged in */}
            {user && (
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="btn-secondary"
                style={{
                  padding: '5px 14px 5px 6px',
                  borderRadius: '20px',
                  borderColor: 'rgba(139, 92, 246, 0.35)',
                  background: 'rgba(139, 92, 246, 0.12)',
                  marginLeft: '4px',
                }}
              >
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.display_name}
                    style={{ width: '26px', height: '26px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: user.is_guest
                        ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                        : 'linear-gradient(135deg, #8b5cf6, #06b6d4)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#ffffff',
                    }}
                  >
                    {user.display_name.charAt(0).toUpperCase()}
                  </div>
                )}
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#f8fafc' }}>
                  {user.display_name}
                </span>
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* User Profile Modal */}
      <UserProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </>
  );
}
