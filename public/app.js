const main = document.querySelector('#main');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k === 'class' ? (e.className = v) : k.startsWith('on') || k in e ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
async function call(path, opt = {}) {
  let r; try { r = await fetch(path, { ...opt, headers: { 'Content-Type': 'application/json', ...opt.headers } }); } catch { throw new Error('No connection. Please try again.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.'); return j;
}
const clip = (src, name, auto) => el('video', { src, muted: true, controls: true, playsInline: true, preload: 'metadata', autoplay: !!auto && !calm, loop: false, 'aria-label': name });
const stamp = (c, t) => el('span', { class: 'stamp ' + c }, t);
const SIGNER = { 'v2-subject-2': 'Signer 1', 'v2-subject-1': 'Signer 2', 'v2-subject-3': 'Signer 3', person: 'Your recording' };

// Say in plain words what changed.
function why(t) {
  if (t.status === 'match') return (t.checks || []).some((c) => c.kind === 'Time' && /[ap]m$/.test(c.want) && !/[ap]m$/.test(c.got)) ? 'The facts came back the same. AM or PM was not read back, so check that yourself.' : 'Every fact came back the same.';
  if (t.status === 'error') return 'This try did not finish. ' + (t.error || '');
  const out = [];
  for (const c of t.checks || []) if (!c.ok) {
    if (c.kind === 'Not') out.push(c.want ? 'The word “not” is missing.' : 'A “not” was added.');
    else if (c.want && c.got) out.push(`${c.kind} changed: ${c.want} → ${c.got}.`);
    else if (c.want) out.push(`${c.kind} missing: ${c.want}.`);
    else out.push(`${c.kind} added: ${c.got}.`);
  }
  const lost = (t.words || []).filter((w) => !w.ok).map((w) => `“${w.word}”`);
  if (lost.length) out.push(`Could not find ${lost.join(', ')}.`);
  return out.join(' ');
}
function tryBox(t, onPlay) {
  const done = t.step === 'done';
  return el('div', { class: 'try ' + (done ? (t.status === 'match' ? 'ok' : 'no') : '') },
    el('p', { class: 'lbl' }, SIGNER[t.signer] || t.signer, done && t.read != null ? ': IRIS 5 read back' : ''),
    done ? [t.read != null && el('p', { class: 'said' }, t.read || '(nothing)'), el('p', { class: 'why' }, why(t))]
      : el('p', {}, t.step === 'signing' ? 'Signing this line…' : 'IRIS 5 is reading the signing…'),
    onPlay && t.clip && el('button', { class: 'play', type: 'button', onclick: () => onPlay(t.clip) }, 'Play this try'));
}
const stateStamp = (l) => l.state === 'ready' ? stamp('ok', l.by === 'person' ? '✓ Facts confirmed: person' : '✓ Facts confirmed') : l.state === 'held' ? stamp('no', '✕ Held') : l.state === 'pulled' ? stamp('no', '✕ Taken down by a reader') : stamp('wait', '… Checking');

function lineCard(l, i, { key, id, refresh } = {}) {
  const box = el('article', { class: 'line', 'aria-label': `Line ${i + 1}` }), vid = el('div', { class: 'vid' });
  const show = (src, auto) => { const v = clip(src, 'ASL signing: ' + l.text, auto); vid.replaceChildren(v); };
  const last = l.tries.at(-1), src = l.clip || [...l.tries].reverse().find((t) => t.clip)?.clip;
  if (src) show(src); else { vid.classList.add('none'); vid.append(last?.error || 'Making the signing…'); }
  box.append(el('div', { class: 'want' }, el('span', {}, l.text), stateStamp(l)), vid,
    el('div', { class: 'info' }, l.tries.map((t) => tryBox(t, (s) => show(s, true))),
      l.state === 'held' && el('p', { style: 'margin:0' }, 'Readers will not see this clip. They see the English line and a clear warning. This is the line to give to a Deaf translator.'),
      key && (l.state === 'held' || l.state === 'pulled') && el('div', { class: 'row' }, el('button', { class: 'btn alt', type: 'button', onclick: () => record(l, i, id, key, refresh) }, 'Record a person signing it'))));
  return box;
}
const summary = (n) => { const r = n.lines.filter((l) => l.state === 'ready').length, w = n.lines.filter((l) => l.state === 'working').length;
  return w ? `Checking ${w} of ${n.lines.length} lines. This takes about 30 to 90 seconds.` : `${r} of ${n.lines.length} lines confirmed. ${n.lines.length - r ? `${n.lines.length - r} held back.` : 'Ready to share.'}`; };

async function record(l, i, id, key, refresh) {
  const v = el('video', { muted: true, playsInline: true, autoplay: true }), msg = el('p', { class: 'msg', role: 'status' });
  const agree = el('input', { type: 'checkbox' }); let stream, rec, chunks = [], blob;
  const go = el('button', { class: 'btn', type: 'button' }, 'Turn on camera'), use = el('button', { class: 'btn', type: 'button', hidden: true }, 'Check this recording');
  const d = el('dialog', { 'aria-label': 'Record a signer' }, el('h2', {}, l.text), el('p', {}, 'A Deaf or hearing signer signs this line. IRIS 5 reads it back with the same check.'), v,
    el('label', { class: 'agree' }, agree, el('span', {}, 'The person in the video agrees that it is sent to Sign-Speak to be read, under its ', el('a', { href: 'https://www.sign-speak.com/legal/customer', target: '_blank', rel: 'noopener' }, 'user agreement'), ' and ', el('a', { href: 'https://www.sign-speak.com/legal/privacy', target: '_blank', rel: 'noopener' }, 'privacy policy'), ', and shown on this notice.')),
    el('div', { class: 'row' }, go, use, el('button', { class: 'btn alt', type: 'button', onclick: () => d.close() }, 'Cancel')), msg);
  d.onclose = () => { stream?.getTracks().forEach((t) => t.stop()); d.remove(); };
  go.onclick = async () => {
    msg.textContent = '';
    try {
      if (rec?.state === 'recording') return rec.stop();
      if (!agree.checked) return (msg.textContent = 'Please tick the box first.');
      if (!stream) { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } }); v.srcObject = stream; go.textContent = 'Start recording'; return; }
      v.srcObject = stream; v.controls = false; chunks = []; use.hidden = true;
      const mime = ['video/mp4', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
      rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1500000 });
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => { blob = new Blob(chunks, { type: mime }); v.srcObject = null; v.src = URL.createObjectURL(blob); v.controls = true; go.textContent = 'Record again'; use.hidden = false; };
      rec.start(); go.textContent = 'Stop recording'; setTimeout(() => rec.state === 'recording' && rec.stop(), 20000);
    } catch { msg.textContent = 'The camera did not start. Please allow the camera for this site.'; }
  };
  use.onclick = async () => {
    use.disabled = true; msg.textContent = 'Sending…';
    const b64 = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
    try { await call(`/api/notices/${id}/lines/${i}/record`, { method: 'POST', headers: { 'X-Key': key }, body: JSON.stringify({ data: b64, mime: blob.type, consent: agree.checked }) }); d.close(); refresh(); }
    catch (e) { msg.textContent = e.message; use.disabled = false; }
  };
  document.body.append(d); d.showModal();
}

