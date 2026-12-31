import { useCallback, useEffect, useMemo, useState } from 'react';
import { CallLogsView } from './components/CallLogsView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LoginGate } from './components/LoginGate.tsx';
import SheetsBatchCalls from './components/SheetsBatchCalls.tsx';
import { SheetGuestsView } from './components/SheetGuestsView.tsx';
import { SingleCall } from './components/SingleCall.tsx';
import { VoiceSimulatorView } from './components/VoiceSimulatorView.tsx';
import { apiJson, hasSession, logout, setLogoutHandler } from './session.ts';
import type { CallLog, Guest, WeddingEvent } from './types.ts';

export interface SheetGuestRow {
  id: string;
  name: string;
  phone: string;
  group: string;
  invited: number;
  status: string;
  confirmed: number;
  channel: string;
}

const VIEWS = [
  ['guests', 'מוזמנים'],
  ['simulator', 'סימולטור'],
  ['calls', 'שיחות'],
  ['log', 'יומן שיחות'],
] as const;
type ViewId = (typeof VIEWS)[number][0];

export default function App() {
  const [authed, setAuthed] = useState(hasSession());
  useEffect(() => setLogoutHandler(() => setAuthed(false)), []);
  return <ErrorBoundary>{authed ? <Console /> : <LoginGate onDone={() => setAuthed(true)} />}</ErrorBoundary>;
}

function Console() {
  const [view, setView] = useState<ViewId>('guests');
  const [event, setEvent] = useState<{ coupleNames: string; eventDate: string; venueName: string } | null>(null);
  const [rows, setRows] = useState<SheetGuestRow[]>([]);
  const [logs, setLogs] = useState<CallLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [g, c] = await Promise.all([
        apiJson<{ guests: Array<Record<string, string>> }>('/api/guests'),
        apiJson<{ calls: Array<Record<string, string>> }>('/api/call-log'),
      ]);
      setRows(g.guests.map((x, i) => ({
        id: `${i}-${x['טלפון']}`,
        name: x['שם מלא'],
        phone: x['טלפון'],
        group: x['קירבה'] || x['לשונית'] || '',
        invited: Math.max(1, Number(x['מוזמנים']) || 1),
        status: x['סטטוס'] || '',
        confirmed: Number(x['כמות מאושרת']) || 0,
        channel: x['ערוץ'] || '',
      })));
      setLogs(c.calls.map((x) => ({
        id: x.id, ownerId: '', eventId: '', guestId: '', externalCallSid: '',
        guestName: x.name, phone: x.phone, provider: x.provider as CallLog['provider'],
        amdResult: x.attending === 'voicemail' ? 'voicemail' : 'human',
        attending: x.attending as CallLog['attending'],
        confirmedCount: Number(x.count) || 0, confidence: 1, summary: x.summary,
        transcriptText: x.transcript, durationSeconds: Number(x.seconds) || 0,
      })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'טעינת הנתונים נכשלה');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiJson<{ coupleNames: string; eventDate: string; venueName: string }>('/api/event')
      .then(setEvent)
      .catch((err) => setError(err instanceof Error ? err.message : 'טעינת האירוע נכשלה'));
    load();
  }, [load]);

  const selected = rows.find((r) => r.id === selectedId) || null;
  // הסימולטור מקבל את האורחים במבנה שהוא מכיר
  const simGuests = useMemo<Guest[]>(() => rows.map((r) => ({
    id: r.id, ownerId: '', eventId: '', fullName: r.name, phone: r.phone, invitedCount: r.invited, status: 'pending',
    confirmedCount: r.confirmed, lastCallSummary: '', lastCallId: '', lastCalledAt: '',
  })), [rows]);
  const simSelected = useMemo(() => simGuests.find((g) => g.id === selectedId) || null, [simGuests, selectedId]);
  const simEvent = useMemo<WeddingEvent | null>(() => event && ({
    id: 'event', ownerId: '', ...event, agentPersona: '', webhookUrl: '', webhookSecret: '',
    telephonyProvider: 'simulator', callerIdNumber: '',
  }), [event]);

  const go = (v: ViewId) => {
    setView(v);
    if (v === 'log' || v === 'guests') load();
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-4 pt-4 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold">{event?.coupleNames || 'מוקד אישורי הגעה'}</h1>
            <p className="text-sm text-slate-600">{event && `${event.eventDate}, ${event.venueName}`}</p>
          </div>
          <button onClick={logout} className="text-sm text-slate-600 underline underline-offset-2 cursor-pointer">יציאה</button>
        </div>
        <nav className="max-w-[1200px] mx-auto px-4 mt-3 flex gap-1 overflow-x-auto">
          {VIEWS.map(([id, label]) => (
            <button key={id} onClick={() => go(id)} aria-current={view === id ? 'page' : undefined}
              className={`px-3 py-2.5 text-sm whitespace-nowrap border-b-2 cursor-pointer ${view === id ? 'border-slate-900 font-semibold' : 'border-transparent text-slate-600'}`}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="max-w-[1200px] mx-auto p-4 space-y-5">
        {error && <p role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg p-3">{error}</p>}
        {view === 'guests' && (
          <SheetGuestsView guests={rows} loading={loading} onRefresh={load}
            onSimulate={(g) => { setSelectedId(g.id); setView('simulator'); }}
            onCall={(g) => { setSelectedId(g.id); setView('calls'); }} />
        )}
        {view === 'simulator' && simEvent && (
          <VoiceSimulatorView event={simEvent} guests={simGuests} selectedGuest={simSelected}
            onSelectGuest={(g) => setSelectedId(g?.id || '')} onCallCompleted={async () => {}} />
        )}
        {view === 'calls' && (
          <>
            <SheetsBatchCalls />
            <SingleCall key={selectedId} guest={selected} />
          </>
        )}
        {view === 'log' && <CallLogsView callLogs={logs} loading={loading} />}
      </main>
    </div>
  );
}
