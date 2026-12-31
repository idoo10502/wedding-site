import React, { useState } from 'react';
import type { SheetGuestRow } from '../App.tsx';
import { apiJson } from '../session.ts';

/** שיחת טלפון אמיתית לאורח אחד */
export function SingleCall({ guest }: { guest: SheetGuestRow | null }) {
  const [name, setName] = useState(guest?.name || '');
  const [phone, setPhone] = useState(guest?.phone || '');
  const [invited, setInvited] = useState(guest?.invited || 1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`להתקשר עכשיו ל${name} (${phone})?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const d = phone.replace(/\D/g, '');
      const intl = '+' + (d.startsWith('0') ? '972' + d.slice(1) : d);
      const r = await apiJson<{ dispatched: boolean; message: string }>('/api/calls/outbound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'twilio', guestName: name.trim(), phone: intl, invitedCount: invited }),
      });
      setMsg({ ok: r.dispatched, text: r.dispatched ? 'השיחה יצאה. התוצאה תופיע ביומן השיחות.' : r.message });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'השיחה נכשלה' });
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full px-3 py-2 text-sm border border-slate-300 rounded-lg';
  return (
    <form onSubmit={submit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div>
        <h2 className="text-base font-semibold">שיחה לאורח אחד</h2>
        <p className="text-sm text-slate-600">שיחת טלפון אמיתית דרך Twilio. לא מוגבלת לשעות השיחה.</p>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="text-sm">שם<input required value={name} onChange={(e) => setName(e.target.value)} className={field} /></label>
        <label className="text-sm">טלפון<input required dir="ltr" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="050-0000000" className={field} /></label>
        <label className="text-sm">הוזמנו<input type="number" min={1} max={30} value={invited} onChange={(e) => setInvited(Math.max(1, Number(e.target.value) || 1))} className={field} /></label>
      </div>
      <button disabled={busy} className="px-4 py-2 text-sm font-semibold rounded-lg bg-slate-900 text-white disabled:opacity-50 cursor-pointer">{busy ? 'מחייג...' : 'להתקשר'}</button>
      {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</p>}
    </form>
  );
}
