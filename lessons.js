/* Slides for live lessons. A slide is one small object; kinds are listed in SLIDES.
   steps(sl): how many times "Next" shows something new before the next slide.
   The teacher's page sends one slide at a time to the class (live/<group>.les.sl), so students never see what comes later. */
import { ic } from './icons.js?v=49';
import { face } from './fun.js?v=49';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>').replace(/_{3,}/g, '<span class="sgap"></span>');
const L = s => String(s ?? '').split('\n').map(x => x.trim()).filter(Boolean);
const EMO = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;
const wordLine = l => { const m = l.match(EMO), t = m ? l.slice(m[0].length) : l, k = t.indexOf('='); return {...(m ? {e: m[1]} : {}), w: (k < 0 ? t : t.slice(0, k)).trim(), m: (k < 0 ? '' : t.slice(k + 1)).trim()}; };
const lineWord = x => `${x.e ? x.e + ' ' : ''}${x.w}${x.m ? ' = ' + x.m : ''}`;
const say = t => `<button type="button" class="sayb" data-say="${esc(t)}" aria-label="Listen">${ic('volume-2', 20)}</button>`;
export const ASK = ['check', 'poll', 'cloud', 'bingo']; // slides that students answer

export const SLIDES = {
  title: {n: 'Title', f: {t: 'Short line under the title'}},
  text: {n: 'Text or rules', f: {t: 'Text. Start a line with - to show it one by one. Use **stars** to highlight'}},
  words: {n: 'New words', f: {t: 'One word on each line: 🍎 apple = a round fruit'}},
  table: {n: 'Table', f: {t: 'One row on each line, with | between the parts: I | am | happy'}},
  dialog: {n: 'Conversation', f: {t: 'One line for each person: A: Hello! How are you?'}},
  pic: {n: 'Picture', f: {t: 'A question or a sentence under the picture'}, pic: 1},
  check: {n: 'Quick check', f: {t: 'Options, one on each line. Put * before the right one'}},
  poll: {n: 'Poll', f: {t: 'Options, one on each line'}},
  cloud: {n: 'Word cloud', f: {}},
  bingo: {n: 'Bingo', f: {t: 'At least 9 words: word = clue, one on each line'}},
  task: {n: 'Exercise', task: 1}, game: {n: 'Game', task: 1}
};
/* a whole lesson as text: "# Title", then "## kind: heading" for each slide, its lines under it, and "Note: …" for the teacher.
   A lesson from library.json (JSON) works too. */
