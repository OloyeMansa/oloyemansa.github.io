/* Faces, sounds, confetti, levels and badges. Everything here is drawn and written for this website. */

/* ---- the face: a speech bubble that reacts ---- */
const EYES = {
  happy: '<path d="M38 52q7-9 14 0M68 52q7-9 14 0" class="ln"/>',
  proud: '<path d="m45 41 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1zM75 41l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" class="dk"/>',
  oops: '<circle cx="45" cy="52" r="5.5" class="dk"/><circle cx="75" cy="52" r="5.5" class="dk"/><path d="M36 39q8-5 15 0M69 39q8-5 15 0" class="ln th"/>',
  think: '<circle cx="48" cy="50" r="5.5" class="dk"/><circle cx="78" cy="50" r="5.5" class="dk"/><path d="M69 37q8-5 15 1" class="ln th"/>',
  wow: '<circle cx="45" cy="50" r="7" class="dk"/><circle cx="75" cy="50" r="7" class="dk"/><circle cx="47.500" cy="47.500" r="2.200" fill="#fff"/><circle cx="77.500" cy="47.500" r="2.200" fill="#fff"/>',
  hi: '<circle cx="45" cy="51" r="6" class="dk"/><path d="M68 52q7-8 14 0" class="ln"/>'
};
const MOUTH = {
  happy: '<path d="M42 66q18 20 36 0z" class="dk"/><path d="M50 74q10 5 20 0" stroke="#ff8f6b" stroke-width="5" fill="none" stroke-linecap="round"/>',
  proud: '<path d="M40 66q20 23 40 0z" class="dk"/><path d="M49 75q11 6 22 0" stroke="#ff8f6b" stroke-width="5" fill="none" stroke-linecap="round"/>',
  oops: '<path d="M48 74q6-6 12 0t12 0" class="ln"/>', think: '<path d="M50 73h18" class="ln"/>',
  wow: '<ellipse cx="60" cy="73" rx="8" ry="10" class="dk"/>', hi: '<path d="M46 67q14 14 28 0" class="ln"/>'
};
export const face = (mood = 'hi', size = 84, cls = '') => `<svg class="face ${mood} ${cls}" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><path class="bub" d="M60 10c30 0 50 19 50 46s-20 46-50 46c-5 0-10-.5-14-1.600L25 113c-2 1-4-1-3-3l4-18C16 84 10 71 10 56c0-27 20-46 50-46z"/><circle cx="31" cy="66" r="6" class="ck"/><circle cx="89" cy="66" r="6" class="ck"/>${EYES[mood] || EYES.hi}${MOUTH[mood] || MOUTH.hi}</svg>`;
export const moodFor = pct => pct >= 1 ? 'proud' : pct >= .7 ? 'happy' : pct >= .4 ? 'hi' : 'oops';

const RIGHT = ['Correct!', 'Yes!', 'Well done!', "That's right!", 'Exactly!', 'Nice one!', 'Good job!'], WRONG = ['Not quite.', 'Almost!', 'Not this time.', 'Good try.'];
let ri = Math.floor(Math.random() * 7), wi = 0;
export const cheer = (ok, row = 0) => ok ? (row >= 3 && row % 5 === 0 ? `${row} in a row! Amazing!` : row === 3 ? 'Three in a row!' : RIGHT[ri++ % RIGHT.length]) : WRONG[wi++ % WRONG.length];

/* ---- sounds ---- */
let actx = null;
export const muted = () => { try { return localStorage.getItem('mute') === '1'; } catch(e){ return false; } };
export const setMuted = m => { try { localStorage.setItem('mute', m ? '1' : '0'); } catch(e){} };
export function sfx(kind){
  if (muted()) return;
  try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
    const N = {tick:[[880,0,.05]], go:[[523,0,.12],[784,.12,.2]], ok:[[659,0,.1],[880,.1,.22]], no:[[294,0,.14],[247,.12,.2]], pop:[[520,0,.05]], flip:[[420,0,.04]], end:[[440,0,.18],[330,.18,.35]], win:[[523,0,.14],[659,.14,.14],[784,.28,.14],[1047,.42,.5]], badge:[[784,0,.1],[988,.1,.1],[1319,.2,.4]]}[kind] || [];
    const vol = kind === 'no' || kind === 'pop' || kind === 'flip' ? .08 : .18;
    for (const [f, t, d] of N) { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, actx.currentTime + t); g.gain.exponentialRampToValueAtTime(vol, actx.currentTime + t + .015); g.gain.exponentialRampToValueAtTime(.0001, actx.currentTime + t + d); o.connect(g).connect(actx.destination); o.start(actx.currentTime + t); o.stop(actx.currentTime + t + d + .03); }
  } catch(e){}
}

