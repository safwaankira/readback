// The product tries up to 3 signers. Does that let planted mistakes through? Signs each planted line with signers 2 and 3.
import fs from 'node:fs';
import { sign, read } from '../src/signspeak.js';
import { compare } from '../src/facts.js';
const lines = JSON.parse(fs.readFileSync('bench/lines.json')), out = [];
const jobs = lines.flatMap(([truth, signed], i) => ['v2-subject-1', 'v2-subject-3'].map((avatar) => ({ i, truth, signed, avatar })));
let n = 0;
await Promise.all(Array.from({ length: 8 }, async () => { while (n < jobs.length) { const j = jobs[n++];
  try { const g = await sign(j.signed, { avatar: j.avatar }); const r = await read({ url: g.output.url }); Object.assign(j, { read: r.text, status: compare(j.truth, r.text).status }); } catch (e) { j.error = e.message; }
  out.push(j); } }));
fs.writeFileSync('bench/planted-retry.json', JSON.stringify(out.sort((a, b) => a.i - b.i), null, 1));
console.log('errors', out.filter((j) => j.error).length, 'got through', out.filter((j) => j.status === 'match'));
