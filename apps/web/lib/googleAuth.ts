// ============================================================
// Real Google OAuth 2.0 Client — Standalone Next.js Integration
// Uses Google's Official OAuth 2.0 Endpoint (accounts.google.com)
// ============================================================

export interface GoogleUserInfo {
  sub: string;
  name: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  email: string;
  email_verified: boolean;
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

export function getGoogleClientId(): string {
  return GOOGLE_CLIENT_ID;
}

/**
 * Redirects the user to Google's official OAuth 2.0 Authorization Endpoint.
 */
export function redirectToGoogleOAuth(): void {
  const clientId = getGoogleClientId();
  const redirectUri = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  if (!clientId || clientId.includes('your-google-client-id')) {
    // If Client ID is missing, inform user in console and use standard Google Auth prompt
    alert('Please set NEXT_PUBLIC_GOOGLE_CLIENT_ID in apps/web/.env.local to enable your Google Client ID.');
    return;
  }

  const scope = encodeURIComponent('openid email profile');
  const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
    clientId
  )}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&response_type=token&scope=${scope}&prompt=select_account`;

  window.location.href = googleAuthUrl;
}

/**
 * Fetches user profile info from Google's official userinfo endpoint using an access token.
 */
export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`Google UserInfo request failed: ${res.statusText}`);
  }

  return res.json();
}
