import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { sign, read, api } from './signspeak.js';
import { compare, splitLines } from './facts.js';

const DATA = process.env.DATA_DIR || 'data';
const PUB = new URL('../public/', import.meta.url).pathname;
for (const d of ['notices', 'clips']) fs.mkdirSync(path.join(DATA, d), { recursive: true });

// Limits live here, in code.
const MAX_LINES = 8, MAX_CHARS = 140, MAX_RECORD = 12e6, PER_IP_HOUR = 60;
const MAX_TRIES_TOTAL = Number(process.env.MAX_TRIES_TOTAL || 1400); // one try = one signing + one reading; about $60 of API credit, then live checks stop
const SIGNERS = [{ avatar: 'v2-subject-2' }, { avatar: 'v2-subject-1' }, { avatar: 'v2-subject-3' }];
const READER = 'iris.5.glance';
// Sign-Speak's terms rule out medical emergencies and police use; an avatar is the wrong tool there anyway.
const NOT_FOR = /\b(911|emergency|emergencies|evacuat\w*|active shooter|ambulance|police|arrest\w*|medication|medicine|dosage|dose|surgery|diagnos\w*|overdose|tornado|wildfire)\b/i;

const usageFile = path.join(DATA, 'usage.json');
let used = 0; try { used = JSON.parse(fs.readFileSync(usageFile)).tries; } catch {}
const spend = () => { if (used >= MAX_TRIES_TOTAL) throw Object.assign(new Error('The live demo has used its API credit. The recorded examples still work.'), { http: 429 }); used++; fs.writeFileSync(usageFile, JSON.stringify({ tries: used })); };
const ipHits = new Map();
function limit(ip, n) {
  const now = Date.now(), a = (ipHits.get(ip) || []).filter((t) => now - t < 3600e3);
  if (a.length + n > PER_IP_HOUR) throw Object.assign(new Error('That is a lot of lines for one hour. Please try again later.'), { http: 429 });
  for (let i = 0; i < n; i++) a.push(now); ipHits.set(ip, a);
}

const notices = new Map();
const file = (id) => path.join(DATA, 'notices', id + '.json');
const save = (n) => n.deleted || fs.writeFileSync(file(n.id), JSON.stringify(n));
function load(id) {
  if (!/^[a-z0-9]{4,24}$/.test(id)) return null;
  if (notices.has(id)) return notices.get(id);
  for (const f of [file(id), path.join(PUB, 'examples', id + '.json')]) if (fs.existsSync(f)) {
    const n = JSON.parse(fs.readFileSync(f)); if (!Array.isArray(n.lines)) return null;
    for (const l of n.lines) if (l.state === 'working') l.state = 'held'; // restarted mid-run: never assume a pass
    notices.set(id, n); return n;
  }
  return null;
}
const open = ({ key, ...n }) => n;
const owns = (n, key) => !!n.key && typeof key === 'string' && key.length === n.key.length && timingSafeEqual(Buffer.from(key), Buffer.from(n.key));

// A small queue keeps us inside the API's rate limits.
let running = 0; const waiting = [];
async function slot(fn) { if (running >= 8) await new Promise((r) => waiting.push(r)); running++; try { return await fn(); } finally { running--; waiting.shift()?.(); } }

async function tryLine(n, line, signer) {
  if (n.deleted) return {}; const t = { signer: signer.avatar, step: 'signing' };
  line.tries.push(t);
  await slot(async () => {
    spend();
    const g = await sign(line.text, signer);
    const name = randomBytes(8).toString('hex') + '.mp4';
    const v = await fetch(g.output.url, { signal: AbortSignal.timeout(30000) });
    if (!v.ok) throw new Error('The signed clip could not be downloaded.');
    const bytes = Buffer.from(await v.arrayBuffer());
    if (n.deleted) return;
    fs.writeFileSync(path.join(DATA, 'clips', name), bytes);
    t.clip = '/clips/' + name; t.step = 'reading'; save(n);
    const r = await read({ url: g.output.url }, READER);
    Object.assign(t, { step: 'done', read: r.text, segment: r.segments[0]?.id, ...compare(line.text, r.text) });
  });
  save(n); return t;
}
async function runLine(n, line) {
  for (const s of SIGNERS) {
    if (n.deleted) return;
    try {
      const t = await tryLine(n, line, s);
      if (t.status === 'match') { line.state = 'ready'; line.clip = t.clip; line.by = 'avatar'; save(n); return; }
    } catch (e) { Object.assign(line.tries.at(-1), { step: 'done', status: 'error', error: e.message }); if (e.http === 429) break; }
  }
  line.state = 'held'; save(n);
}

const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
const bad = (m, http = 400) => { throw Object.assign(new Error(m), { http }); };
async function body(req, max = 2e4) {
  const b = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) bad('That is too large.', 413); b.push(c); }
  try { return JSON.parse(Buffer.concat(b)); } catch { bad('Bad request'); }
}
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', mp4: 'video/mp4', webm: 'video/webm', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', vtt: 'text/vtt' };
function sendFile(req, res, f, cache) {
  let st; try { st = fs.statSync(f); } catch { return false; } if (!st.isFile()) return false;
  const h = { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cache };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let a = 0, z = st.size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) z = Math.min(z, +m[2]); } else a = Math.max(0, st.size - +m[2]);
    if (a > z) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return true; }
    h['Content-Range'] = `bytes ${a}-${z}/${st.size}`; }
  h['Content-Length'] = z - a + 1; res.writeHead(h['Content-Range'] ? 206 : 200, h);
  if (req.method === 'HEAD') res.end(); else fs.createReadStream(f, { start: a, end: z }).on('error', () => res.destroy()).pipe(res);
  return true;
}

