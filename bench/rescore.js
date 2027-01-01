// Scores the stored readbacks with the current checker and writes the table for /results. No API calls.
import fs from 'node:fs';
import { compare } from '../src/facts.js';
const raw = JSON.parse(fs.readFileSync('bench/raw-iris.5.glance.json')), retry = JSON.parse(fs.readFileSync('bench/retry.json'));
let diffs = 0;
const rows = raw.map((r) => { const c = compare(r.truth, r.read); if (c.status !== r.status) { diffs++; console.log('changed', r.truth, '=>', r.read, r.status, '->', c.status); } return { truth: r.truth, signed: r.signed, planted: r.kind === 'planted', read: r.read, ...c }; });
const ok = (r) => r.status === 'match', clean = rows.filter((r) => !r.planted);
const first = clean.filter(ok).length;
const saved = retry.filter((r) => r.tries.some((t) => t.read != null && compare(r.truth, t.read).status === 'match')).length;
const out = { caught: rows.filter((r) => r.planted && !ok(r)).length, first, after: first + saved, rows };
fs.writeFileSync('public/examples/results.json', JSON.stringify(out));
console.log({ caught: out.caught, first, after: out.after, diffs });