function watchNotice(out, id, key) {
  const old = []; let timer;
  const sum = el('p', { class: 'sum', role: 'status' }), list = el('div'), acts = el('div', { class: 'row' }); out.replaceChildren(sum, list, acts);
  const tick = async () => {
    clearTimeout(timer); let n; try { n = await call('/api/notices/' + id); } catch (e) { sum.textContent = e.message; timer = setTimeout(tick, 4000); return; }
    const s = summary(n); if (sum.textContent !== s) sum.textContent = s;
    n.lines.forEach((l, i) => { const j = JSON.stringify(l); if (old[i] === j) return; old[i] = j; const c = lineCard(l, i, { key, id, refresh: tick }); list.children[i] ? list.children[i].replaceWith(c) : list.append(c); });
    if (n.lines.some((l) => l.state === 'working')) timer = setTimeout(tick, 1200);
    else { const link = `${location.origin}/n/${id}`; const copy = el('button', { class: 'btn alt', type: 'button', onclick: async () => { await navigator.clipboard.writeText(link); copy.textContent = 'Link copied'; } }, 'Copy link for readers');
      acts.replaceChildren(el('a', { class: 'btn', href: '/n/' + id, target: '_blank', rel: 'noopener' }, 'See what readers get'), copy,
        key && el('button', { class: 'btn alt', type: 'button', onclick: async () => { await call('/api/notices/' + id, { method: 'DELETE', headers: { 'X-Key': key } }); out.replaceChildren(el('p', { class: 'sum' }, 'Notice and clips deleted.')); } }, 'Delete this notice')); }
  };
  tick();
}

