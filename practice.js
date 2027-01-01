/* Practice zone + level test. Works for students (saved with their class account)
   and for visitors (saved in their browser). */
import { SETS, LEVELS, LEVEL_INFO, ALLWORDS, TEST } from './content.js?v=50';
import { ic } from './icons.js?v=50';
import { initKids } from './kids.js?v=50';
import { face, moodFor, cheer, sfx, muted, setMuted, confetti, levelHTML } from './fun.js?v=50';

/* ---------- speech ----------
   Every practice word and sentence is a recording in audio/a, made by tools/record.py.
   The file name is a hash of the text. Any other text (a teacher's own listening question) is read by the phone's voice. */
let voice = null, queue = [], ended = null; // ended: what to do when everything has been said
/* slow is true for the turtle button, or 'kid': slower recordings in audio/k with long pauses, for the ABC pages */
const synth = window.speechSynthesis;
const clip = (t, kid) => { let x = 0x811c9dc5; for (const b of new TextEncoder().encode(String(t).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase())) x = Math.imul(x ^ b, 0x01000193) >>> 0; return `audio/${kid ? 'k' : 'a'}/${x.toString(16).padStart(8, '0')}.mp3`; };
const player = typeof Audio === 'undefined' ? null : new Audio(); // one player for everything: phones allow it to play after the first tap
const missing = new Set();
const good = v => (/natural|premium|enhanced|neural|siri/i.test(v.name) ? 4 : /google/i.test(v.name) ? 3 : 0) + (/en[-_]US/i.test(v.lang) ? 1.5 : /en[-_]GB/i.test(v.lang) ? 1 : 0) - (/espeak|compact|eloquence/i.test(v.name + v.voiceURI) ? 3 : 0);
function pickVoice(){ voice = synth ? synth.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang)).sort((a, b) => good(b) - good(a))[0] || null : null; }
if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }
export const canSpeak = () => { if (synth && !voice) pickVoice(); return !!voice; }; // can the phone read any text?
function phoneSays(text, slow){
  if (!synth) return;
  try {
    if (!voice) pickVoice();
    const u = new SpeechSynthesisUtterance(String(text).replace(/_{3,}/g, ' ... '));
    u.lang = voice?.lang || 'en-GB'; if (voice) u.voice = voice;
    u.rate = slow === 'kid' ? 0.6 : slow ? 0.7 : 0.95; u.onend = () => next(slow); synth.speak(u);
  } catch(e){}
}
function next(slow){
  const t = queue.shift(), kid = slow === 'kid'; if (!t) { const f = ended; ended = null; f?.(); return; } const src = clip(t, kid);
  if (!player || missing.has(src)) return phoneSays(t, slow);
  const q = queue; player.onended = () => { if (q.length || ended) setTimeout(() => { if (q === queue) next(slow); }, q.length ? (kid ? 750 : 280) : 0); };
  player.onerror = () => { player.onerror = null; if (navigator.onLine !== false) missing.add(src); phoneSays(t, slow); };
  player.src = src; player.defaultPlaybackRate = player.playbackRate = slow && !kid ? 0.72 : 1; player.preservesPitch = true;
  player.play().catch(() => {}); // the phone may block sound before the first tap; the button still works
}
/* "word|sentence" plays the word, then the sentence */
export function speak(text, slow, done = null){
  if (!text) return false;
  try { synth?.cancel(); } catch(e){}
  if (player) { player.onerror = null; player.pause(); } ended = done;
  queue = String(text).split('|').map(x => x.trim()).filter(Boolean); next(slow); return true;
}
export const sayBtns = text => `<span class="says"><button type="button" class="sayb" data-say="${attr(text)}" aria-label="Listen">${ic('volume-2', 22)}</button><button type="button" class="sayb slow" data-say="${attr(text)}" data-slow="1" aria-label="Listen slowly">${ic('turtle', 22)}</button></span>`;
document.addEventListener('click', e => { const b = e.target.closest?.('[data-say]'); if (!b) return; e.preventDefault(); e.stopPropagation(); speak(b.dataset.say, b.closest('.kz') ? 'kid' : b.dataset.slow); });

