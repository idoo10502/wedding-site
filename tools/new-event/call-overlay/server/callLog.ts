// יומן השיחות נשמר בלשונית "יומן שיחות" בגיליון, כולל תמליל
import type { StructuredRsvpResult } from './rsvpExtractor.ts';
import { sheet, sheetsConfigured, toIntl } from './sheets.ts';

export interface CallLogEntry {
  callId: string;
  name: string;
  phone: string;
  provider: string;
  transcript?: string;
  seconds?: number;
}

/** מאחד קטעי תמלול רצופים של אותו דובר לשורה אחת */
export function joinTranscript(parts: string[]): string {
  const out: Array<{ who: string; text: string }> = [];
  for (const p of parts) {
    const i = p.indexOf(': ');
    const who = p.slice(0, i);
    const text = p.slice(i + 2);
    const last = out[out.length - 1];
    if (last && last.who === who) last.text += text;
    else out.push({ who, text });
  }
  return out.map((l) => `${l.who}: ${l.text.replace(/\s+/g, ' ').trim()}`).join('\n');
}

export async function logCall(e: CallLogEntry, r: StructuredRsvpResult) {
  if (!sheetsConfigured()) return;
  try {
    const phone = toIntl(e.phone);
    await sheet('logCall', {
      call: {
        id: e.callId,
        name: e.name,
        phone: phone.startsWith('972') ? '0' + phone.slice(3) : phone,
        provider: e.provider,
        attending: r.attending,
        count: r.confirmedCount,
        summary: r.summary,
        seconds: Math.round(e.seconds || 0),
        transcript: (e.transcript || '').slice(0, 20000),
      },
    });
  } catch (err) {
    console.error('Call log write failed:', err instanceof Error ? err.message : err);
  }
}

export const listCalls = async () =>
  (await sheet<{ calls: Array<Record<string, string>> }>('calls', { limit: 300 })).calls;