const SAMPLE = 'Swim class starts at 7:30 AM on Monday.\nThe class costs $12.\nDo not bring food.\nPlease wait in Room 8.';
function home() {
  const ta = el('textarea', { id: 'notice', value: SAMPLE, maxLength: 1200, spellcheck: true }), msg = el('p', { class: 'msg', role: 'alert' }), out = el('div', { id: 'result' });
  const btn = el('button', { class: 'btn', type: 'submit' }, 'Sign it and read it back');
  const form = el('form', { onsubmit: async (e) => { e.preventDefault(); msg.textContent = ''; btn.disabled = true; btn.textContent = 'Starting…';
    try { const n = await call('/api/notices', { method: 'POST', body: JSON.stringify({ text: ta.value }) }); watchNotice(out, n.id, n.key); out.scrollIntoView(); }
    catch (x) { msg.textContent = x.message; } btn.disabled = false; btn.textContent = 'Sign it and read it back'; } },
    el('label', { class: 'lbl', htmlFor: 'notice' }, 'Your notice, in English'), ta, el('div', { class: 'row', style: 'margin-top:14px' }, btn), msg);
  const a = clip('/examples/twelve-held.mp4', 'Avatar signer 1 signing: Tickets cost $12', true), b = clip('/examples/twelve-ok.mp4', 'Avatar signer 2 signing: Tickets cost $12');
  a.onended = () => { if (!calm && !a.seen) { a.seen = 1; b.play().catch(() => {}); } };
  main.replaceChildren(
    el('section', { class: 'hero' }, el('div', {}, el('h1', {}, 'The notice said $12. The signing came back as $22.'),
      el('p', {}, 'Offices now use avatars to sign their notices in ASL. Many people who post them cannot sign, so nobody sees the mistake. Except the Deaf person who trusts it.'),
      el('p', {}, el('b', {}, 'Readback reads the signing back with IRIS 5. If a time, number, day or “not” changed, the clip is held.')), el('a', { class: 'btn', href: '#check' }, 'Check a notice')),
      el('div', { class: 'sheet' }, el('p', { class: 'big' }, 'Tickets cost $12.'), el('div', { class: 'pair' },
        el('div', { class: 'card' }, a, el('div', { class: 'in' }, el('span', { class: 'lbl' }, 'Signer 1. Read back:'), el('p', { class: 'said' }, 'Tickets cost ', el('mark', {}, '$22'), '.'), stamp('no', '✕ Held'))),
        el('div', { class: 'card' }, b, el('div', { class: 'in' }, el('span', { class: 'lbl' }, 'Signer 2. Read back:'), el('p', { class: 'said' }, 'Tickets cost ', el('mark', { class: 'ok' }, '$12'), '.'), stamp('ok', '✓ Facts confirmed')))))),
    el('section', { id: 'asl', hidden: true }),
    el('section', { id: 'check' }, el('h2', {}, 'Check your own notice'), el('p', {}, 'This is live. Change the words, or try this one.'),
      el('div', { class: 'check' }, form, el('div', {}, el('h3', { style: 'margin-bottom:12px' }, 'What happens'), el('ol', { class: 'tips' }, el('li', {}, 'An avatar signs each sentence.'), el('li', {}, 'IRIS 5 watches the signing and writes what it sees. It never gets your English.'), el('li', {}, 'Plain code compares the facts. It does not grade how good the ASL is.'), el('li', {}, 'If a line fails, a different avatar signs the same words. Up to 3 tries.'), el('li', {}, 'Still wrong? The clip is held. A person can sign that line instead.')))), ),
    out,
    el('section', { id: 'deaf', style: 'padding-top:10px' }, el('h2', {}, 'Deaf readers get the last word'), el('p', {}, 'The machine check is only the first filter. On every notice, each clip has a “This signing is wrong” button. One report takes that clip down at once and tells Sign-Speak. No account. No form.'), el('a', { class: 'btn alt', href: '/n/sample' }, 'See a reader’s page')));
  fetch('/examples/about.json').then((r) => r.ok && r.json()).then((n) => n && aslIntro(main.querySelector('#asl'), n)).catch(() => {});
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}
function aslIntro(s, n) {
  const ls = n.lines.filter((l) => l.state === 'ready'); if (!ls.length) return; let i = 0;
  const v = clip(ls[0].clip, 'This page explained in ASL'), cap = el('p', { class: 'cap', 'aria-live': 'polite' }), count = el('span', { class: 'lbl' });
  const set = (k, go) => { i = k; if (!v.src.endsWith(ls[k].clip)) v.src = ls[k].clip; cap.textContent = ls[k].text; count.textContent = `${k + 1} of ${ls.length}`; back.disabled = !k; next.disabled = k === ls.length - 1; if (go) v.play(); };
  const back = el('button', { class: 'btn', type: 'button', onclick: () => set(i - 1, true) }, 'Back'), next = el('button', { class: 'btn', type: 'button', onclick: () => set(i + 1, true) }, 'Next');
  v.onended = () => i + 1 < ls.length && set(i + 1, true); set(0);
  s.hidden = false; s.append(el('div', { class: 'asl' }, v, el('div', { style: 'min-width:0' }, el('span', { class: 'lbl' }, 'This page in ASL. Avatar signing, every line passed our own check.'), cap, el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: () => set(0, true) }, 'Play all'), back, next, count))));
}