/* ---- confetti: a short burst, never for people who asked for less motion ---- */
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export function confetti(n = 60){
  if (calm()) return; document.querySelector('#conf')?.remove();
  const b = document.createElement('div'); b.id = 'conf'; b.setAttribute('aria-hidden', 'true'); const C = ['#ef5a24', '#d2ae62', '#2a55c9', '#137a3a', '#101737', '#ff9d7a'];
  b.innerHTML = Array.from({length: n}, (_, i) => `<i style="left:${Math.random() * 100}%;background:${C[i % 6]};--r:${Math.round(Math.random() * 720 - 360)}deg;--x:${Math.round(Math.random() * 160 - 80)}px;animation-delay:${(Math.random() * .35).toFixed(2)}s;animation-duration:${(1.5 + Math.random()).toFixed(2)}s;border-radius:${i % 3 ? '2px' : '50%'}"></i>`).join('');
  document.body.append(b); setTimeout(() => b.remove(), 3200);
}
/* small floating note in the corner: a new badge, a new level */
let tq = [], tOn = false;
let cur = null, tT = [];
export function toast(html, sound, now){ if (now) { tq.unshift([html, sound]); if (cur) { if (cur.age > Date.now() - 1500) tq.splice(1, 0, [cur.innerHTML]); tT.forEach(clearTimeout); cur.remove(); } return next(); } tq.push([html, sound]); if (!tOn) next(); }
function next(){ const x = tq.shift(); if (!x) { tOn = false; cur = null; return; } tOn = true; const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.innerHTML = x[0]; document.body.append(t); cur = t; t.age = Date.now(); if (x[1]) sfx(x[1]); tT = [setTimeout(() => t.classList.add('bye'), 2700), setTimeout(() => { t.remove(); next(); }, 3000)]; }

/* ---- levels: each one needs a little more than the last ---- */
const NAMES = ['Starter', 'Explorer', 'Speaker', 'Storyteller', 'Word hunter', 'Traveller', 'Champion', 'Expert', 'Master', 'Legend'];
const need = l => 25 * (l - 1) * l; // points to reach level l: 0, 50, 150, 300, 500 …
export function levelOf(xp = 0){ let l = 1; while (xp >= need(l + 1)) l++; const a = need(l), b = need(l + 1); return {l, name: NAMES[Math.min(9, Math.floor((l - 1) / 2))], from: a, to: b, pct: (xp - a) / (b - a) * 100, left: b - xp}; }
export const levelHTML = xp => { const v = levelOf(xp); return `<div class="lvl"><span class="lvn">${v.l}</span><div class="grow"><b>Level ${v.l} · ${v.name}</b><span class="prog"><b style="width:${v.pct}%"></b></span><span class="hint">${v.left} points to level ${v.l + 1}</span></div></div>`; };

/* ---- badges ---- */
const have = (id, e, name, how, n, get) => ({id, e, name, how, n, get});
export const BADGES = [
  have('first', '🌱', 'First step', 'Hand in your first task', 1, s => s.done), have('ten', '🎒', 'Hard worker', 'Hand in 10 tasks', 10, s => s.done), have('fifty', '🏗️', 'Unstoppable', 'Hand in 50 tasks', 50, s => s.done),
  have('full', '🎯', 'Full marks', 'Get every answer right in a task', 1, s => s.full), have('full5', '💎', 'Five times perfect', 'Get full marks 5 times', 5, s => s.full),
  have('hw5', '📬', 'On time', 'Hand in 5 homeworks before the due date', 5, s => s.hw),
  have('d3', '🔥', 'Warm-up', 'Practise 3 days in a row', 3, s => s.streak), have('d7', '☀️', 'A whole week', 'Practise 7 days in a row', 7, s => s.streak), have('d30', '🏔️', 'A whole month', 'Practise 30 days in a row', 30, s => s.streak),
  have('w10', '🧠', 'Word collector', 'Learn 10 words', 10, s => s.words), have('w50', '📚', 'Word hunter', 'Learn 50 words', 50, s => s.words), have('w100', '🦉', 'Walking dictionary', 'Learn 100 words', 100, s => s.words),
  have('x100', '⭐', '100 points', 'Collect 100 points', 100, s => s.xp), have('x500', '🌟', '500 points', 'Collect 500 points', 500, s => s.xp), have('x2000', '👑', '2,000 points', 'Collect 2,000 points', 2000, s => s.xp),
  have('fix10', '🔧', 'Mistake fixer', 'Fix 10 of your mistakes', 10, s => s.fixed), have('win', '🏆', 'Winner', 'Win a class game', 1, s => s.wins), have('race20', '⚡', 'Quick thinker', 'Get 20 right in one Word race', 20, s => s.race), have('test', '🧭', 'I know my level', 'Finish the level test', 1, s => s.test)
];
export const badgeHTML = (b, s, got) => { const v = Math.min(b.n, b.get(s) || 0); return `<li class="bdg ${got ? 'got' : ''}"><span class="med" aria-hidden="true">${b.e}</span><b>${b.name}</b><span class="hint">${b.how}</span>${got ? '' : `<span class="prog"><b style="width:${v / b.n * 100}%"></b></span><small>${v} of ${b.n}</small>`}</li>`; };
