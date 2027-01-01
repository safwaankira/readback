// Thin client for the two Sign-Speak jobs Readback needs.
import { randomUUID } from 'node:crypto';
const BASE = 'https://api.sign-speak.com/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function api(method, path, body, tries = 5) {
  const idem = randomUUID();
  for (let n = 0; ; n++) {
    let r;
    try {
      r = await fetch(BASE + path, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60000),
        headers: { Authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'Content-Type': 'application/json', ...(method === 'POST' ? { 'Idempotency-Key': idem } : {}) } });
    } catch (e) { if (n >= tries) throw e; await sleep(800 * 2 ** n); continue; }
    if (r.ok) return r.status === 204 ? null : r.json();
    const j = await r.json().catch(() => ({}));
    const code = j.error?.code || String(r.status);
    if (n < tries && (code === 'rate_limited' || code === 'overloaded' || r.status >= 500)) {
      await sleep(Math.max(1000 * Number(r.headers.get('retry-after') || 0), 800 * 2 ** n)); continue;
    }
    throw Object.assign(new Error(j.error?.message || `HTTP ${r.status}`), { code });
  }
}
async function job(path, body) {
  let j = await api('POST', path, body);
  const t = Date.now();
  while (j.status === 'queued' || j.status === 'in_progress') {
    if (Date.now() - t > 180000) throw new Error('Sign-Speak took longer than 3 minutes');
    await sleep(900); j = await api('GET', `${path}/${j.id}`);
  }
  if (j.status !== 'completed') throw new Error(j.error?.message || j.status);
  return j;
}
export const sign = (text, { model = 'slg.3.md', avatar = 'v2-subject-2' } = {}) => job('/sign/generations', { model, avatar, input: { text } });
export const read = (input, model = 'iris.5.glance') => job('/sign/translations', { model, input });
