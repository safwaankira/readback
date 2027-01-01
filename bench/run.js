// node --env-file=.env bench/run.js : signs each line and a planted-mistake version, reads both back, checks both against the true line.
import fs from 'node:fs';
import { sign, read } from '../src/signspeak.js';
import { compare } from '../src/facts.js';
const lines = JSON.parse(fs.readFileSync('bench/lines.json'));
const model = process.env.READER || 'iris.5.glance', out = `bench/raw-${model}.json`;
const jobs = lines.flatMap(([t, w], i) => [{ i, kind: 'clean', truth: t, signed: t }, { i, kind: 'planted', truth: t, signed: w }]);
const done = []; let n = 0;
await Promise.all(Array.from({ length: +process.env.CONC || 8 }, async () => {
  while (n < jobs.length) {
    const j = jobs[n++];
    try { const t0 = Date.now(); const g = await sign(j.signed); const t1 = Date.now(); const r = await read({ url: g.output.url }, model);
      Object.assign(j, { read: r.text, confidence: r.confidence, seconds: g.output.duration_sec, signMs: t1 - t0, readMs: Date.now() - t1, ...compare(j.truth, r.text) });
    } catch (e) { j.error = e.message; }
    done.push(j); console.log(j.kind, j.status || j.error, '|', j.signed, '=>', j.read, `${j.signMs}/${j.readMs}`);
    fs.writeFileSync(out, JSON.stringify(done.sort((a, b) => a.i - b.i), null, 1));
  }
}));