async function route(req, res) {
  const url = new URL(req.url, 'http://x'), p = url.pathname, ip = req.headers['fly-client-ip'] || req.socket.remoteAddress;
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'");
  let m;
  if (p === '/health') return json(res, 200, { ok: true, tries: used, cap: MAX_TRIES_TOTAL });
  if (p === '/api/notices' && req.method === 'POST') {
    const { text } = await body(req); if (typeof text !== 'string' || !text.trim()) bad('Type a notice first.');
    const lines = splitLines(text);
    if (lines.length > MAX_LINES) bad(`Please keep it to ${MAX_LINES} sentences.`);
    if (lines.some((l) => l.length > MAX_CHARS)) bad(`Please keep each sentence under ${MAX_CHARS} letters. Short sentences sign better.`);
    if (NOT_FOR.test(text)) bad('Readback is for everyday notices. For emergencies, medical or police information, use a qualified Deaf or hearing interpreter.');
    limit(ip, lines.length);
    const n = { id: randomBytes(6).toString('hex'), key: randomBytes(18).toString('base64url'), at: Date.now(), lines: lines.map((text) => ({ text, state: 'working', tries: [] })) };
    notices.set(n.id, n); save(n);
    for (const l of n.lines) runLine(n, l);
    return json(res, 201, n);
  }
  if ((m = /^\/api\/notices\/([a-z0-9]+)$/.exec(p))) {
    const n = load(m[1]); if (!n) bad('This notice does not exist, or it was deleted.', 404);
    if (req.method === 'GET') return json(res, 200, open(n));
    if (req.method === 'DELETE') {
      if (!owns(n, req.headers['x-key'])) bad('Only the person who made this notice can delete it.', 403);
      n.deleted = true;
      for (const l of n.lines) for (const t of l.tries) if (t.clip?.startsWith('/clips/')) fs.rmSync(path.join(DATA, 'clips', path.basename(t.clip)), { force: true });
      fs.rmSync(file(n.id), { force: true }); notices.delete(n.id); return json(res, 200, { ok: true });
    }
  }
  if ((m = /^\/api\/notices\/([a-z0-9]+)\/lines\/(\d+)\/(pull|record)$/.exec(p)) && req.method === 'POST') {
    const n = load(m[1]), line = n?.lines[+m[2]]; if (!line) bad('Line not found', 404);
    if (m[3] === 'pull') {
      // A reader who signs outranks the machine: one report takes the clip down at once.
      if (!n.key) bad('This is a recorded example, so it cannot be changed. On a live notice this takes the clip down.');
      limit(ip, 1);
      if (line.state === 'ready') {
        const t = line.tries.find((x) => x.clip === line.clip);
        line.state = 'pulled'; line.clip = null; save(n);
        if (t?.segment && line.by === 'avatar') api('POST', '/feedback', { segment_id: t.segment, rating: 'bad', comment: 'A reader reported that the avatar signing for this line is wrong.' }, 1).catch((e) => console.error('feedback', e.message));
      }
      return json(res, 200, open(n));
    }
    if (!owns(n, req.headers['x-key'])) bad('Only the person who made this notice can add a recording.', 403);
    if (line.state === 'working') bad('Wait for this line to finish first.', 409);
    const { data, mime, consent } = await body(req, MAX_RECORD * 1.4);
    if (consent !== true) bad('The person in the video must agree first.');
    const type = /^video\/(webm|mp4)/.exec(mime || ''); if (!type || typeof data !== 'string') bad('That recording is not a video.');
    limit(ip, 1);
    const was = { state: line.state }; const t = { signer: 'person', step: 'reading' };
    const name = randomBytes(8).toString('hex') + '.' + type[1];
    spend();
    fs.writeFileSync(path.join(DATA, 'clips', name), Buffer.from(data, 'base64')); t.clip = '/clips/' + name;
    line.tries.push(t); line.state = 'working'; save(n); json(res, 202, open(n));
    try {
      const r = await slot(() => read({ data, mime_type: 'video/' + type[1] }, READER));
      Object.assign(t, { step: 'done', read: r.text, ...compare(line.text, r.text) });
      if (t.status === 'match') { line.state = 'ready'; line.clip = t.clip; line.by = 'person'; } else line.state = was.state === 'ready' ? 'ready' : 'held';
    } catch (e) { Object.assign(t, { step: 'done', status: 'error', error: e.message }); line.state = was.state; }
    return save(n);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed' });
  if ((m = /^\/clips\/([a-f0-9]+\.(?:mp4|webm))$/.exec(p)) && sendFile(req, res, path.join(DATA, 'clips', m[1]), 'private, max-age=3600')) return;
  const f = path.normalize(path.join(PUB, p === '/' || p === '/results' || /^\/n\/[a-z0-9]+$/.test(p) ? 'index.html' : decodeURIComponent(p)));
  if (f.startsWith(PUB) && sendFile(req, res, f, /\.(mp4|svg|png|jpg)$/.test(f) ? 'public, max-age=86400' : 'no-cache')) return;
  json(res, 404, { error: 'Not found' });
}
http.createServer((req, res) => route(req, res).catch((e) => { if (!e.http) console.error(e); if (!res.headersSent) json(res, e.http || 500, { error: e.http ? e.message : 'Something went wrong. Please try again.' }); }))
  .listen(process.env.PORT || 8080, () => console.log('Readback on', process.env.PORT || 8080));
