'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { redirectToGoogleOAuth, fetchGoogleUserInfo, getGoogleClientId } from '@/lib/googleAuth';

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  picture?: string;
  is_guest?: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  error: string | null;
  guestRunCount: number;
  maxGuestRuns: number;
  isGuestQuotaExceeded: boolean;
  signInWithGoogle: () => Promise<void>;
  guestSignIn: () => void;
  signOut: () => Promise<void>;
  incrementGuestRunCount: () => number;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_STORAGE_SESSION_KEY = 'taskloom_auth_session';
const LOCAL_STORAGE_GUEST_RUNS_KEY = 'taskloom_guest_run_count';
const LOCAL_STORAGE_GUEST_ID_KEY = 'taskloom_guest_id';

export const MAX_GUEST_RUNS = 3;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [guestRunCount, setGuestRunCount] = useState<number>(0);

  useEffect(() => {
    // Load initial guest run count
    try {
      const countRaw = localStorage.getItem(LOCAL_STORAGE_GUEST_RUNS_KEY);
      if (countRaw) {
        setGuestRunCount(parseInt(countRaw, 10) || 0);
      }
    } catch {}

    async function checkOAuthCallback() {
      // Check if Google redirected back with an access token in the URL hash
      if (typeof window !== 'undefined' && window.location.hash.includes('access_token=')) {
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const accessToken = hashParams.get('access_token');

        if (accessToken) {
          try {
            setLoading(true);
            const googleInfo = await fetchGoogleUserInfo(accessToken);
            const profile: UserProfile = {
              id: 'google_' + googleInfo.sub,
              email: googleInfo.email,
              display_name: googleInfo.name || googleInfo.given_name || googleInfo.email.split('@')[0],
              picture: googleInfo.picture,
              created_at: new Date().toISOString(),
            };

            localStorage.setItem(LOCAL_STORAGE_SESSION_KEY, JSON.stringify(profile));
            setUser(profile);

            // Clean access_token from URL bar
            window.history.replaceState(null, '', window.location.pathname);
            setLoading(false);
            return;
          } catch (err) {
            console.error('[Auth] Failed to fetch Google UserInfo:', err);
            setError('Failed to complete Google Sign-In. Please try again.');
          }
        }
      }

      // Otherwise restore existing session from local storage
      try {
        const storedSession = localStorage.getItem(LOCAL_STORAGE_SESSION_KEY);
        if (storedSession) {
          const parsedUser = JSON.parse(storedSession) as UserProfile;
          setUser(parsedUser);
        }
      } catch (e) {
        console.error('[Auth] Failed to restore session:', e);
      } finally {
        setLoading(false);
      }
    }

    checkOAuthCallback();
  }, []);

  const clearError = () => setError(null);

  const incrementGuestRunCount = (): number => {
    const newCount = guestRunCount + 1;
    setGuestRunCount(newCount);
    try {
      localStorage.setItem(LOCAL_STORAGE_GUEST_RUNS_KEY, String(newCount));
    } catch {}
    return newCount;
  };

  const signInWithGoogle = async () => {
    setError(null);
    const clientId = getGoogleClientId();

    if (clientId && !clientId.includes('your-google-client-id')) {
      // Real Google OAuth 2.0 Redirect
      redirectToGoogleOAuth();
      return;
    }

    // Prompt user to add Google Client ID if missing
    setError('Google OAuth is not configured for this deployment yet. Continue with Guest Mode to try Taskloom immediately.');
  };

  const guestSignIn = () => {
    setError(null);
    let guestId = '';
    try {
      guestId = localStorage.getItem(LOCAL_STORAGE_GUEST_ID_KEY) || '';
    } catch {}
    if (!guestId) {
      guestId = 'guest_' + Math.random().toString(36).substring(2, 11);
      try {
        localStorage.setItem(LOCAL_STORAGE_GUEST_ID_KEY, guestId);
      } catch {}
    }
    const profile: UserProfile = {
      id: guestId,
      email: 'guest@taskloom.ai',
      display_name: 'Guest Explorer',
      created_at: new Date().toISOString(),
      is_guest: true,
    };
    localStorage.setItem(LOCAL_STORAGE_SESSION_KEY, JSON.stringify(profile));
    setUser(profile);
  };

  const signOut = async () => {
    setLoading(true);
    localStorage.removeItem(LOCAL_STORAGE_SESSION_KEY);
    setUser(null);
    setLoading(false);
  };

  const isGuestQuotaExceeded = Boolean(user?.is_guest && guestRunCount >= MAX_GUEST_RUNS);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        guestRunCount,
        maxGuestRuns: MAX_GUEST_RUNS,
        isGuestQuotaExceeded,
        signInWithGoogle,
        guestSignIn,
        signOut,
        incrementGuestRunCount,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
