const SUPABASE_URL = 'https://izhgixcbwhszgnkilanx.supabase.co';
const SUPABASE_KEY = 'sb_publishable_g_7JOuMPpRFaKFWMKkNZ5Q_ZCjh_uyw';
const AUTH_STORAGE_KEY = 'ziv_auth_session';

export interface AuthSession {
  accessToken: string;
  refreshToken?: string;
  email: string;
  name: string;
  userId: string;
}

export function readAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.accessToken || !parsed?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession): void {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

interface AuthResponsePayload {
  access_token?: string;
  refresh_token?: string;
  user?: {
    id?: string;
    email?: string;
    user_metadata?: { full_name?: string; name?: string };
  };
  msg?: string;
  error_description?: string;
  error?: string;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthSession> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });

  const data = (await res.json().catch(() => ({}))) as AuthResponsePayload;
  if (!res.ok || !data.access_token || !data.user?.email) {
    const rawMsg = data.error_description || data.msg || data.error || 'Invalid email or password.';
    if (res.status === 429 || rawMsg.toLowerCase().includes('rate limit')) {
      throw new Error('Too many login attempts. Please wait a minute and try again.');
    }
    throw new Error(rawMsg);
  }

  const metaName = data.user.user_metadata?.full_name || data.user.user_metadata?.name;
  const fallbackName = data.user.email.split('@')[0];
  const session: AuthSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    email: data.user.email,
    name: metaName || fallbackName,
    userId: data.user.id || '',
  };
  saveAuthSession(session);
  return session;
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<{ session: AuthSession | null; needsConfirmation: boolean }> {
  const cleanName = name.trim() || email.trim().split('@')[0];
  const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
    },
    body: JSON.stringify({
      email: email.trim(),
      password,
      data: { full_name: cleanName },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as AuthResponsePayload;
  if (!res.ok) {
    const rawMsg = data.error_description || data.msg || data.error || 'Unable to create account.';
    if (res.status === 429 || rawMsg.toLowerCase().includes('rate limit')) {
      throw new Error(
        'Email signup rate limit reached. Try Sign in if your account already exists, or disable Confirm Email in your Auth provider settings.'
      );
    }
    throw new Error(rawMsg);
  }

  if (data.access_token && data.user?.email) {
    const session: AuthSession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      email: data.user.email,
      name: cleanName,
      userId: data.user.id || '',
    };
    saveAuthSession(session);
    return { session, needsConfirmation: false };
  }

  return { session: null, needsConfirmation: true };
}

export async function signOutSession(accessToken?: string): Promise<void> {
  if (accessToken) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    }).catch(() => {});
  }
  clearAuthSession();
}

export async function resizeAvatarToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
