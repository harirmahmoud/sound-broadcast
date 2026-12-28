const TOKEN_STORAGE_KEY = 'spotify_sdk_token';
const VERIFIER_STORAGE_KEY = 'spotify_pkce_verifier';

export interface SpotifyTokenData {
  accessToken: string;
  expiresAt: number;
}

export function isSpotifySdkConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SPOTIFY_CLIENT_ID &&
      import.meta.env.VITE_SPOTIFY_REDIRECT_URI
  );
}

export function getStoredSpotifyToken(): string | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SpotifyTokenData;
    if (Date.now() >= parsed.expiresAt - 30_000) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      return null;
    }
    return parsed.accessToken;
  } catch {
    return null;
  }
}

export function clearSpotifyToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

function generateRandomString(length: number): string {
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => chars[b % chars.length]).join('');
}

async function sha256Base64Url(plain: string): Promise<string> {
  const data = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function startSpotifyPkceLogin(): Promise<void> {
  const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined;
  const redirectUri = import.meta.env.VITE_SPOTIFY_REDIRECT_URI as
    | string
    | undefined;
  if (!clientId || !redirectUri) {
    throw new Error(
      'VITE_SPOTIFY_CLIENT_ID and VITE_SPOTIFY_REDIRECT_URI must be configured.'
    );
  }

  const verifier = generateRandomString(64);
  localStorage.setItem(VERIFIER_STORAGE_KEY, verifier);
  const challenge = await sha256Base64Url(verifier);

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: 'streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state',
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

export async function handleSpotifyCallbackIfPresent(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const verifier = localStorage.getItem(VERIFIER_STORAGE_KEY);
  const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined;
  const redirectUri = import.meta.env.VITE_SPOTIFY_REDIRECT_URI as
    | string
    | undefined;

  if (!code || !verifier || !clientId || !redirectUri) {
    return false;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    return false;
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  const tokenData: SpotifyTokenData = {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokenData));
  localStorage.removeItem(VERIFIER_STORAGE_KEY);

  // Clean ?code=... from URL
  const cleanUrl = window.location.pathname + window.location.hash;
  window.history.replaceState({}, document.title, cleanUrl);
  return true;
}
