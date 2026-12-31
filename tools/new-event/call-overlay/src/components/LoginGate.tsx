import React, { useState } from 'react';
import { login } from '../session.ts';

export function LoginGate({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(password);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ההתחברות נכשלה');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-7 space-y-5">
        <h1 className="text-xl font-bold text-slate-900">מוקד אישורי הגעה</h1>
        <div>
          <label htmlFor="pw" className="block text-sm font-medium text-slate-700 mb-1.5">סיסמת ניהול</label>
          <input
            id="pw"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2.5 border border-slate-300 rounded-lg"
          />
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password}
          className="w-full py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'מתחבר...' : 'כניסה'}
        </button>
      </form>
    </main>
  );
}
