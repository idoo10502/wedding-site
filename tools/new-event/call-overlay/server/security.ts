import crypto from 'node:crypto';
import type express from 'express';
import type { CallSessionContext } from './agentPrompt.ts';

// ---------- Secrets ----------
// SERVER_SECRET חותם את ההתחברויות ואת פרטי השיחה שעוברים בכתובות של Twilio/Telnyx/Vonage.
// בלי משתנה סביבה נוצר סוד אקראי לתהליך: עובד בשרת יחיד, אבל לא שורד הפעלה מחדש או כמה מופעים.
const RUNTIME_SECRET = crypto.randomBytes(32).toString('hex');
export const serverSecret = () => process.env.SERVER_SECRET || RUNTIME_SECRET;
export const webhookFallbackSecret = () => process.env.DEFAULT_WEBHOOK_SECRET || serverSecret();

const hash = (s: string) => crypto.createHash('sha256').update(s).digest();
const safeEqual = (a: string, b: string) => crypto.timingSafeEqual(hash(a), hash(b));

// ---------- כניסה עם סיסמת ניהול (ADMIN_KEY) ----------
// הסיסמה נשלחת רק פעם אחת, בגוף בקשת הכניסה. משם עובדים עם אסימון חתום שפג אחרי 12 שעות,
// כדי שהסיסמה עצמה לא תופיע בכתובות (ה-WebSocket מעביר את האסימון בכתובת) וביומני השרת.
// החלפת ADMIN_KEY מבטלת מיד את כל ההתחברויות הקיימות.
const MIN_KEY = 16;
const SESSION_MS = 12 * 3600_000;

function adminKey(): string {
  const k = process.env.ADMIN_KEY || '';
  if (!k) throw new Error('ADMIN_KEY לא הוגדר בשרת');
  if (k.length < MIN_KEY) throw new Error(`ADMIN_KEY קצר מדי: צריך לפחות ${MIN_KEY} תווים`);
  return k;
}
const signSession = (body: string) =>
  crypto.createHmac('sha256', `${serverSecret()}:${adminKey()}`).update(`session:${body}`).digest('base64url');

/** סיסמה נכונה -> אסימון כניסה. אחרת null */
export function login(password: unknown): string | null {
  if (typeof password !== 'string' || !safeEqual(password, adminKey())) return null;
  const body = `s1.${Date.now() + SESSION_MS}`;
  return `${body}.${signSession(body)}`;
}

export async function authenticate(token: string | undefined | null): Promise<{ ok: boolean; who: string; reason: string }> {
  if (!token) return { ok: false, who: '', reason: 'צריך להתחבר' };
  let key: string;
  try {
    key = adminKey();
  } catch (err) {
    return { ok: false, who: '', reason: (err as Error).message };
  }
  if (safeEqual(token, key)) return { ok: true, who: 'admin-key', reason: '' };
  const [v, exp, sig] = token.split('.');
  if (v !== 's1' || !exp || !sig || !safeEqual(sig, signSession(`${v}.${exp}`))) {
    return { ok: false, who: '', reason: 'ההתחברות לא תקינה, צריך להתחבר שוב' };
  }
  if (!(Number(exp) > Date.now())) return { ok: false, who: '', reason: 'ההתחברות פגה, צריך להתחבר שוב' };
  return { ok: true, who: 'admin', reason: '' };
}

export function requireAuth(): express.RequestHandler {
  return async (req, res, next) => {
    const h = req.get('authorization') || '';
    const a = await authenticate(h.startsWith('Bearer ') ? h.slice(7) : '');
    if (!a.ok) {
      res.status(401).json({ error: a.reason });
      return;
    }
    next();
  };
}

