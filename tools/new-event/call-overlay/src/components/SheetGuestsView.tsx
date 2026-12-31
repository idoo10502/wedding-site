import { useMemo, useState } from 'react';
import type { SheetGuestRow } from '../App.tsx';

interface Props {
  guests: SheetGuestRow[];
  loading: boolean;
  onRefresh: () => void;
  onSimulate: (g: SheetGuestRow) => void;
  onCall: (g: SheetGuestRow) => void;
}

type Filter = 'all' | 'yes' | 'no' | 'open';
const matches = (g: SheetGuestRow, f: Filter) =>
  f === 'all' || (f === 'yes' ? g.status === 'מגיעים' : f === 'no' ? g.status === 'לא מגיעים' : !['מגיעים', 'לא מגיעים'].includes(g.status));

/** האורחים מהגיליון, לצפייה. עריכה נעשית בגיליון עצמו */
export function SheetGuestsView({ guests, loading, onRefresh, onSimulate, onCall }: Props) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const shown = useMemo(
    () => guests.filter((g) => matches(g, filter) && (!q.trim() || `${g.name} ${g.phone} ${g.phone.replace(/\D/g, '')}`.includes(q.trim()))),
    [guests, q, filter]
  );
  const people = guests.reduce((n, g) => n + g.confirmed, 0);
  const tabs: Array<[Filter, string]> = [['all', 'הכל'], ['yes', 'מגיעים'], ['no', 'לא מגיעים'], ['open', 'עוד לא ענו']];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">מוזמנים</h2>
          <p className="text-sm text-slate-600">{people} אנשים אישרו הגעה. הרשימה נערכת בגיליון, ומופיעים בה אורחים עם טלפון.</p>
        </div>
        <button onClick={onRefresh} disabled={loading} className="px-3 py-2 text-sm border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
          {loading ? 'טוען...' : 'רענון'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => setFilter(id)} aria-pressed={filter === id}
            className={`px-3 py-1.5 text-sm rounded-lg cursor-pointer ${filter === id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}>
            {label} ({guests.filter((g) => matches(g, id)).length})
          </button>
        ))}
        <input aria-label="חיפוש אורח" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש שם או טלפון"
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg flex-1 min-w-40" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-right">
          <thead className="text-slate-500 border-b border-slate-200">
            <tr>{['שם', 'טלפון', 'קבוצה', 'הוזמנו', 'סטטוס', 'אישרו', 'ערוץ', ''].map((h, i) => <th key={i} className="py-2 px-2 font-medium whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((g) => (
              <tr key={g.id}>
                <td className="py-2 px-2 font-medium">{g.name}</td>
                <td className="py-2 px-2 whitespace-nowrap" dir="ltr">{g.phone}</td>
                <td className="py-2 px-2 text-slate-600">{g.group}</td>
                <td className="py-2 px-2">{g.invited}</td>
                <td className="py-2 px-2 whitespace-nowrap">{g.status || '-'}</td>
                <td className="py-2 px-2">{g.confirmed || '-'}</td>
                <td className="py-2 px-2 text-slate-600">{g.channel || '-'}</td>
                <td className="py-2 px-2 whitespace-nowrap">
                  <button onClick={() => onSimulate(g)} className="px-2 py-1 text-slate-700 underline underline-offset-2 cursor-pointer">סימולטור</button>
                  <button onClick={() => onCall(g)} className="px-2 py-1 text-slate-700 underline underline-offset-2 cursor-pointer">שיחה</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !shown.length && <p className="py-8 text-center text-sm text-slate-500">אין אורחים להצגה.</p>}
      </div>
    </section>
  );
}