async function reader(id) {
  document.title = 'Signed notice | Readback';
  let n; try { n = await call('/api/notices/' + id); } catch (e) { return main.replaceChildren(el('h1', {}, e.message), el('p', {}, el('a', { href: '/' }, 'Go to Readback'))); }
  const wrap = el('div', { class: 'reader' }), list = el('div');
  const draw = () => list.replaceChildren(...n.lines.map((l, i) => {
    const msg = el('p', { class: 'msg', role: 'status', style: 'margin:0;min-height:0' });
    return el('article', { class: 'line' }, el('div', { class: 'want' }, l.text),
      l.state === 'ready' ? el('div', { class: 'vid' }, clip(l.clip, 'ASL signing: ' + l.text)) : el('div', { class: 'vid none' }, l.state === 'working' ? 'The signing for this line is still being checked.' : l.state === 'pulled' ? 'A reader said this signing is wrong, so it was taken down. Please use the English above, or ask for an interpreter.' : 'We could not confirm the signing for this line, so we do not show it. Please use the English above, or ask for an interpreter.'),
      l.state === 'ready' && el('div', { class: 'info' }, el('div', { class: 'row', style: 'justify-content:space-between' }, el('span', { class: 'why' }, l.by === 'person' ? 'Signed by a person. Checked by IRIS 5.' : 'Signed by an AI avatar. Checked by IRIS 5.'),
        el('button', { class: 'btn alt', type: 'button', onclick: async () => { if (id === 'sample') { l.state = 'pulled'; draw(); return; } try { n = await call(`/api/notices/${id}/lines/${i}/pull`, { method: 'POST' }); draw(); } catch (e) { msg.textContent = e.message; } } }, 'This signing is wrong')), msg));
  }));
  if (id === 'sample') { const first = JSON.stringify(n), d0 = draw; const reset = el('button', { class: 'btn alt', type: 'button', onclick: () => { n = JSON.parse(first); show(); } }, 'Reset the example'); const note = el('div', { class: 'row', hidden: true, style: 'margin-bottom:16px' }, el('p', { style: 'margin:0;flex:1 1 300px' }, 'This is an example, so only you see this change. On a live notice the clip comes down for everyone, and Sign-Speak is told.'), reset); var show = () => { d0(); note.hidden = !n.lines.some((l) => l.state === 'pulled'); }; list.addEventListener('click', () => (note.hidden = !n.lines.some((l) => l.state === 'pulled'))); wrap.append(note); }
  draw(); wrap.prepend(el('h1', {}, 'Notice in ASL and English'), el('p', {}, id === 'sample' ? 'Recorded examples from real runs.' : 'Play each line. If the signing looks wrong, tell us and it comes down at once.')); wrap.append(list); main.replaceChildren(wrap);
}

