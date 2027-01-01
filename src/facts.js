// Plain-code fact checker. No language model decides whether a line passes.
// Given the notice line and what IRIS 5 read back, list which facts survived.
const UNITS = { zero:0, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19 };
const TENS = { twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };
const ORD = { first:1, second:2, third:3, fourth:4, fifth:5, sixth:6, seventh:7, eighth:8, ninth:9, tenth:10 };
const DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const STOP = new Set(('a an the is are was were be been being am i you your yours we our us they them their it its this that these those there here to of in on at by for from with and or but so if as than then do does did done have has had will would can could should must may might shall please just also very into onto up out off over about all any each every some more most other between during while when where which who what how own same too now new ones get gets got not no never cannot without dont number oclock pm need needs want make sure there\'s let lets').split(' '));
const SYN = [
  ['close','shut','clos'], ['start','begin','began'], ['elevator','lift'], ['move','relocat','chang','switch'],
  ['trash','garbage','rubbish','waste'], ['child','children','kid'], ['bring','carry','tak'], ['meet','meeting'], ['apartment','unit','flat'],
  ['repair','fix','mainten'], ['enter','entrance','entry'], ['arrive','come','show'], ['bus','shuttle'], ['staff','employee','worker'],
  ['begin','start'], ['end','finish','stop','over'], ['store','shop'], ['speak','talk'], ['phone','call','telephone'], ['stair','stairs','staircase','stairway'],
  ['class','cours'], ['until','till'], ['street','road'], ['photo','pictur'], ['pick','collect'], ['floor','level'], ['return','back'],
];
const NEG = /\b(not|no|never|cannot|without|none|nothing)\b|n't\b|\bcan ?not\b/i;

function normalise(s) {
  return s.toLowerCase().replace(/[’`]/g, "'").replace(/\b([ap])\.?\s?m\b\.?/g, '$1m').replace(/(\d),(\d{3})\b/g, '$1$2');
}

function wordsToDigits(s) {
  s = s.replace(/(?<!\b(?:no|any|every|some|this|that|the|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-])\bone\b(?!\s+of\b)/g, '1');
  const w = s.split(/(\s+|-)/), out = [];
  for (let i = 0; i < w.length; i++) {
    const bare = w[i].replace(/[^a-z]/g, ''), tail = w[i].slice(bare.length);
    if (bare in TENS) {
      const nx = (w[i + 2] || '').replace(/[^a-z]/g, '');
      const u = nx === 'one' ? 1 : UNITS[nx];
      if (!tail && u > 0 && u < 10) { out.push(String(TENS[bare] + u) + w[i + 2].slice(nx.length)); i += 2; continue; }
      out.push(TENS[bare] + tail);
    } else if (bare in UNITS) out.push(UNITS[bare] + tail);
    else if (bare in ORD && bare !== 'second') out.push(ORD[bare] + tail);
    else out.push(w[i]);
  }
  return out.join('').replace(/\b(\d+)(st|nd|rd|th)\b/g, '$1');
}

export function facts(text) {
  let s = wordsToDigits(normalise(text));
  const f = { time: [], day: [], date: [], money: [], number: [], not: NEG.test(normalise(text)) };
  const eat = (re, fn) => { s = s.replace(re, (...m) => { const r = fn(...m); return r === false ? m[0] : ' '; }); };
  eat(/\bnoon\b/g, () => { f.time.push('12:00 pm'); });
  eat(/\bmidnight\b/g, () => { f.time.push('12:00 am'); });
  // "from 9 to 5 pm": the first hour has no am/pm, so it is compared by hour only.
  eat(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|o'?clock)/g, (_, h, m, x) => { f.time.push(`${+h}:${m || '00'}${/^[ap]m$/.test(x) ? ' ' + x : ''}`); });
  eat(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => { f.time.push(`${+h}:${m}`); });
  eat(/\$\s?(\d+(?:\.\d+)?)|\b(\d+(?:\.\d+)?)\s*(?:dollars?|bucks)\b/g, (_, a, b) => { f.money.push('$' + Number(a || b)); });
  for (const d of DAYS) eat(new RegExp(`\\b${d}s?\\b`, 'g'), () => { f.day.push(d); });
  MONTHS.forEach((m) => {
    eat(new RegExp(`\\b${m}\\s+(\\d{1,2})\\b`, 'g'), (_, d) => { f.date.push(`${m} ${+d}`); });
    if (m !== 'may' && m !== 'march') eat(new RegExp(`\\b${m}\\b`, 'g'), () => { f.date.push(m); });
  });
  eat(/\b\d+(?:\.\d+)?\b(?:\s+\d\b)*/g, (m) => { f.number.push(/^\d(\s+\d)+$/.test(m.trim()) ? m.replace(/\s/g, '') : m.trim()); });
  f.words = [...new Set(s.replace(/'s\b/g, '').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))];
  return f;
}

const stem = (w) => w.replace(/(ing|ern|ed|es|s|ly|e)$/, '');
function sameWord(a, b) {
  const x = stem(a), y = stem(b);
  if (x === y) return true;
  if (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x))) return true;
  return SYN.some((g) => g.some((k) => stem(k) === x) && g.some((k) => stem(k) === y));
}
const timeEq = (a, b) => {
  if (a === b) return true;
  const [ha, xa] = a.split(' '), [hb, xb] = b.split(' ');
  return ha === hb && (!xa || !xb);
};
const LABEL = { time: 'Time', day: 'Day', date: 'Date', money: 'Price', number: 'Number' };

// status: "match" (every fact survived), "changed" (a hard fact is missing, different or new), "unclear" (a key word is gone).
export function compare(original, readback) {
  const a = facts(original), b = facts(readback || '');
  const checks = [];
  for (const k of ['time', 'day', 'date', 'money', 'number']) {
    const eq = k === 'time' ? timeEq : (x, y) => x === y;
    const left = [...b[k]];
    for (const v of a[k]) {
      let i = left.findIndex((u) => eq(v, u));
      // A bare hour can come back as a plain number, and a room number can look like a time.
      if (i < 0 && k === 'number' && b.time.some((t) => t.split(':')[0] === v)) { checks.push({ kind: LABEL[k], want: v, got: v, ok: true }); continue; }
      if (i >= 0) { checks.push({ kind: LABEL[k], want: v, got: left[i], ok: true }); left.splice(i, 1); }
      else { checks.push({ kind: LABEL[k], want: v, got: left.length ? left.shift() : null, ok: false }); }
    }
    for (const u of left) if (!a[k].some((v) => eq(v, u))) checks.push({ kind: LABEL[k], want: null, got: u, ok: false });
  }
  if (a.not || b.not) checks.push({ kind: 'Not', want: a.not ? 'not' : null, got: b.not ? 'not' : null, ok: a.not === b.not });
  const words = a.words.map((w) => ({ word: w, ok: b.words.some((u) => sameWord(w, u)) }));
  const hard = checks.every((c) => c.ok);
  const soft = words.every((w) => w.ok);
  return { status: !hard ? 'changed' : soft ? 'match' : 'unclear', checks, words };
}

export function splitLines(text) {
  return text.replace(/\r/g, '').replace(/\b([ap])\.m\./gi, '$1m').split(/\n+|(?<=[.!?])\s+(?=[A-Z0-9"“])/).map((s) => s.trim()).filter(Boolean);
}