export const LESSON_EXAMPLE = `# Lesson 18 · In the park
## Title: In the park
Lesson 18
## New words: Look around
🌳 tree = дерево
🦆 duck = утка
## Text: What is there?
We say:
- There **is** a tree.
- There **are** two ducks.
Note: 5 minutes. Ask about her park.
## Quick check: There ___ two ducks.
is
*are
## Poll: Do you like parks?
Yes
No`;
export function parseLesson(text){
  const raw = String(text || '').replace(/^```\w*|```$/gm, '').trim();
  if (/^[{[]/.test(raw)) { let j; try { j = JSON.parse(raw); } catch(e){ return {err: 'This JSON has a mistake in it.'}; } j = Array.isArray(j) ? {slides: j} : j.lessons ? j.lessons[0] : j; return j?.slides?.length ? {...j, slides: j.slides.filter(s => SLIDES[s?.k])} : {err: 'There are no slides in this text.'}; }
  const kind = n => { n = n.trim().toLowerCase(); return Object.keys(SLIDES).find(k => k === n || SLIDES[k].n.toLowerCase() === n || SLIDES[k].n.toLowerCase().split(' ')[0] === n); };
  let title = '', cur = null; const out = [], end = () => { if (cur) out.push(fromText(cur.k, cur.h, cur.t.join('\n').trim(), {...(cur.note ? {note: cur.note} : {}), ...(cur.y ? {t: cur.y} : {})})); cur = null; };
  for (const l of raw.split('\n')) { let m;
    if (m = l.match(/^##\s*(.+)$/)) { end(); const c = m[1].indexOf(':'), k = c > 0 && kind(m[1].slice(0, c)); cur = {k: k || 'text', h: (k ? m[1].slice(c + 1) : m[1]).trim(), t: []}; }
    else if (!cur && (m = l.match(/^#\s*(.+)$/))) title = m[1].trim();
    else if (cur && (m = l.match(/^note:\s*(.+)$/i))) cur.note = m[1].trim();
    else if (cur?.k === 'check' && (m = l.match(/^why:\s*(.+)$/i))) cur.y = m[1].trim();
    else if (cur) cur.t.push(l); }
  end(); return out.length ? {title, slides: out} : {err: 'Start every slide with ##, like in the example.'};
}
/* the text box of the editor <-> the slide */
export function toText(s){
  if (s.k === 'words' || s.k === 'bingo') return (s.w || []).map(lineWord).join('\n');
  if (s.k === 'check') return (s.o || []).map((o, i) => (i === s.a ? '*' : '') + o).join('\n');
  if (s.k === 'poll') return (s.o || []).join('\n');
  return s.t || '';
}
export function fromText(k, h, t, more = {}){
  const s = {k, h: String(h || '').trim(), ...more}, l = L(t);
  if (k === 'words' || k === 'bingo') s.w = l.map(wordLine).filter(x => x.w);
  else if (k === 'check') { s.a = Math.max(0, l.findIndex(x => x.startsWith('*'))); s.o = l.map(x => x.replace(/^\*\s*/, '')); }
  else if (k === 'poll') s.o = l;
  else if (SLIDES[k]?.f?.t) s.t = String(t || '').trim();
  return s;
}
export function problem(s){
  if (['task', 'game'].includes(s.k)) return s.id ? '' : 'needs an exercise';
  if (s.k === 'pic') return s.img ? '' : 'needs a picture';
  if (['check', 'poll'].includes(s.k)) return !s.h ? 'needs a question' : (s.o || []).length < 2 ? 'needs at least two options' : (s.o || []).length > 6 ? 'can have at most 6 options' : '';
  if (s.k === 'bingo') return (s.w || []).length < 9 ? 'needs at least 9 words' : new Set(s.w.map(x => x.w.toLowerCase())).size < s.w.length ? 'has the same word twice' : '';
  return s.h || s.t || (s.w || []).length ? '' : 'is empty';
}
export function steps(s){
  if (s.k === 'text') return L(s.t).filter(x => /^[-•]\s/.test(x)).length;
  if (s.k === 'words') return s.w?.length > 1 ? s.w.length - 1 : 0;
  if (s.k === 'dialog') return Math.max(0, L(s.t).length - 1);
  if (s.k === 'check') return 1;
  if (s.k === 'bingo') return Math.max(0, (s.w || []).length - 1);
  return 0;
}
/* what students may see: no notes, no right answer before it is shown */
export function forStudents(s, st){
  const {note, ...o} = s;
  if (s.k === 'check' && st < 1) delete o.a;
  if (s.k === 'bingo') return {...o, w: s.w.map((x, i) => i <= st ? x : {w: x.w})};
  if (s.k === 'words') return {...o, w: s.w.slice(0, st + 1), of: s.w.length};
  return o;
}
const bars = (o, n, right) => { const sum = n.reduce((a, b) => a + b, 0) || 1; return `<div class="pbars">${o.map((x, i) => `<div class="pbr ${right === i ? 'ok' : ''}"><span>${esc(x)}</span><i style="width:${n[i] / sum * 100}%"></i><b>${n[i]}</b></div>`).join('')}</div>`; };
const cloud = l => l.length ? `<div class="wcl">${l.map((x, i) => `<span style="--s:${Math.min(3, 1 + (x.n - 1) * .45)};--c:var(${['--ink', '--red', '--cob', '--ok'][i % 4]})">${esc(x.w)}</span>`).join('')}</div>` : '<p class="hint wcw">Waiting for the first word…</p>';

/* o: {st, mine, res, host, pic} · mine: this student's answer · res: counts shared by the teacher's page */
export function slideHTML(s, o = {}){
  s = {...s, o: s.o || [], w: s.w || []};
  const st = o.st ?? 99, head = s.h ? `<h2>${rich(s.h)}</h2>` : '', fresh = i => i === st && st > 0 ? 'new' : '';
  let b = '';
  if (s.k === 'title') return `<div class="slide s-title"><div>${s.e ? `<span class="se" aria-hidden="true">${esc(s.e)}</span>` : ''}<h1>${rich(s.h)}</h1>${s.t ? `<p>${rich(s.t)}</p>` : ''}</div></div>`;
  if (s.k === 'text') { let n = 0; b = L(s.t).map(x => { const m = x.match(/^[-•]\s+(.*)/); if (!m) return `<p>${rich(x)}</p>`; n++; return n <= st ? `<p class="li ${fresh(n)}">${rich(m[1])}</p>` : ''; }).join(''); }
  if (s.k === 'words') b = `<div class="sw">${(s.w || []).slice(0, st + 1).map((x, i) => `<div class="swc ${fresh(i)}">${x.e ? `<span class="se" aria-hidden="true">${esc(x.e)}</span>` : ''}<b>${esc(x.w)}</b>${x.m ? `<small>${rich(x.m)}</small>` : ''}${say(x.w)}</div>`).join('')}</div>`;
  if (s.k === 'table') b = `<div class="scroll"><table class="stb">${L(s.t).map((r, i) => `<tr>${r.split('|').map(c => i || !/^\s*#/.test(r) ? `<td>${rich(c.trim())}</td>` : `<th>${rich(c.replace('#', '').trim())}</th>`).join('')}</tr>`).join('')}</table></div>`;
  if (s.k === 'dialog') b = `<div class="sdl">${L(s.t).slice(0, st + 1).map((x, i) => { const m = x.match(/^([^:]{1,18}):\s*(.*)/), who = m ? m[1] : '', first = L(s.t)[0].split(':')[0]; return `<div class="sdr ${who && who !== first ? 'r' : ''} ${fresh(i)}"><small>${esc(who)}</small><span>${rich(m ? m[2] : x)} ${say((m ? m[2] : x).replace(/\*\*/g, ''))}</span></div>`; }).join('')}</div>`;
  if (s.k === 'pic') b = `${o.pic?.(s) || ''}${s.t ? `<p>${rich(s.t)}</p>` : ''}`;
  if (s.k === 'check' || s.k === 'poll') {
    const show = s.k === 'poll' ? !!o.res && (o.host || o.mine !== undefined) : st >= 1, n = o.res || s.o.map(() => 0), a = s.k === 'check' && st >= 1 ? s.a : undefined;
    b = o.host || show ? (show ? bars(s.o, n, a) : `<div class="sop">${s.o.map((x, i) => `<div><i>${'ABCDEF'[i]}</i>${esc(x)}</div>`).join('')}</div>`)
      : `<div class="po">${s.o.map((x, i) => `<button type="button" class="pob" data-v="${i}" aria-pressed="${o.mine === i}"><span>${'ABCDEF'[i]}</span>${esc(x)}</button>`).join('')}</div>`;
    if (!o.host && s.k === 'check' && st >= 1) b = `<div class="scv">${face(o.mine === undefined ? 'think' : o.mine === s.a ? 'happy' : 'oops', 88)}<b>${o.mine === undefined ? 'No answer this time' : o.mine === s.a ? 'Correct!' : 'Not quite'}</b></div>` + b;
    if (s.k === 'check' && st >= 1 && s.t) b += `<p class="swhy">${rich(s.t)}</p>`;
  }
  if (s.k === 'cloud') b = (o.host ? '' : `<form class="bar" id="wcf"><input class="grow" id="wci" maxlength="24" autocomplete="off" placeholder="${o.mine ? 'Send another word' : 'One word'}" aria-label="Your word"><button class="pri">Send</button></form>`) + cloud(o.res || []);
  if (s.k === 'bingo') { const x = s.w[Math.min(st, s.w.length - 1)] || {};
    b = o.host ? `<div class="bgo">${x.e ? `<span class="se" aria-hidden="true">${esc(x.e)}</span>` : ''}<p class="bclue">${esc(x.m || x.w)}</p><p class="hint">Word ${st + 1} of ${s.w.length}. Find it on your card.</p></div>`
      : `<p class="bclue">${x.e ? esc(x.e) + ' ' : ''}${esc(x.m || x.w)}</p>${o.card || ''}`; }
  return `<div class="slide s-${s.k}">${head}${b}</div>`;
}
/* bingo card: nine words, different for every student */
export function card(words, seed){
  let x = 5381; for (const c of seed) x = (x * 33 + c.charCodeAt(0)) % 2147483647; const a = words.map(w => w.w), r = () => (x = x * 48271 % 2147483647) / 2147483647;
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 9);
}
export const LINES3 = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
