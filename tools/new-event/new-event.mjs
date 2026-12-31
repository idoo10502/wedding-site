#!/usr/bin/env node
// מחולל אירוע חדש: קובץ הגדרות אחד -> עותק נקי של האתר, ה-Apps Script ומוקד השיחות.
//   node new-event.mjs <event.json> <תיקיית פלט> --call <נתיב ל-wedding-call>
// לא משנה את ריפואי המקור. כל החלפה חייבת להימצא בדיוק פעם אחת (או כמצוין), אחרת הריצה נכשלת,
// ובסוף נסרק הפלט כדי לוודא שלא נשאר בו שום פרט מהאירוע המקורי.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const ci = args.indexOf('--call');
const callSrc = ci >= 0 ? path.resolve(args.splice(ci, 2)[1]) : '';
const [cfgPath, outArg] = args;
if (!cfgPath || !outArg) die('שימוש: node new-event.mjs <event.json> <תיקיית פלט> [--call <נתיב ל-wedding-call>]');
const siteSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.resolve(outArg);
if (fs.existsSync(out)) die(`התיקייה ${out} כבר קיימת. בחרו תיקייה חדשה`);
const cfgDir = path.dirname(path.resolve(cfgPath));
const c = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const warnings = [];

function die(m) { console.error('שגיאה: ' + m); process.exit(1); }
const need = (v, name) => (String(v ?? '').trim() ? String(v).trim() : die(`חסר ${name} בקובץ ההגדרות`));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const q = (s) => JSON.stringify(String(s));
const sq = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ')}'`;

// ---------- נתונים מחושבים ----------
const A = c.couple?.first ?? {}, B = c.couple?.second ?? {};
for (const [p, n] of [[A, 'first'], [B, 'second']]) { need(p.name, `couple.${n}.name`); need(p.latin, `couple.${n}.latin`); }
const short = `${A.name} ו${B.name}`;
const full = `${[A.name, A.family].filter(Boolean).join(' ')} ו${[B.name, B.family].filter(Boolean).join(' ')}`;
const latin = `${A.latin} & ${B.latin}`;
if (!/^\d{4}-\d{2}-\d{2}$/.test(need(c.date, 'date'))) die('date חייב להיות בפורמט YYYY-MM-DD');
const [Y, M, D] = c.date.split('-');
const noon = new Date(`${c.date}T12:00:00Z`);
if (noon.toISOString().slice(0, 10) !== c.date) die(`התאריך ${c.date} לא קיים`);
const dots = `${D}.${M}.${Y}`;
const weekday = new Intl.DateTimeFormat('he-IL', { weekday: 'long', timeZone: 'UTC' }).format(noon);
if (noon.getUTCDay() === 6) warnings.push('התאריך יוצא בשבת. לוודא שזה נכון');
if (noon.getUTCDay() === 5) warnings.push('התאריך יוצא ביום שישי. לוודא שזה נכון');
const T = c.times ?? {};
for (const k of ['reception', 'chuppah', 'end']) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(T[k] ?? '')) die(`times.${k} חייב להיות בפורמט HH:MM`);

function gematria(n) {
  const L = [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'],
    [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']];
  let s = '';
  for (const [v, l] of L) while (n >= v) { if (n === 15) { s += 'טו'; n = 0; break; } if (n === 16) { s += 'טז'; n = 0; break; } s += l; n -= v; }
  return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳';
}
const hp = Object.fromEntries(new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  .formatToParts(noon).map((x) => [x.type, x.value]));
const computedHeb = `${gematria(Number(hp.day))} ב${hp.month.replace('סיוון', 'סיון')} ה${gematria(Number(hp.year) % 1000)}`;
const hebrewDate = c.hebrewDate?.trim() || computedHeb;
const plain = (s) => s.replace(/[״"׳'\s]/g, '').replace(/וו/g, 'ו').replace(/יי/g, 'י');
if (plain(hebrewDate) !== plain(computedHeb)) warnings.push(`התאריך העברי שהוזן (${hebrewDate}) שונה מהמחושב (${computedHeb})`);

// היסט שעון ישראל לפי התאריך (קיץ/חורף)
function iso(date, hm) {
  for (const off of ['+03:00', '+02:00']) {
    const d = new Date(`${date}T${hm}:00${off}`);
    const back = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    if (back === hm) return `${date}T${hm}:00${off}`;
  }
  return die(`השעה ${hm} לא קיימת בתאריך ${date}`);
}
const nextDay = new Date(noon.getTime() + 864e5).toISOString().slice(0, 10);
const start = iso(c.date, T.reception);
const end = iso(T.end <= T.reception ? nextDay : c.date, T.end);

function spokenTime(hm) {
  const H = ['שתים עשרה', 'אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע', 'עשר', 'אחת עשרה'];
  const MIN = { 0: '', 5: ' וחמישה', 10: ' ועשרה', 15: ' ורבע', 20: ' ועשרים', 30: ' וחצי', 40: ' וארבעים', 50: ' וחמישים' };
  const [h, m] = hm.split(':').map(Number);
  if (m === 45) return `רבע ל${H[(h + 1) % 12]}${h < 11 ? ' בבוקר' : h < 17 ? ' אחר הצהריים' : ' בערב'}`;
  if (!(m in MIN)) return hm;
  return `${H[h % 12]}${MIN[m]}${h < 12 ? ' בבוקר' : h < 18 ? ' אחר הצהריים' : ' בערב'}`;
}
const V = { name: need(c.venue?.name, 'venue.name'), address: need(c.venue?.address, 'venue.address'), city: need(c.venue?.city, 'venue.city') };
const venueLine = `${V.name}, ${V.address}, ${V.city}`;
const timesSpoken = `קבלת הפנים ב${spokenTime(T.reception)}, והחופה ב${spokenTime(T.chuppah)}`;
const inv = c.invitation ?? {};
const site = c.site ?? {};
const siteUrl = (site.url || '').replace(/\/+$/, '');
if (siteUrl && !/^https:\/\//.test(siteUrl)) die('site.url חייב להתחיל ב-https://');
if (site.rsvpUrl && !/^https:\/\/script\.google\.com\/.+\/exec$/.test(site.rsvpUrl)) die('site.rsvpUrl חייב להיות כתובת Apps Script שמסתיימת ב-/exec');

// ---------- עזרי החלפה ----------
class Doc {
  constructor(file) { this.file = file; this.t = fs.readFileSync(file, 'utf8'); }
  sub(a, b, n = 1) {
    const found = this.t.split(a).length - 1;
    if (found !== n) die(`${path.relative(out, this.file)}: ציפיתי ל-${n} מופעים ומצאתי ${found}: ${a.slice(0, 70)}`);
    this.t = this.t.split(a).join(b); return this;
  }
  re(r, b) {
    const m = this.t.match(new RegExp(r.source, r.flags.replace('g', '') + 'g')) || [];
    if (m.length !== 1) die(`${path.relative(out, this.file)}: ציפיתי להתאמה אחת ומצאתי ${m.length}: ${r}`);
    this.t = this.t.replace(r, () => b); return this;
  }
  save() { fs.writeFileSync(this.file, this.t); }
}
// רק קבצים שנמצאים ב-git נכנסים לעותק (בלי node_modules, סודות מקומיים וכו')
function copyTracked(src, dst, skip) {
  const files = execFileSync('git', ['-C', src, 'ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const f of files) {
    if (skip.some((s) => f === s || f.startsWith(s + '/'))) continue;
    fs.mkdirSync(path.dirname(path.join(dst, f)), { recursive: true });
    fs.copyFileSync(path.join(src, f), path.join(dst, f));
  }
}

// ---------- האתר ----------
const sdir = path.join(out, `${need(c.slug, 'slug')}-site`);
copyTracked(siteSrc, sdir, ['README.md', 'docs', 'tools', 'assets']);
fs.mkdirSync(path.join(sdir, 'assets'));
const h = new Doc(path.join(sdir, 'index.html'));
h.re(/<title>.*<\/title>/, `<title>${esc(short)} · החתונה</title>`)
  .re(/<meta name="description" content=".*">/, `<meta name="description" content="${esc(`${short} מתחתנים · ${weekday}, ${dots} · ${V.name}, ${V.city}`)}">`)
  .re(/<meta property="og:title" content=".*">/, `<meta property="og:title" content="${esc(latin)} · The Wedding Day">`)
  .re(/<meta property="og:description" content=".*">/, `<meta property="og:description" content="${esc(`${weekday} | ${hebrewDate} · ${dots} · ${V.name}, ${V.city}`)}">`)
  .re(/<meta property="og:image" content=".*">/, `<meta property="og:image" content="${esc(siteUrl ? siteUrl + '/assets/og.jpg' : 'assets/og.jpg')}">`)
  .re(/<meta property="og:url" content=".*">\n/, siteUrl ? `<meta property="og:url" content="${esc(siteUrl)}/">\n` : '')
  .sub('Ido &amp; Tair', esc(latin), 3)
  .sub('<div class="date">28 . 06 . 2027</div>', `<div class="date">${D} . ${M} . ${Y}</div>`)
  .re(/<div class="bsd">.*<\/div>/, inv.bsd === false ? '' : '<div class="bsd">בס״ד</div>')
  .re(/<div class="blessing">.*<\/div>/, inv.blessing ? `<div class="blessing">${esc(inv.blessing)}</div>` : '')
  .re(/<div class="invite">.*<\/div>/, `<div class="invite">${esc(need(inv.text, 'invitation.text'))}</div>`)
  .re(/<div class="heb-date">.*<\/div>/, `<div class="heb-date">${esc(`${weekday} | ${hebrewDate}`)}</div>`)
  .re(/<div class="big-date">.*<\/div>/, `<div class="big-date">${dots}</div>`)
  .re(/<div class="venue">.*<\/div>/, `<div class="venue">״${esc(V.name)}״</div>`)
  .re(/<div class="addr">.*<\/div>/, `<div class="addr">${esc(`${V.address}, ${V.city}`)}</div>`)
  .sub('<b>19:30</b>', `<b>${T.reception}</b>`).sub('<b>20:30</b>', `<b>${T.chuppah}</b>`)
  .re(/<div class="closing">.*<\/div>/, inv.closing ? `<div class="closing">${esc(inv.closing)}</div>` : '')
  .re(/<div class="parents">[\s\S]*?\n {6}<\/div>/, (inv.parents ?? []).length
    ? `<div class="parents">\n${inv.parents.map((p) => `        <div><b>${esc(p.title)}</b>${esc(p.names)}</div>`).join('\n')}\n      </div>` : '')
  .sub('alt="עידו ותאיר"', `alt="${esc(short)}"`, 2)
  .sub('alt="ההזמנה לחתונה של עידו ותאיר"', `alt="ההזמנה לחתונה של ${esc(short)}"`)
  .re(/rsvpUrl: ".*",/, `rsvpUrl: ${q(site.rsvpUrl || '')},`)
  .re(/maxGuests: \d+,/, `maxGuests: ${Math.max(1, Number(site.maxGuests) || 2)},`)
  .re(/start: ".*",/, `start: ${q(start)},`).re(/end: +".*",/, `end:   ${q(end)},`)
  .re(/ {2}title: ".*",/, `  title: ${q(`החתונה של ${short}`)},`)
  .re(/ {2}venue: ".*",/, `  venue: ${q(venueLine)},`)
  .re(/wazeQuery: ".*"/, `wazeQuery: ${q(`${V.name} ${V.address} ${V.city}`)}`)
  .sub('קבלת פנים 19:30 | חופה וקידושין 20:30', `קבלת פנים ${T.reception} | חופה וקידושין ${T.chuppah}`)
  .sub('/* fixed Jerusalem background', '/* fixed background')
  .sub('assets/jerusalem-bg.jpg', 'assets/background.jpg');
for (const [k, v] of Object.entries(c.theme ?? {})) {
  if (!/^[a-z-]+$/.test(k) || /[;{}<>]/.test(v)) die(`theme.${k} לא תקין`);
  h.re(new RegExp(`--${k}:[^;]+;`), `--${k}:${v};`);
}

// תמונות. בלי תמונה: האתר נבנה בלי החלק הזה, ואף פעם לא עם תמונה של הזוג הקודם
const img = {};
for (const k of ['couple1', 'couple2', 'background', 'invitation']) {
  const f = c.images?.[k];
  if (!f) { warnings.push(`חסרה תמונה: images.${k}`); continue; }
  img[k] = path.resolve(cfgDir, f);
  if (!fs.existsSync(img[k])) die(`לא נמצא הקובץ ${img[k]}`);
}
const names = { couple1: ['couple-1.jpg', 1200], couple2: ['couple-2.jpg', 1000], background: ['background.jpg', 1600], invitation: ['invitation.jpg', 1400] };
const jobs = Object.entries(img).map(([k, f]) => [f, path.join(sdir, 'assets', names[k][0]), names[k][1], k === 'couple1' ? path.join(sdir, 'assets', 'og.jpg') : '']);
if (jobs.length) execFileSync('python3', ['-I', '-c', `
import json,sys
from PIL import Image, ImageOps
for src,dst,w,og in json.loads(sys.argv[1]):
    im=ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    r=im.copy(); r.thumbnail((w,w*3)); r.save(dst,quality=80,optimize=True,progressive=True)
    if og: ImageOps.fit(im,(1200,630),centering=(.5,.42)).save(og,quality=80)