/* ---------- helpers ---------- */
export const attr = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[.,!?;:"“”]/g, '').replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim();
/* a kinder comparison for whole sentences: short and long forms, digits, American spelling */
const NUM = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const US = {color:'colour', favorite:'favourite', neighbor:'neighbour', center:'centre', theater:'theatre', gray:'grey', traveling:'travelling', jewelry:'jewellery', mom:'mum', labor:'labour', behavior:'behaviour'};
export const loose = s => norm(s).replace(/\bcan't\b|\bcannot\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not').replace(/\b(i|you|he|she|we|they)'d like\b/g, '$1 would like').replace(/'ll\b/g, ' will').replace(/'ve\b/g, ' have').replace(/'re\b/g, ' are').replace(/\bi'm\b/g, 'i am').replace(/\blet's\b/g, 'let us').split(' ').map(w => /^\d+$/.test(w) && NUM[w] || US[w] || w).join(' ').replace(/\s+/g, ' ').trim();
/* join two practice records (before and after joining a class) */
export function mergeP(a, b){
  if (!a || !b) return a || b; const o = {...a, ...b, days: {...a.days}, box: {...a.box}, fix: {...a.fix}};
  for (const d in b.days || {}) o.days[d] = (o.days[d] || 0) + b.days[d];
  for (const k in b.box || {}) if (!o.box[k] || b.box[k][0] > o.box[k][0]) o.box[k] = b.box[k];
  for (const k in b.fix || {}) o.fix[k] = Math.max(o.fix[k] || 0, b.fix[k]);
  o.bd = {...a.bd, ...b.bd}; o.hi = {...a.hi, ...b.hi}; o.win = Math.max(a.win || 0, b.win || 0); o.bs = Math.max(a.bs || 0, b.bs || 0); const race = Math.max(a.best?.race || 0, b.best?.race || 0); if (race) o.best = {race};
  if (a.abc || b.abc) { const x = a.abc || {}, y = b.abc || {}, top = (m, n) => { const r = {...m}; for (const k in n || {}) r[k] = Math.max(r[k] || 0, n[k]); return r; }; o.abc = {l: top(x.l, y.l), w: top(x.w, y.w), s: (x.s || 0) + (y.s || 0), t: y.t || x.t || null}; }
  for (const k of ['bd', 'hi', 'win', 'bs']) if (!o[k] || (typeof o[k] === 'object' && !Object.keys(o[k]).length)) delete o[k];
  o.xp = (a.xp || 0) + (b.xp || 0); return o;
}
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const STEP = [0, 1, 3, 7, 16, 40], GOAL = 30;
const blankP = () => ({xp: 0, days: {}, box: {}, fix: {}});
export function streakOf(p){
  const d = p?.days || {}; let n = 0, i = d[day()] ? 0 : -1;
  while (d[day(i)]) { n++; i--; }
  return n;
}
export const xpToday = p => (p?.days || {})[day()] || 0;
export const xpWeek = p => Array.from({length: 7}, (_, i) => (p?.days || {})[day(-i)] || 0).reduce((a, b) => a + b, 0);
export const wordsKnown = p => Object.values(p?.box || {}).filter(b => b[0] >= 3).length;

/* sentence tiles, also used inside class tasks and homework */
export function tilesHTML(sentence, value, id){
  const words = Array.isArray(sentence) ? [...sentence] : String(sentence).trim().split(/\s+/); sentence = words.join(' ');
  let seed = 7; for (const c of sentence) seed = (seed * 31 + c.charCodeAt(0)) % 9973;
  let bank = words.map((w, i) => ({w, i})), rnd = () => (seed = (seed * 137 + 71) % 9973) / 9973;
  for (let i = bank.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bank[i], bank[j]] = [bank[j], bank[i]]; }
  if (words.length > 2 && bank.every((b, i) => b.w === words[i])) bank.push(bank.shift());
  const line = [];
  for (const w of String(value || '').trim().split(/\s+/).filter(Boolean)) { const k = bank.findIndex(b => b.w === w && !line.includes(b)); if (k >= 0) line.push(bank[k]); }
  const tok = b => `<button type="button" class="tok">${attr(b.w)}</button>`;
  return `<div class="ord"><input type="hidden" ${id ? `id="${id}"` : ''} value="${attr(line.map(b => b.w).join(' '))}"><div class="ord-line" aria-label="Your sentence">${line.map(tok).join('')}</div><div class="ord-bank" aria-label="Words">${bank.filter(b => !line.includes(b)).map(tok).join('')}</div></div>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest?.('.tok'); if (!t || t.disabled) return;
  const o = t.closest('.ord'), line = o.querySelector('.ord-line'), bank = o.querySelector('.ord-bank'), inp = o.querySelector('input');
  (t.parentElement === line ? bank : line).append(t); t.focus();
  inp.value = [...line.children].map(x => x.textContent).join(o.dataset.sep || ' ');
  inp.dispatchEvent(new Event('input', {bubbles: true}));
});

/* ---------- the zone ---------- */
export function initPractice(ctx){
  const { root, view, loadP, saveP, mistakes, tg, studentName } = ctx;
  let lvl = null, timer = null;
  const P = () => ({...blankP(), ...(loadP() || {})});
  const level = () => { if (lvl) return lvl; const p = P(); return LEVELS.includes(p.lv) ? p.lv : 'A1'; };
  function award(xp, more){
    const p = P(), d = day(); p.xp = (p.xp || 0) + xp; p.days = {...p.days, [d]: ((p.days || {})[d] || 0) + xp};
    const keep = Object.keys(p.days).sort().slice(-90); p.days = Object.fromEntries(keep.map(k => [k, p.days[k]]));
    if (more) more(p); saveP(p);
  }
  /* a word gets one step stronger at most once a day; a mistake takes one step back */
  function mark(p, key, ok, top = 5){ const b = (p.box || {})[key] || [0, '']; if (ok && (b[1] > day() || b[0] >= top)) return; const n = ok ? b[0] + 1 : Math.max(0, b[0] - 1); p.box = {...p.box, [key]: [n, ok ? day(STEP[n]) : day()]}; }
  const due = p => ALLWORDS.filter(w => { const b = p.box[w.key]; return b && b[1] <= day(); });
  const openMistakes = p => mistakes().filter(m => ((p.fix || {})[m.id] || 0) < 2);

  /* Russian help for beginner words. It can be switched off. */
  const ruOn = () => { try { return localStorage.getItem('ru') !== '0'; } catch(e){ return true; } };
  const ru = w => ruOn() ? w.ru || '' : '', mean = w => ru(w) ? `<span lang="ru">${attr(ru(w))}</span>` : attr(w.m), both = w => ru(w) ? `<span lang="ru">${attr(ru(w))}</span><small class="en2">${attr(w.m)}</small>` : attr(w.m);
  function hub(){
    const p = P(), L = level(), t = xpToday(p), s = streakOf(p), d = due(p).length, mk = openMistakes(p).length;
    const pct = Math.min(100, t / GOAL * 100);
    root.innerHTML = `<main class="pz">
      <section class="pz-top"><div class="ring" style="--p:${pct}" role="img" aria-label="${t} of ${GOAL} points today"><b>${t}</b><small>${t >= GOAL ? 'points today' : `of ${GOAL} today`}</small></div>
        <div class="grow"><h1>Practice</h1>
          <p class="pz-stats"><span>${ic('flame', 18)} <b>${s}</b> day${s === 1 ? '' : 's'} in a row</span><span>${ic('star', 18)} <b>${p.xp || 0}</b> points</span><span>${ic('check', 18)} <b>${wordsKnown(p)}</b> words learned</span></p>
          <a class="btn red" href="#p-daily">${ic('play', 18)} Start today's mix</a>
          <p class="hint">${d ? `${d} word${d === 1 ? '' : 's'} to review` : 'Ten quick questions'}${mk ? ` and ${mk} mistake${mk === 1 ? '' : 's'} to fix` : ''}</p></div></section>
      ${levelHTML(p.xp)}
      ${mk ? `<a class="pz-fix" href="#p-fix">${ic('wrench', 24)}<span class="grow"><b>Fix your mistakes</b><br>${mk} question${mk === 1 ? '' : 's'} you got wrong in class or homework. Get each one right twice.</span><span class="btn">Fix them</span></a>` : ''}
      <a class="kdoor" href="#p-abc"><span class="kabc" aria-hidden="true"><i>A</i><i>B</i><i>C</i></span><span class="grow"><b>ABC and animals</b><span>For young children who are new to English. No reading needed.</span>${ruOn() ? '<span lang="ru">Для детей, которые только начинают</span>' : ''}</span><span class="kzo" aria-hidden="true">🐻🐱🐶</span></a>
      <div class="bar"><h2 class="grow">Games</h2><button class="ghost sm" id="snd">${ic(muted() ? 'volume-x' : 'volume-2', 18)} Sound ${muted() ? 'off' : 'on'}</button></div>
      <div class="gms"><a class="gm g1" href="#p-race"><span aria-hidden="true">⚡</span><b>Word race</b><span class="hint">As many as you can in 60 seconds${p.best?.race ? `. Your best: ${p.best.race}` : ''}</span></a><a class="gm g2" href="#p-memory"><span aria-hidden="true">🃏</span><b>Memory</b><span class="hint">Turn the cards and find the pairs</span></a></div>
      <div class="bar"><h2 class="grow">Words and sentences</h2><div class="lvls" role="group" aria-label="Level">${LEVELS.map(l => `<button data-l="${l}" ${l === L ? 'aria-pressed="true"' : 'aria-pressed="false"'}>${l}</button>`).join('')}</div></div>${L === 'A1' ? `<p><button class="ghost sm" id="ruB" aria-pressed="${ruOn()}">Русский перевод: ${ruOn() ? 'да' : 'нет'}</button></p>` : ''}
      <div class="sets">${SETS[L].map(x => { const k = x.words.filter(w => (p.box[w.key] || [0])[0] >= 3).length, seen = x.words.filter(w => p.box[w.key]).length;
        const pr = x.words.reduce((a, w) => a + Math.min(3, (p.box[w.key] || [0])[0]), 0); return `<a class="set" href="#p-${L}-${x.id}"><span class="set-pic" aria-hidden="true">${x.words.slice(0, 3).map(w => w.e).filter(Boolean).join('') || attr(x.words[0].w)}</span><b>${attr(x.title)}</b><span class="prog"><b style="width:${pr / 30 * 100}%"></b></span><span class="hint">${k === 10 ? 'All 10 learned' : k ? `${k} of 10 learned` : seen ? `${seen} of 10 started` : '10 words'}</span></a>`; }).join('')}</div>
      <p class="hint">A word is learned when you get it right on three different days.</p>
      <p class="hint">Not sure which level is yours? <a href="#level">Take the level test</a></p>
    </main>`;
    root.querySelector('#snd').onclick = () => { setMuted(!muted()); sfx('ok'); hub(); };
    root.querySelector('#ruB')?.addEventListener('click', () => { try { localStorage.setItem('ru', ruOn() ? '0' : '1'); } catch(e){} hub(); });
    root.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { lvl = b.dataset.l; const q = P(); q.lv = lvl; saveP(q); hub(); });
  }

  const kids = initKids({root, P, saveP, award, speak, shuffle, attr, ruOn, today: () => day()});
  const findSet = v => { const [, l, id, mode] = v.split('-'); const s = (SETS[l] || []).find(x => x.id === id); return s ? {s, mode} : null; };
  function setPage(s){
    const p = P(), base = `#p-${s.level}-${s.id}`, sp = true;
    const G = [['cards','layers','Flashcards','Learn the words first'],['match','puzzle','Match','Words and meanings, against the clock'],['memory','copy','Memory','Turn the cards and find the pairs'],['choose','target','Choose','Pick the right word'],['spell','spell-check','Spell it', sp ? 'Listen and type the word' : 'Read the meaning, type the word'],['build','shuffle','Build the sentence','Put the words in order'], ...(sp ? [['listen','headphones','Listen and write','Write the sentence you hear']] : [])];
    root.innerHTML = `<main class="pz"><p><a href="#practice">← Practice</a></p><h1>${attr(s.title)} <span class="lv">${s.level}</span></h1>
      <div class="modes">${G.map(([m, i, t, d]) => `<a class="mode" href="${base}-${m}">${ic(i, 26)}<b>${t}</b><span class="hint">${d}</span></a>`).join('')}</div>
      <h2>The words</h2><ul class="wl">${s.words.map(w => { const b = (p.box[w.key] || [0])[0]; return `<li>${w.e ? `<span class="we" aria-hidden="true">${w.e}</span>` : ''}<div class="grow"><b>${attr(w.w)}</b> <span class="hint">${mean(w)}</span><br><i>${attr(w.s)}</i></div><span class="dots" title="${b} of 5" aria-label="Strength ${b} of 5">${[1,2,3,4,5].map(i => `<i class="${i <= b ? 'on' : ''}"></i>`).join('')}</span>${sp ? `<button type="button" class="sayb" data-say="${attr(w.w + '|' + w.s)}" aria-label="Listen to ${attr(w.w)}">${ic('volume-2', 20)}</button>` : ''}</li>`; }).join('')}</ul></main>`;
  }

  function cards(s){
    let q = shuffle(s.words), known = 0, seen = 0, flipped = false; const total = q.length;
    const draw = () => {
      if (!q.length) return finish({title: 'Cards finished', right: known, total, xp: known, back: `#p-${s.level}-${s.id}`, again: () => cards(s), next: [`#p-${s.level}-${s.id}-match`, 'Now play Match']});
      const w = q[0];
      root.innerHTML = `<main class="pz play">${topbar(known, total, `#p-${s.level}-${s.id}`)}
        <button class="card3 ${flipped ? 'flip' : ''}" id="cd">${flipped ? `<span class="cm">${both(w)}</span><i>${attr(w.s)}</i>` : `${w.e ? `<span class="ce" aria-hidden="true">${w.e}</span>` : ''}<span class="cw">${attr(w.w)}</span><span class="hint">Tap to see the meaning</span>`}</button>
        <div class="bar mid">${sayBtns(flipped ? w.s : w.w)}</div>
        <div class="two-b"><button class="ghost" id="cn">Still learning</button><button class="pri" id="cy">I know it</button></div></main>`;
      root.querySelector('#cd').onclick = () => { flipped = !flipped; draw(); if (flipped) speak(w.s); };
      const go = ok => { if (seen < total * 3) seen++; award(ok ? 1 : 0, p => mark(p, w.key, ok, 1)); q.shift(); if (ok) known++; else q.push(w); flipped = false; if (seen >= total * 3) q = []; draw(); };
      root.querySelector('#cn').onclick = () => go(false); root.querySelector('#cy').onclick = () => go(true);
    };
    draw();
  }

  function match(s){
    const ws = shuffle(s.words).slice(0, 6), t0 = Date.now(); let left = ws.length, miss = 0, sel = null;
    const A = shuffle(ws), B = shuffle(ws);
    root.innerHTML = `<main class="pz play"><div class="pz-bar"><a class="xb" href="#p-${s.level}-${s.id}" aria-label="Stop">${ic('x')}</a><b class="grow">Match the words</b><span id="mt">0s</span></div>
      <div class="mt"><div>${A.map(w => `<button class="mb" data-k="${attr(w.key)}" data-s="a">${attr(w.w)}</button>`).join('')}</div><div>${B.map(w => `<button class="mb" data-k="${attr(w.key)}" data-s="b">${w.e ? `<span aria-hidden="true">${w.e}</span> ` : ''}${mean(w)}</button>`).join('')}</div></div><p class="sr" role="status" id="mr"></p></main>`;
    clearInterval(timer); timer = setInterval(() => { const m = document.getElementById('mt'); if (m) m.textContent = Math.round((Date.now() - t0) / 1000) + 's'; else clearInterval(timer); }, 500);
    root.querySelectorAll('.mb').forEach(b => b.onclick = () => {
      if (sel === b) { b.classList.remove('on'); sel = null; return; }
      if (!sel || sel.dataset.s === b.dataset.s) { sel?.classList.remove('on'); sel = b; b.classList.add('on'); return; }
      const ok = sel.dataset.k === b.dataset.k, a = sel; sel = null; a.classList.remove('on');
      if (ok) { [a, b].forEach(x => { x.classList.add('ok'); x.disabled = true; }); left--; award(2, p => mark(p, b.dataset.k, true)); sfx('ok'); document.getElementById('mr').textContent = 'Correct';
        if (!left) { clearInterval(timer); const sec = Math.round((Date.now() - t0) / 1000); setTimeout(() => finish({title: `All matched in ${sec} seconds`, right: ws.length, total: ws.length, xp: ws.length * 2, note: miss ? `${miss} wrong ${miss === 1 ? 'try' : 'tries'}` : 'No wrong tries!', back: `#p-${s.level}-${s.id}`, again: () => match(s), next: [`#p-${s.level}-${s.id}-choose`, 'Now play Choose']}), 500); } }
      else { miss++; sfx('no'); [a, b].forEach(x => { x.classList.add('no'); setTimeout(() => x.classList.remove('no'), 450); }); document.getElementById('mr').textContent = 'Not a pair'; }
    });
  }

  /* one engine for every question-by-question game */
  const item = {
    choose: w => ({kind: 'choice', key: w.key, w, p: ru(w) || w.m, p2: ru(w) ? w.m : '', e: w.e, k: w.w, o: shuffle([w.w, ...shuffle((SETS[w.level].find(s => s.id === w.set)).words.filter(x => x.w !== w.w)).slice(0, 3).map(x => x.w)]), after: w.s}),
    spell: w => ({kind: 'type', key: w.key, lab: 'Listen and type the word', p: ru(w) || w.m, p2: ru(w) ? w.m : '', e: w.e, k: w.w, say: w.w, after: w.s, hint: w.w[0] + w.w.slice(1).replace(/[^\s'-]/g, '·')}),
    build: w => ({kind: 'build', key: w.key, lab: 'Build the sentence', p: '', k: w.s, alts: [w.s, ...(w.alt || [])], after: ''}),
    listen: w => ({kind: 'type', key: w.key, lab: 'Write what you hear', p: '', k: w.s, say: w.s, long: true}),
    fix: m => ({...item.fix1(m), txt: m.text}),
    fix1: m => m.q.t === 'mc' ? {kind: 'choice', fix: m.id, lab: m.title, p: m.q.p, k: String((m.q.o || [])[m.q.k]), o: shuffle(m.q.o)} : m.q.t === 'order' ? {kind: 'build', fix: m.id, lab: m.title, p: '', k: String(m.q.k).split('/')[0].trim(), alts: String(m.q.k).split('/')} : m.q.t === 'fix' ? {kind: 'type', fix: m.id, lab: m.title + ' · Write it without the mistake', p: m.q.s, k: String(m.q.k), long: true} : {kind: 'type', fix: m.id, lab: m.title, p: m.q.t === 'listen' ? '' : m.q.p, k: String(m.q.k), say: m.q.t === 'listen' ? String(m.q.k).split('/')[0].trim() : ''}
  };
  const topbar = (n, of, back) => `<div class="pz-bar"><a class="xb" href="${back}" aria-label="Stop">${ic('x')}</a><span class="prog grow" role="img" aria-label="${n} of ${of} done"><b style="width:${of ? n / of * 100 : 0}%"></b></span></div>`;
  function round(items, {title, back, again, next}){
    const total = items.length; let q = items.map(x => ({...x})), done = 0, right = 0, xp = 0, row = 0; const wrong = [];
    if (!total) { root.innerHTML = `<main class="pz"><div class="empty">Nothing to practise here right now. <a href="#practice">Back to Practice</a></div></main>`; return; }
    const draw = () => {
      if (!q.length) return finish({title, right, total, xp, wrong, back, again, next});
      const x = q[0]; let answered = false;
      if (x.meet && !x.met) { x.met = true; const w = x.w; // a new word is shown before it is tested
        root.innerHTML = `<main class="pz play">${topbar(done, total, back)}<p class="pl">New word</p><div class="card3 nw">${w.e ? `<span class="ce" aria-hidden="true">${w.e}</span>` : ''}<span class="cw">${attr(w.w)}</span><span class="cm">${both(w)}</span><i>${attr(w.s)}</i></div><div class="bar mid">${sayBtns(w.w)}</div><div class="bar mid"><button class="pri big" id="nwB">Got it</button></div></main>`;
        root.querySelector('#nwB').onclick = () => { q.shift(); q.splice(Math.min(q.length, 2), 0, x); draw(); }; root.querySelector('#nwB').focus({preventScroll: true}); setTimeout(() => speak(w.w), 250); return; }
      root.innerHTML = `<main class="pz play">${topbar(done, total, back)}<form id="pf">
        <p class="pl" id="pl" tabindex="-1">${attr(x.lab || 'Which word is it?')}${x.retry ? ' · try again' : ''}</p>
        ${x.txt ? `<details class="pas" ${x.retry ? '' : 'open'}><summary>Read the text</summary><div class="passage"><p>${attr(x.txt)}</p></div></details>` : ''}
        ${x.e ? `<div class="pe" aria-hidden="true">${x.e}</div>` : ''}
        ${x.p ? `<h2 class="pq" id="pq">${attr(x.p)}</h2>` : ''}${x.p2 ? `<p class="en2">${attr(x.p2)}</p>` : ''}
        ${x.say ? sayBtns(x.say) : ''}
        ${x.kind === 'choice' ? `<div class="po" role="group" aria-labelledby="pl${x.p ? ' pq' : ''}">${x.o.map((o, i) => `<button type="button" class="pob" data-o="${attr(o)}"><span>${i + 1}</span>${attr(o)}</button>`).join('')}</div>`
          : x.kind === 'build' ? tilesHTML(x.k, '', 'pi') + '<p class="pl hint">The first word has a capital letter.</p>'
          : `<input id="pi" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your answer" placeholder="${x.long ? 'Type the sentence' : 'Type here'}">${x.hint ? `<p class="pl hint">It starts with <b>${attr(x.hint[0])}</b> and has ${x.k.split(/\s+/).length === 1 ? `${x.k.length} letters` : `${x.k.split(/\s+/).length} words`}</p>` : ''}`}
        <div class="pfb" id="pr" role="status"></div>
        <div class="bar mid"><button class="pri" id="pb" ${x.kind === 'choice' ? 'hidden' : ''}>Check</button>${x.kind !== 'choice' ? '<button type="button" class="ghost" id="ps">I don\'t know</button>' : ''}</div></form></main>`;
      const f = root.querySelector('#pf'), inp = root.querySelector('#pi'), btn = root.querySelector('#pb');
      if (x.say) setTimeout(() => speak(x.say), 250);
      if (x.kind === 'type' && matchMedia('(pointer:fine)').matches) inp.focus(); else root.querySelector('#pl').focus({preventScroll: true});
      const check = v => {
        if (answered) return; answered = true;
        const alts = x.alts || (x.fix && x.kind !== 'choice' ? String(x.k).split('/') : [String(x.k)]), ok = x.kind === 'choice' ? v === x.k : alts.map(norm).includes(norm(v)) || ((x.say || x.hint) && alts.map(loose).includes(loose(v))), show = alts[0].trim();
        row = ok ? row + 1 : 0; sfx(ok ? 'ok' : 'no'); const got = ok ? (x.retry ? 1 : 2) : 0; xp += got; if (ok && !x.retry) right++;
        award(got, p => { if (x.key && !x.retry && (ok || !x.long)) mark(p, x.key, ok); if (x.fix) p.fix = {...p.fix, [x.fix]: ok ? ((p.fix || {})[x.fix] || 0) + 1 : 0}; });
        root.querySelectorAll('.pob').forEach(b => { b.disabled = true; if (b.dataset.o === x.k) b.classList.add('ok'); else if (b.dataset.o === v) b.classList.add('no'); });
        root.querySelectorAll('.tok').forEach(b => b.disabled = true); if (inp) { inp.disabled = true; if (!ok) inp.classList.add('psx'); }
        const r = root.querySelector('#pr'); r.className = 'pfb ' + (ok ? 'y' : 'n');
        r.innerHTML = `${face(ok ? (row >= 3 ? 'proud' : 'happy') : 'oops', 92)}<b>${cheer(ok, row)}</b>${ok ? '' : `<span>Answer: <strong>${attr(show)}</strong></span>`}${x.after ? `<i>${attr(x.after)}</i>` : ''}`;
        if (x.kind !== 'type' || !x.say) setTimeout(() => { if (r.isConnected) speak(x.after || show); }, 450);
        q.shift(); if (ok || x.retry) done++; else { wrong.push(show); q.splice(Math.min(q.length, 3), 0, {...x, retry: true, o: x.o && shuffle(x.o)}); }
        root.querySelector('#ps')?.remove(); btn.hidden = false; btn.type = 'button'; btn.textContent = q.length ? 'Next' : 'See result'; btn.onclick = draw; btn.focus();
      };
      f.onsubmit = e => { e.preventDefault(); if (!answered && inp && inp.value.trim()) check(inp.value); };
      root.querySelectorAll('.pob').forEach(b => b.onclick = () => check(b.dataset.o));
      root.querySelector('#ps')?.addEventListener('click', () => check(''));
    };
    draw();
  }
  document.addEventListener('keydown', e => { if (/^[1-6]$/.test(e.key) && view().startsWith('p-') && !/INPUT|TEXTAREA/.test(e.target.tagName)) root.querySelectorAll('.pob')[Number(e.key) - 1]?.click(); });

  function finish({title, right, total, xp, wrong = [], note, back, again, next}){
    const p = P(), s = streakOf(p), pct = right / total;
    sfx(pct >= .7 ? 'win' : 'ok'); if (pct >= .8) confetti(70);
    root.innerHTML = `<main class="pz play fin">${face(moodFor(pct), 130)}<div class="stampbig">${right}/${total}</div><h1>${attr(title)}</h1>
      <p class="tagline">${note ? attr(note) + '. ' : ''}${pct === 1 ? (/tries/.test(note || '') ? 'Well done!' : 'Perfect!') : pct >= .7 ? 'Great work.' : 'Good practice. Try it again and beat your score.'}</p>
      <p class="pz-stats"><span>${ic('star', 18)} <b>+${xp}</b> points</span><span>${ic('flame', 18)} <b>${s}</b> day${s === 1 ? '' : 's'} in a row</span><span>${ic('target', 18)} <b>${xpToday(p)}</b> points today</span></p>${levelHTML(p.xp)}
      ${wrong.length ? `<div class="again"><b>Look at these again</b><ul>${[...new Set(wrong)].map(w => `<li>${attr(w)}</li>`).join('')}</ul></div>` : ''}
      <div class="bar mid">${next ? `<a class="btn red" href="${next[0]}">${next[1]}</a>` : ''}<button class="ghost" id="ag">Play again</button><a class="btn line" href="${back}">Finish</a></div></main>`;
    root.querySelector('#ag').onclick = () => again();
  }

  function memory(ws, back, again){
    const cardsM = shuffle(ws.flatMap(w => [{k: w.key, h: `<b>${attr(w.w)}</b>`, w: w.w}, {k: w.key, h: `${w.e ? `<span aria-hidden="true">${w.e}</span>` : ''}<small>${mean(w)}</small>`}])); let open = [], left = ws.length, tries = 0, busy = false;
    root.innerHTML = `<main class="pz play wide"><div class="pz-bar"><a class="xb" href="${back}" aria-label="Stop">${ic('x')}</a><b class="grow">Find the pairs</b><span id="mt">0 tries</span></div><div class="mem">${cardsM.map((c, i) => `<button type="button" class="mc" data-i="${i}" aria-label="Card ${i + 1}, closed"><span class="mf">${face('hi', 46)}</span><span class="mk2">${c.h}</span></button>`).join('')}</div><p class="sr" role="status" id="mr"></p></main>`;
    const st = root.querySelector('#mr');
    root.querySelectorAll('.mc').forEach(b => b.onclick = () => {
      if (busy || b.classList.contains('up')) return; const c = cardsM[b.dataset.i]; b.classList.add('up'); b.setAttribute('aria-label', b.querySelector('.mk2').textContent); sfx('flip'); if (c.w) speak(c.w); open.push(b); if (open.length < 2) return;
      tries++; root.querySelector('#mt').textContent = `${tries} ${tries === 1 ? 'try' : 'tries'}`; const [x, y] = open, ok = cardsM[x.dataset.i].k === cardsM[y.dataset.i].k; open = [];
      if (ok) { left--; award(2, p => mark(p, c.k, true)); st.textContent = 'A pair'; setTimeout(() => { [x, y].forEach(z => z.classList.add('ok')); sfx('ok'); }, 250);
        if (!left) setTimeout(() => finish({title: 'You found every pair', right: ws.length, total: ws.length, xp: ws.length * 2, note: `${tries} tries`, back, again}), 1100); }
      else { busy = true; st.textContent = 'Not a pair'; setTimeout(() => { [x, y].forEach(z => { z.classList.remove('up'); z.setAttribute('aria-label', 'Card, closed'); }); busy = false; }, 1100); }
    });
  }
  function race(){
    const L = level(), all = SETS[L].flatMap(s => s.words); let n = 0, end = 0, bad = 0, bag = [];
    root.innerHTML = `<main class="pz play fin">${face('wow', 130)}<h1>Word race</h1><p class="tagline">Choose the right word. You have 60 seconds. A wrong answer costs 2 seconds.</p><p class="hint">Level ${L}. You can change it on the Practice page.</p><div class="bar mid"><button class="red big" id="go">Go!</button><a class="btn line" href="#practice">Back</a></div></main>`;
    root.querySelector('#go').onclick = () => { sfx('go'); end = Date.now() + 60000; ask();
      clearInterval(timer); timer = setInterval(() => { const b = root.querySelector('#rt'); if (!b) return clearInterval(timer); const left = end - Date.now(); b.style.width = Math.max(0, left / 600) + '%'; root.querySelector('#rs').textContent = Math.max(0, Math.ceil(left / 1000)); if (left <= 0) { clearInterval(timer); over(); } }, 100); };
    const ask = () => { if (!bag.length) bag = shuffle(all); const w = bag.pop(), o = shuffle([w, ...shuffle(all.filter(x => x.w !== w.w && x.m !== w.m)).slice(0, 2)]);
      root.innerHTML = `<main class="pz play"><div class="pz-bar"><a class="xb" href="#practice" aria-label="Stop">${ic('x')}</a><span class="prog grow"><b id="rt" style="width:${(end - Date.now()) / 600}%"></b></span><b id="rs">${Math.ceil((end - Date.now()) / 1000)}</b></div><p class="rcn"><b>${n}</b> right</p>${w.e ? `<div class="pe" aria-hidden="true">${w.e}</div>` : ''}<h2 class="pq">${mean(w)}</h2><div class="po">${o.map((x, i) => `<button type="button" class="pob" data-o="${attr(x.w)}"><span>${i + 1}</span>${attr(x.w)}</button>`).join('')}</div></main>`;
      root.querySelectorAll('.pob').forEach(b => b.onclick = () => { if (b.disabled) return; const ok = b.dataset.o === w.w; root.querySelectorAll('.pob').forEach(x => { x.disabled = true; if (x.dataset.o === w.w) x.classList.add('ok'); }); if (ok) { n++; sfx('ok'); } else { bad++; end -= 2000; b.classList.add('no'); sfx('no'); } setTimeout(() => { if (root.contains(b) && end > Date.now()) ask(); }, ok ? 260 : 900); }); };
    const over = () => { const best = P().best?.race || 0; award(n, p => { if (n > best) p.best = {...p.best, race: n}; }); finish({title: n > best && best ? 'A new record!' : "Time's up!", right: n, total: n + bad, xp: n, note: n > best ? '' : `Your best is ${best}`, back: '#practice', again: race}); };
  }
  function daily(){
    const p = P(), L = level(), sp = true, kinds = ['choose', 'spell', 'build', ...(sp ? ['listen'] : [])];
    const mk = shuffle(openMistakes(p)).slice(0, 3).map(item.fix);
    const rev = shuffle(due(p)).slice(0, 6), fresh = SETS[L].flatMap(s => s.words).filter(w => !p.box[w.key]).slice(0, 10);
    const rest = shuffle(SETS[L].flatMap(s => s.words).filter(w => p.box[w.key] && !rev.includes(w)));
    const ws = [...rev, ...fresh, ...rest].slice(0, 10 - mk.length);
    const items = shuffle([...mk, ...ws.map((w, i) => p.box[w.key] ? item[kinds[i % kinds.length]](w) : {...item.choose(w), meet: true})]);
    round(items, {title: "Today's mix is done", back: '#practice', again: daily});
  }
  function fix(){ round(shuffle(openMistakes(P())).slice(0, 12).map(item.fix), {title: 'Mistakes practised', back: '#practice', again: fix}); }

  /* ---------- level test ---------- */
  function test(){
    root.innerHTML = `<main class="pz play lt"><h1>What's your English level?</h1><p class="tagline">Up to 25 short questions, from easy to hard. The test stops when it finds your level, so it takes about five minutes. If you don't know an answer, say so. Don't guess.</p>
      <div class="bar mid"><button class="red" id="go">Start the test</button></div><a class="kdoor" href="#p-abc"><span class="kabc" aria-hidden="true"><i>A</i><i>B</i><i>C</i></span><span class="grow"><b>ABC and animals</b><span>For young children who are new to English. No reading needed.</span>${ruOn() ? '<span lang="ru">Для детей, которые только начинают</span>' : ''}</span><span class="kzo" aria-hidden="true">🐻🐱🐶</span></a><p class="hint">This gives you a good idea of your level. It isn't an official exam.</p></main>`;
    const old = (() => { try { const o = JSON.parse(sessionStorage.getItem('test') || 'null'); return o && o.asked && Date.now() - o.at < 36e5 ? o : null; } catch(e){ return null; } })();
    if (old) { root.querySelector('#go').textContent = 'Start again'; root.querySelector('#go').insertAdjacentHTML('beforebegin', `<button class="red" id="goOn">Continue from question ${old.asked + 1}</button>`); root.querySelector('#go').className = 'ghost'; root.querySelector('#goOn').onclick = () => run(old); }
    root.querySelector('#go').onclick = () => run();
  }
  function run(old){
    let {li, qi, score, right, asked, passed, wrong} = old?.passed ? old : {li: 0, qi: 0, score: 0, right: 0, asked: 0, passed: [], wrong: []};
    const keep = v => { try { v ? sessionStorage.setItem('test', JSON.stringify({li, qi, score, right, asked, passed, wrong, at: Date.now()})) : sessionStorage.removeItem('test'); } catch(e){} };
    const draw = () => { keep(1);
      const L = LEVELS[li], [p, ...o] = TEST[L][qi];
      root.innerHTML = `<main class="pz play lt">${topbar(asked, 25, '#home')}<p class="pl">Question ${asked + 1}</p><h2 class="pq" id="pq" tabindex="-1">${attr(p)}</h2>
        <div class="po" role="group" aria-labelledby="pq">${shuffle(o).map((x, i) => `<button type="button" class="pob" data-o="${attr(x)}"><span>${i + 1}</span>${attr(x)}</button>`).join('')}</div><div class="bar mid"><button class="ghost" id="dk">I don't know</button></div></main>`;
      const ans = v => { asked++; if (v === o[0]) { score++; right++; } else wrong.push({q: p, a: v || '', k: o[0], l: L}); qi++;
        if (qi === 5) { if (score >= 3) { passed.push(L); li++; qi = 0; score = 0; if (li === LEVELS.length) return result(); } else return result(); }
        draw(); };
      root.querySelectorAll('.pob').forEach(b => b.onclick = () => ans(b.dataset.o)); root.querySelector('#dk').onclick = () => ans(null); root.querySelector('#pq').focus({preventScroll: true});
    };
    const result = () => { keep(0);
      const lv = passed.at(-1) || 'A1', begin = !passed.length;
      const p = P(); p.test = {lv, right, asked, d: day(), w: wrong}; p.lv = lv; saveP(p); lvl = lv; showResult({lv, right, asked, begin, wrong});
    };
    draw();
  }
  function showResult({lv, right, asked, begin, wrong}){
    const [nm, can] = LEVEL_INFO[lv], u = tg(), nm2 = studentName(), msg = `Hello! I took the level test on your website${nm2 ? ` (my name is ${nm2})` : ''}. My result is ${lv} (${nm}), ${right} right out of ${asked}. I'd like to ask about lessons.`;
    // the teacher gets the mistakes; the right answers stay out, so the student can't read them here. Kept short: links have a length limit.
    let list = ''; for (const w of wrong) { const l = `\n- ${w.q} (${w.a || "I don't know"})`; if ((list + l).length > 900) { list += '\n- …'; break; } list += l; }
    const full = msg + (list ? `\n\nMy mistakes:${list}` : ''), joined = !!nm2;
    const i = LEVELS.indexOf(lv), nx = LEVELS[i + 1];
    root.innerHTML = `<main class="pz play lt fin">${face(begin ? 'hi' : 'proud', 110)}<p class="pl">Your level is about</p><div class="lvbig">${lv}</div><h1>${nm}</h1>
      <p class="tagline">${begin ? 'You are at the start, and that is a great place to begin.' : attr(can)}</p><p class="hint">${right} right out of ${asked} questions</p>${wrong.length ? `<p>${joined ? 'Your teacher can see your mistakes and will go over them with you.' : u ? 'Send your result, and the teacher can go over your mistakes with you.' : ''}</p>` : ''}
      <div class="ladder">${LEVELS.map((l, j) => `<span class="${j < i ? 'past' : j === i ? 'here' : ''}">${l}</span>`).join('')}</div>
      ${nx ? `<p><b>Next step, ${nx}:</b> ${attr(LEVEL_INFO[nx][1].replace(/^You can/, 'you will be able to'))}</p>` : ''}
      <div class="bar mid">${u ? `<a class="btn tgb" target="_blank" rel="noopener" href="https://t.me/${u}?text=${encodeURIComponent(full)}">Send my result to the teacher</a>` : ''}<a class="btn line" href="#practice">Practise ${lv} words</a><button class="ghost" id="ag">Take it again</button></div></main>`;
    root.querySelector('#ag').onclick = () => run();
  }

  return {
    render(v){
      clearInterval(timer); try { synth?.cancel(); } catch(e){}
      if (v === 'practice') return hub();
      if (v === 'p-abc' || v.startsWith('p-abc-')) return kids(v);
      if (v === 'level') return test();
      if (v === 'p-daily') return daily();
      if (v === 'p-fix') return fix();
      if (v === 'p-race') return race();
      if (v === 'p-memory') { const go = () => memory(shuffle(SETS[level()].flatMap(s => s.words)).slice(0, 6), '#practice', go); return go(); }
      const f = findSet(v); if (!f) { location.hash = 'practice'; return; }
      const {s, mode} = f, back = `#p-${s.level}-${s.id}`;
      if (!mode) return setPage(s);
      if (mode === 'cards') return cards(s);
      if (mode === 'match') return match(s);
      if (mode === 'memory') { const go = () => memory(shuffle(s.words).slice(0, 6), back, go); return go(); }
      if (!item[mode] || mode.startsWith('fix')) return setPage(s);
      const nxt = {choose: ['spell', 'Now play Spell it'], spell: ['build', 'Now build sentences'], build: ['listen', 'Now listen and write']}[mode];
      const names = {choose: 'Choose', spell: 'Spell it', build: 'Build the sentence', listen: 'Listen and write'};
      const go = () => round(shuffle(s.words).slice(0, mode === 'listen' || mode === 'build' ? 8 : 10).map(item[mode]), {title: `${names[mode]}: ${s.title}`, back, again: go, next: nxt && [`${back}-${nxt[0]}`, nxt[1]]});
      go();
    },
    award,
    summary(){ const p = P(); return {p, streak: streakOf(p), today: xpToday(p), goal: GOAL, due: due(p).length, mistakes: openMistakes(p).length}; }
  };
}
