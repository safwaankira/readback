// Re-signs every clean line that was held, same words, different signer. At most 2 more tries each.
import fs from 'node:fs';
import { sign, read } from '../src/signspeak.js';
import { compare } from '../src/facts.js';
const rows = JSON.parse(fs.readFileSync('bench/raw-iris.5.glance.json')).filter((r) => r.kind === 'clean' && r.status !== 'match');
const TRY = [{ avatar: 'v2-subject-1' }, { avatar: 'v2-subject-3' }];
let n = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (n < rows.length) { const r = rows[n++]; r.tries = [];
  for (const o of TRY) { try { const g = await sign(r.truth, o); const t = await read({ url: g.output.url }); const c = compare(r.truth, t.text); r.tries.push({ ...o, read: t.text, status: c.status }); console.log(c.status, r.truth, '=>', t.text); if (c.status === 'match') break; } catch (e) { r.tries.push({ error: e.message }); } }
  fs.writeFileSync('bench/retry.json', JSON.stringify(rows.slice(0), null, 1)); } }));