`, JSON.stringify(jobs)], { stdio: 'inherit' });
if (!img.background) h.sub('url(assets/background.jpg) 62% 85%/cover no-repeat', 'var(--bg)');
if (!img.couple1) h.sub('url(assets/couple-1.jpg) center 40%/cover no-repeat', 'var(--accent-dark)').re(/<meta property="og:image" content=".*">\n/, '');
for (const [k, n] of [['couple1', 1], ['couple2', 2]]) if (!img[k]) h.re(new RegExp(` *<figure><img src="assets/couple-${n}\\.jpg".*</figure>\\n`), '');
if (!img.invitation) h.re(/ *<button class="inv-link".*<\/button>\n/, '').re(/<!-- invitation modal -->[\s\S]*?\n<\/div>\n/, '');
h.save();

new Doc(path.join(sdir, 'api/whatsapp.js'))
  .sub("'רשמנו. תודה ונתראה ב-28.06 בסופיה, באר שבע. אם יש עוד משהו (למשל כמה מנות טבעוניות), כתבו כאן.'",
    sq(`רשמנו. תודה, ונתראה ב-${D}.${M} (${V.name}, ${V.city}). אם יש עוד משהו (למשל כמה מנות טבעוניות), כתבו כאן.`)).save();

// הסקריפט מזהה לבד את הגיליון שהוא מחובר אליו: אין מזהה להחליף, ואי אפשר לכתוב בטעות לגיליון של אירוע אחר
new Doc(path.join(sdir, 'rsvp-apps-script.gs'))
  .re(/\/\/ נמצא בגיליון .*\n/, `// אירוע: החתונה של ${short}. להדביק מתוך גיליון המוזמנים של האירוע: תוספים > Apps Script\n`)
  .re(/\/\/ גיליון "רשימת מוזמנים.*\nconst GUESTS_SPREADSHEET_ID = .*\n/, '')
  .sub('SpreadsheetApp.openById(GUESTS_SPREADSHEET_ID)', 'SpreadsheetApp.getActiveSpreadsheet()').save();

// ---------- מוקד השיחות ----------
let cdir = '';
if (callSrc) {
  cdir = path.join(out, `${c.slug}-call`);
  // בעותק אין Firebase: כניסה עם סיסמת ניהול, והנתונים בגוגל שיטס
  copyTracked(callSrc, cdir, ['README.md', 'PROJECT_DOCUMENTATION.md', 'bun.lock', 'eslint.config.js', 'firebase-applet-config.json',
    'firebase-blueprint.json', 'firestore.rules', 'security_spec.md', 'src/firebase.ts', 'src/App.tsx', 'src/utils', 'server/security.ts',
    ...['AuthGate', 'GuestsView', 'WebhooksView', 'EventSettingsModal', 'TelephonyAlternativesView'].map((n) => `src/components/${n}.tsx`)]);
  fs.cpSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'call-overlay'), cdir, { recursive: true });
  // אימות החתימות של Twilio ושל פרטי השיחה נשאר כמו במקור
  const sec = fs.readFileSync(path.join(callSrc, 'server/security.ts'), 'utf8');
  const mark = '// ---------- Twilio request signature';
  if (sec.split(mark).length !== 2) die('server/security.ts: לא נמצא החלק של אימות Twilio');
  fs.appendFileSync(path.join(cdir, 'server/security.ts'), mark + sec.split(mark)[1]);
  for (const f of ['VoiceSimulatorView', 'SheetsBatchCalls']) new Doc(path.join(cdir, `src/components/${f}.tsx`)).sub("'../firebase.ts'", "'../session.ts'").save();
  new Doc(path.join(cdir, 'src/components/VoiceSimulatorView.tsx'))
    .re(/ {8}<div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">\n {10}<div className="flex items-center justify-between">\n {12}<h3[^>]*>Webhook חתום[\s\S]*?\n {8}<\/div>\n/, '')
    .sub('  CheckCircle2,\n', '').sub('  ShieldCheck,\n', '')
    .sub('  const [webhookInfo, setWebhookInfo] = useState<WebhookDeliveryPayload | null>(null);\n', '')
    .re(/( *setWebhookInfo\(msg\.webhookResult\);\n)/, '').re(/( *setWebhookInfo\(null\);\n)/, '').save();
  new Doc(path.join(cdir, 'src/types.ts')).sub("import type { Timestamp } from 'firebase/firestore';\n\n", '')
    .sub('createdAt?: Timestamp;', 'createdAt?: string;', 4).sub('updatedAt?: Timestamp;', 'updatedAt?: string;', 2).save();
  const pk = JSON.parse(fs.readFileSync(path.join(cdir, 'package.json'), 'utf8'));
  for (const d of ['firebase', '@firebase/eslint-plugin-security-rules', 'eslint', 'motion']) delete pk.dependencies[d];
  for (const d of ['esbuild', 'autoprefixer']) delete pk.devDependencies[d];
  pk.name = `${c.slug}-call`;
  pk.engines = { node: '>=22.18' };
  pk.scripts = { dev: 'tsx server.ts', build: 'vite build', start: 'NODE_ENV=production node server.ts', lint: 'tsc --noEmit' };
  fs.writeFileSync(path.join(cdir, 'package.json'), JSON.stringify(pk, null, 2) + '\n');
  const words = [A.name, A.family, B.name, B.family].filter(Boolean);
  const pron = Object.entries(c.pronunciation ?? {});
  for (const w of words) if (!c.pronunciation?.[w]?.nikud) warnings.push(`אין ניקוד ל"${w}": הסוכן עלול להגות אותו לא נכון`);
  for (const [w] of pron) if (!/^[א-ת'׳ -]+$/.test(w)) die(`pronunciation: "${w}" חייב להיות באותיות עבריות בלי ניקוד`);

  new Doc(path.join(cdir, 'server.ts'))
    .sub("'עידו אוחיון ותאיר דדון'", sq(full)).sub("'28.06.2027'", sq(dots))
    .sub("'סופיה, יצחק סלמה 1, באר שבע'", sq(venueLine))
    .sub("'עידו', 'תאיר', 'אוחיון', 'דדון',", words.map(sq).join(', ') + ',')
    .sub(' וּבְהֶגְיָה מְדֻיֶּקֶת שֶׁל הַשֵּׁמוֹת (עִידוֹ וְתַאִיר — תַּ-אִיר)', '')
    // כניסה, פרטי אירוע, אורחים ויומן
    .sub("import { getCallScript } from './server/callScript.ts';", "import { getCallScript } from './server/callScript.ts';\nimport { joinTranscript, listCalls, logCall } from './server/callLog.ts';\nimport type { CallLogEntry } from './server/callLog.ts';")
    .sub('  authenticate,\n', '  authenticate,\n  login,\n')
    .sub("  app.get('/api/telephony/providers', auth,", `  app.post('/api/login', (req, res) => {
    try {
      const token = login((req.body as { password?: unknown })?.password);
      if (!token) res.status(403).json({ error: 'הסיסמה שגויה' });
      else res.json({ token });
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });
  app.get('/api/event', auth, (_req, res) => {
    res.json(EVENT_DEFAULTS);
  });
  const fromSheet = (load: () => Promise<unknown>): express.RequestHandler => async (_req, res) => {
    try {
      res.json(await load());
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
    }
  };
  app.get('/api/guests', auth, fromSheet(async () => ({ guests: await listGuests() })));
  app.get('/api/call-log', auth, fromSheet(async () => ({ calls: await listCalls() })));

  app.get('/api/telephony/providers', auth,`)
    .sub(`async function saveToSheet(phone: string, result: StructuredRsvpResult) {
  try {`, `// שיחות שזוהו כתא קולי: סגירת השמע אחריהן לא תירשם שוב כ"לא נענה"
const voicemailCalls = new Set<string>();

async function saveToSheet(phone: string, result: StructuredRsvpResult, entry?: CallLogEntry) {
  if (entry) await logCall(entry, result);
  try {`)
    .sub(`    if (ctx && (answeredBy.startsWith('machine') || answeredBy === 'fax')) {
`, `    if (ctx && (answeredBy.startsWith('machine') || answeredBy === 'fax')) {
      voicemailCalls.add(sessionId);
`)
    .sub("        summary: `זוהה תא קולי (${answeredBy}).`,\n      });", "        summary: `זוהה תא קולי (${answeredBy}).`,\n      }, { callId: sessionId, name: ctx.guestName, phone: ctx.phone, provider: 'twilio' });")
    .sub("summary: 'זוהה תא קולי.',\n          });", "summary: 'זוהה תא קולי.',\n          }, sessionId ? { callId: sessionId, name: activeCalls.get(sessionId)?.context.guestName || '', phone: st.phone, provider: 'telnyx' } : undefined);\n          voicemailCalls.add(sessionId);")
    .sub("  const transcript: string[] = [];\n", `  const transcript: string[] = [];
  let answeredAt = 0;
  const logEntry = (): CallLogEntry => ({
    callId: context.sessionId,
    name: context.guestName,
    phone: context.phone,
    provider,
    transcript: joinTranscript(transcript),
    seconds: answeredAt ? (Date.now() - answeredAt) / 1000 : 0,
  });
`)
    .sub('      carrierWs = ws;\n', '      carrierWs = ws;\n      answeredAt = Date.now();\n')
    .sub('      await saveToSheet(context.phone, result);\n      if (rec) {', '      await saveToSheet(context.phone, result, logEntry());\n      if (rec) {')
    .sub('            await saveToSheet(context.phone, result);\n', '            await saveToSheet(context.phone, result, logEntry());\n')
    .sub("            console.error('Post-hangup extraction failed:', err);", `            console.error('Post-hangup extraction failed:', err);
            await logCall(logEntry(), {
              attending: 'no_answer', confirmedCount: 0, amdResult: 'unknown', confidence: 0,
              summary: 'השיחה נותקה ולא ניתן היה לסכם אותה. לבדוק את התמליל.',
            });`)
    .sub(`        bridge.dispose();
        // האורח ניתק`, `        bridge.dispose();
        if (voicemailCalls.delete(context.sessionId)) finished = true;
        // האורח ניתק`)
    .sub(`    const baseUrl = getPublicBaseUrl(reqHost);
    const webhookPayload = {`, `    await logCall({
      callId: context.sessionId, name: context.guestName, phone: context.phone, provider: 'סימולטור',
      transcript: transcriptText, seconds: durationSeconds,
    }, result);

    const baseUrl = getPublicBaseUrl(reqHost);
    const webhookPayload = {`).save();

  new Doc(path.join(cdir, 'server/agentPrompt.ts'))
    // התאמה למילה שלמה, כדי ששם קצר לא יוחלף באמצע מילה אחרת
    .re(/ {2}return text\n(?: {4}\.replace\(.*\)\n?)+;?/, `  return text${pron.map(([w, p]) =>
      `\n    .replace(/(?<![א-ת])([והבל]?)${w}(?![א-ת])/g, ${sq('$1' + need(p.nikud, `pronunciation.${w}.nikud`))})`).join('')};\n`)
    .re(/'קַבָּלַת פָּנִים בְּשֶׁבַע.*'/, sq(timesSpoken))
    .re(/- הגייה: .*? תאריכים/, `- הגייה: ${pron.filter(([, p]) => p.say).map(([, p]) => `${p.nikud} = ${p.say}`).join(', ')}${pron.length ? '. ' : ''}תאריכים`)
    .sub('עידו ותאיר יעדכנו', `${short} יעדכנו`)
    .sub('"28.06.2027" -> "יוֹם שֵׁנִי"', '"DD.MM.YYYY" -> היום בשבוע').save();

  new Doc(path.join(cdir, 'server/callScript.ts'))
    .sub('קבלת הפנים בשבע וחצי בערב, והחופה בשמונה וחצי. ', `${timesSpoken}. `).save();

  const d = new Doc(path.join(cdir, '.env.example'));
  d.re(/# EVENT_COUPLE=.*/, `# EVENT_COUPLE=${q(full)}`).re(/# EVENT_DATE="[^"]*"/, `# EVENT_DATE="${dots}"`)
    .re(/# EVENT_VENUE=.*/, `# EVENT_VENUE=${q(venueLine)}`).re(/# EVENT_TIMES_SPOKEN=.*/, `# EVENT_TIMES_SPOKEN=${q(timesSpoken)}`)
    .re(/# מיילים \(Google\).*\nALLOWED_EMAILS=.*\n# מפתח לקריאות.*\nADMIN_KEY=""/, '# סיסמת הכניסה למוקד, לפחות 16 תווים. ליצירה: openssl rand -base64 24\nADMIN_KEY=""').save();

}

// ---------- הוראות הקמה עם הערכים של האירוע ----------
const tpl = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'SETUP.template.md'), 'utf8');
const vars = { short, full, latin, dots, weekday, hebrewDate, venue: venueLine, venueName: V.name, address: V.address, city: V.city,
  reception: T.reception, chuppah: T.chuppah, slug: c.slug, template: c.whatsappTemplate || 'wedding_rsvp', guestVar: '{{1}}', siteUrl: siteUrl || 'https://<כתובת-האתר>' };
const setup = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? die(`SETUP.template.md: משתנה לא מוכר ${k}`));
fs.writeFileSync(path.join(out, 'SETUP.md'), setup);

// ---------- סריקה: שום פרט מהאירוע המקורי לא נשאר ----------
const mine = plain(JSON.stringify(c));
const OLD = ['עידו', 'תאיר', 'אוחיון', 'דדון', 'עִידוֹ', 'תַּאִיר', 'אוֹחַיוֹן', 'דַּדּוֹן', 'Tair', 'סופיה', 'סלמה', '28.06', '2027-06-28',
  '7s44', '1OtdGZ6wTjv9', 'irebase', 'irestore', 'ALLOWED_EMAILS', 'AKfycb', 'valid-might', '404422521970', '80302138', 'idoo10502'].filter((w) => !mine.includes(plain(w)) && !dots.includes(w));
const leaks = [];
for (const e of fs.readdirSync(out, { recursive: true, withFileTypes: true })) {
  const f = path.join(e.parentPath ?? e.path, e.name);
  if (!e.isFile() || /\.(jpe?g|png|lock)$/i.test(f)) continue;
  fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => OLD.forEach((w) => { if (l.includes(w)) leaks.push(`${path.relative(out, f)}:${i + 1} "${w}"`); }));
}
if (leaks.length) die('נשארו פרטים מהאירוע המקורי בפלט, לא להשתמש בו:\n  ' + leaks.join('\n  '));

console.log(`נוצר: ${out}\n  ${full}\n  ${weekday}, ${dots} (${hebrewDate})\n  ${venueLine}\n  ${timesSpoken}\n  ${start} -> ${end}`);
warnings.forEach((w) => console.log('  לבדוק: ' + w));