async function results() {
  document.title = 'Test results | Readback';
  const d = await (await fetch('/examples/results.json')).json();
  main.replaceChildren(el('section', {}, el('h1', { style: 'font-size:clamp(34px,5vw,56px);margin:16px 0' }, 'How often does it catch a wrong sign?'),
    el('p', {}, 'We wrote 40 everyday notice lines. For each one, an avatar signed the true line and a second line with one planted mistake: a wrong day, price or room, or a missing “not”. IRIS 5 read all 80 clips. The checking code was written before the test. A review later found lines it could have let through, such as “broken” for “working”, so we made it stricter and scored the same 80 readbacks again. The numbers did not change.'),
    el('div', { class: 'nums' }, el('div', {}, el('b', {}, `${d.caught} of 40`), 'planted mistakes were stopped'), el('div', {}, el('b', {}, `${d.first} of 40`), 'true lines were confirmed on the first try'), el('div', {}, el('b', {}, `${d.after} of 40`), 'true lines were confirmed after up to 3 signers')),
    el('p', {}, el('b', {}, 'What this does not prove. '), 'When a true line is held, we cannot tell if the avatar signed it badly or IRIS 5 misread it. So we hold it. The mistake that got through: a planted “Friday” was read as “Monday”, the day in the true line. We then had all three avatars sign every planted mistake, 120 clips. The other 39 were stopped every time. The avatar and the reader come from the same company, so they may share blind spots, and grammar on the face is not checked. AM and PM are often not read back; we say so on the line. Two facts that swap places inside one line can also get through. No Deaf signer has graded these clips yet. That is the next test, and it matters more than this one.'),
    el('div', { class: 'tbl' }, el('table', {}, el('thead', {}, el('tr', {}, ['The notice says', 'The avatar signed', 'IRIS 5 read back', 'Result'].map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, d.rows.map((r) => { const good = r.planted ? r.status !== 'match' : r.status === 'match';
        return el('tr', {}, el('td', {}, r.truth), el('td', {}, r.signed, r.planted ? ' (planted mistake)' : ''), el('td', {}, r.read), el('td', { class: good ? 'r-ok' : 'r-no' }, r.planted ? (good ? 'Stopped' : 'Got through') : good ? 'Confirmed' : 'Held: ' + why(r))); }))))));
}
const p = location.pathname, m = /^\/n\/([a-z0-9]+)$/.exec(p);
m ? reader(m[1]) : p === '/results' ? results() : home();
