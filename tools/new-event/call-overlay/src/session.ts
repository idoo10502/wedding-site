// כניסה עם סיסמת ניהול. נשמר רק אסימון זמני, בלשונית הנוכחית בלבד, ולא הסיסמה.
const KEY = 'rsvp-session';
const store = {
  get: () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } },
  set: (v: string) => { try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch { /* חסום בדפדפן */ } },
};
let token = store.get();
let onLogout: () => void = () => {};

export const hasSession = () => Boolean(token);
export const setLogoutHandler = (f: () => void) => { onLogout = f; };
export const getIdToken = async () => token;

export function logout() {
  token = '';
  store.set('');
  onLogout();
}

export async function login(password: string): Promise<void> {
  const r = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const j = (await r.json().catch(() => ({}))) as { token?: string; error?: string };
  if (!r.ok || !j.token) throw new Error(j.error || 'ההתחברות נכשלה');
  token = j.token;
  store.set(token);
}

export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const r = await fetch(url, { ...init, headers });
  if (r.status === 401) logout();
  return r;
}

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await apiFetch(url, init);
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error || `שגיאה (${r.status})`);
  return j;
}
