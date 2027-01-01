/* Small movements. Each one answers something the person did, takes less than half a second,
   and is off when the phone or computer asks for less motion. */
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const EASE = 'cubic-bezier(.2,.8,.2,1)';

/* 1. drawn underline: a pen line under one word of the headline (drawn each time the home page is opened).
   The page can be built again while the line is being drawn, so the line goes on from where it was. */
let pen0 = null; const WAIT = 1150, DRAW = 600;
export function penLine(h1, word = 'English'){
  const t = h1?.firstChild; if (!t || t.nodeType !== 3) return;
  const at = t.data.search(new RegExp('\\b' + word + '\\b')); if (at < 0) return;
  const w = t.splitText(at); w.splitText(word.length);
  pen0 ??= performance.now(); const gone = performance.now() - pen0, go = !still() && gone < WAIT + DRAW;
  const s = document.createElement('span'); s.className = 'penw' + (go ? ' go' : ''); s.style.setProperty('--pd', Math.round(WAIT - gone) + 'ms'); w.replaceWith(s);
  s.append(w); s.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 200 16" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M3 11C46 5 118 3 197 7"/></svg>');
}

/* 2. shrinking headline: the big headline gets smaller and a small one arrives in the top bar */
export function shrinkTitle(){
  const hdr = document.querySelector('.hdr'), name = document.querySelector('#brandName'); let mini = null, tick = 0;
  const draw = () => { tick = 0;
    const h1 = document.querySelector('#app .hero h1'); document.body.classList.toggle('athome', !!h1);
    if (!h1) { hdr.classList.remove('mini'); mini?.remove(); mini = null; pen0 = null; return; }
    if (!mini) { mini = document.createElement('span'); mini.className = 'minit'; mini.setAttribute('aria-hidden', 'true'); name.after(mini); }
    if (mini.textContent !== h1.textContent) mini.textContent = h1.textContent;
    mini.style.left = name.offsetLeft + 'px'; const box = h1.parentElement.getBoundingClientRect(), end = box.top + scrollY + h1.offsetTop - h1.parentElement.offsetTop + h1.offsetHeight - hdr.offsetHeight, p = Math.min(1, Math.max(0, scrollY / Math.max(1, end)));
    hdr.classList.toggle('mini', p > .82);
    if (still()) { h1.style.transform = h1.style.opacity = ''; return; }
    h1.style.transform = p ? `scale(${(1 - .5 * p).toFixed(3)})` : ''; h1.style.opacity = p > .5 ? (1 - (p - .5) / .4).toFixed(2) : ''; };
  const ask = () => { if (!tick) tick = requestAnimationFrame(draw); };
  addEventListener('scroll', ask, {passive: true}); addEventListener('resize', ask); return ask;
}

/* plays by itself, endlessly: only while it is on the screen, waits after somebody touches it, and has a pause button.
   Nothing moves by itself when the phone or computer asks for less motion. */
function autoplay(el, home, next, ms, signal){
  if (still()) return {wait(){}};
  let t = 0, seen = false, hold = false, until = 0, over = false; const b = document.createElement('button'); b.type = 'button'; b.className = 'apb';
  const face = () => { b.setAttribute('aria-label', hold ? 'Play' : 'Pause'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${hold ? 'M8 5.5v13l10.5-6.5z' : 'M8 5h3v14H8zM13.5 5h3v14h-3z'}"/></svg>`; }; face(); home.append(b);
  b.onclick = e => { e.stopPropagation(); hold = !hold; until = 0; face(); el.classList.toggle('held', hold); plan(); };
  const plan = (d = ms) => { clearTimeout(t); if (!hold && seen && !signal?.aborted) t = setTimeout(go, d); };
  const go = () => { if (!el.isConnected || signal?.aborted) return; if (document.hidden || over || performance.now() < until) return plan(700); next(); plan(); };
  el.addEventListener('pointerover', e => { over = e.pointerType === 'mouse' && !!e.target.closest('a'); }); el.addEventListener('pointerleave', () => over = false);
  el.addEventListener('focusin', e => { if (e.target !== b && e.target.matches(':focus-visible')) until = performance.now() + 12000; });
  const eye = new IntersectionObserver(es => { const now = es.at(-1).isIntersecting; if (now !== seen) { seen = now; plan(); } }, {threshold: .4}); eye.observe(el); signal?.addEventListener('abort', () => { eye.disconnect(); clearTimeout(t); });
  return {wait(d = 9000){ until = performance.now() + d; }};
}

/* 3. level line: one idea said at five levels. Tap a level or pull the round handle; by itself it goes round and round */
export function levelLine(el){
  if (!el) return; const line = el.querySelector('.lvt'), bs = [...line.querySelectorAll('button')], items = [...el.querySelectorAll('.lvi')], live = el.querySelector('.lvs'); let now = 0, drag = false;
  const go = i => { if (i === now) return; now = i; el.dataset.l = bs[i].dataset.lv; line.style.setProperty('--i', i); bs.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); items.forEach((x, k) => x.classList.toggle('on', k === i)); };
  const auto = autoplay(el, el, () => { live.setAttribute('aria-live', 'off'); go((now + 1) % bs.length); }, 3000), mine = () => { live.setAttribute('aria-live', 'polite'); auto.wait(); };
  bs.forEach((b, i) => { b.onclick = () => { mine(); go(i); }; b.onkeydown = e => { const d = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (d && bs[i + d]) { e.preventDefault(); mine(); go(i + d); bs[i + d].focus(); } }; });
  const at = x => { const r = line.getBoundingClientRect(); return Math.min(4, Math.max(0, Math.floor((x - r.left) / r.width * 5))); };
  line.onpointerdown = () => { mine(); drag = true; }; line.onpointermove = e => { if (drag) { mine(); go(at(e.clientX)); } };
  addEventListener('pointerup', () => drag = false); addEventListener('pointercancel', () => drag = false);
}

/* 4. button to tick: the button becomes a circle while the work is sent, and a green tick only when it has arrived */
let tk = null;
export function handTick(btn){
  tickEnd(false); const bar = btn?.parentElement; if (!bar || still()) return;
  const r = btn.getBoundingClientRect(), p = bar.getBoundingClientRect(), el = document.createElement('span'); el.className = 'tk'; el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `left:${r.left - p.left}px;top:${r.top - p.top}px;width:${r.width}px;height:${r.height}px`; el.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" pathLength="1"/><path pathLength="1" d="M6.5 12.5l3.8 3.8 7.4-8.2"/></svg>';
  bar.classList.add('ticking'); bar.append(el); el.offsetWidth; el.classList.add('go'); el.style.left = `${r.left - p.left + (r.width - r.height) / 2}px`; el.style.width = r.height + 'px';
  tk = {el, bar, at: Date.now(), t: setTimeout(() => tickEnd(false), 4000)};
}
export function tickEnd(ok){
  const k = tk; if (!k) return; clearTimeout(k.t); tk = null; const out = () => { k.el.remove(); k.bar.classList.remove('ticking'); };
  if (!ok) return out();
  setTimeout(() => { k.el.classList.add('ok'); setTimeout(() => { k.el.classList.add('bye'); setTimeout(out, 220); }, 1100); }, Math.max(0, 380 - (Date.now() - k.at)));
}

/* 5. soft shake: only CSS (@keyframes nope) */

/* 6. tab glide: the coloured shape slides from the old menu item to the new one */
export function glide(nav, from){
  nav.querySelector('.gld')?.remove(); nav.classList.remove('gl');
  const a = from && nav.querySelector(`[data-v="${CSS.escape(from)}"]`), b = nav.querySelector('[aria-current]'); if (!a || !b || a === b || still()) return;
  const phone = matchMedia('(max-width:900px)').matches, pick = x => phone ? x.querySelector('.ic') : x, A = pick(a)?.getBoundingClientRect(), t = pick(b), B = t?.getBoundingClientRect(); if (!A?.width || !B?.width) return;
  const g = document.createElement('i'), s = getComputedStyle(t); g.className = 'gld'; g.style.cssText = `left:${B.left}px;top:${B.top}px;width:${B.width}px;height:${B.height}px;background:${s.backgroundColor};border-radius:${s.borderRadius}`;
  nav.append(g); nav.classList.add('gl'); const col = s.color; if (!phone && col !== getComputedStyle(a).color) b.animate({color: [getComputedStyle(a).color, col]}, {duration: 320});
  const end = () => { if (g.isConnected) { g.remove(); nav.classList.remove('gl'); } };
  g.animate({left: [A.left + 'px', B.left + 'px'], top: [A.top + 'px', B.top + 'px'], width: [A.width + 'px', B.width + 'px'], height: [A.height + 'px', B.height + 'px']}, {duration: 340, easing: EASE}).finished.then(end, end);
}

/* 7. grey shapes while a page loads, close to what will appear */
const k = (w, h, r = 12) => `<i style="width:${w};height:${h}px;border-radius:${r}px"></i>`, rows = n => Array(n).fill(`<div class="skr"><div>${k('58%', 20)}${k('34%', 14)}</div>${k('92px', 38, 99)}</div>`).join('');
export function skel(v = '', id = ''){
  const kind = v.startsWith('p-') || v === 'level' ? `<div class="skc">${k('100%', 12, 99)}${k('92px', 92, 99)}${k('70%', 34)}</div>${Array(4).fill(k('100%', 62, 18)).join('')}`
    : v === 'class' || v === 'badges' ? `<div class="skh">${k('88px', 88, 99)}<div>${k('60%', 36)}${k('100%', 12, 99)}</div></div>${k('100%', 120, 26)}${rows(3)}`
    : `${k('min(320px,70%)', 48)}${rows(5)}`;
  return `<main class="sk" aria-busy="true"><p class="vhid" role="status" ${id ? `id="${id}"` : ''}>Loading…</p>${kind}</main>`;
}

/* ---------- home page ---------- */
/* 7. letters: headings become single letters. The headline rises letter by letter when the page opens,
   and on a computer the letters near the mouse get thinner. Each letter keeps its place, so nothing jumps. */
const REST = 900, NEAR = 260, RAD = 260;
function letters(h){
  const out = []; if (!h) return out; h.setAttribute('aria-label', h.textContent.trim());
  const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), ts = []; while (walk.nextNode()) ts.push(walk.currentNode);
  for (const t of ts) { const f = document.createDocumentFragment();
    for (const p of t.data.split(/(\s+)/)) { if (!p) continue; if (/^\s+$/.test(p)) { f.append(' '); continue; }
      const w = document.createElement('span'); w.className = 'lw'; w.setAttribute('aria-hidden', 'true');
      for (const c of p) { const s = document.createElement('span'); s.className = 'lc'; s.textContent = c; w.append(s); out.push(s); } f.append(w); }
    t.replaceWith(f); }
  return out;
}
/* 8. pen links: a hand-drawn line under a link while the mouse is on it */
const PEN = ['M4 12C40 6 90 4 130 7S230 13 296 6', 'M5 9C60 14 100 4 150 8S250 12 295 9', 'M4 7C50 3 95 15 140 10S240 3 296 11', 'M5 13C90 3 200 3 294 8']; let penN = 0;
function penOn(a){
  if (a.querySelector('.pl') || a.getClientRects().length !== 1) return;
  a.classList.add('pen-a'); a.insertAdjacentHTML('beforeend', `<svg class="pl" viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${PEN[penN++ % PEN.length]}"/></svg>`);
}
function penOff(a){ const s = a.querySelector('.pl:not(.off)'); if (!s) return; s.classList.add('off'); setTimeout(() => { s.remove(); if (!a.querySelector('.pl')) a.classList.remove('pen-a'); }, 320); }

let off = null;
export function homeMoves(root){
  off?.abort(); off = new AbortController(); const sig = {signal: off.signal, passive: true}, me = off, calm = still(), mouse = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const h1 = root.querySelector('.hero h1'), heads = [h1, ...root.querySelectorAll('.levels h2, .how h2, .about h2')], sets = calm ? [] : heads.map(h => ({h, ls: letters(h)}));
  /* rise */
  if (!calm && sets[0]) { const gone = performance.now() - (pen0 ?? performance.now()); if (gone < 1900) { h1.classList.add('rise'); sets[0].ls.forEach((c, i) => c.style.animationDelay = Math.round(120 + i * 22 - gone) + 'ms'); setTimeout(() => h1.classList.remove('rise'), 2000 - gone); } }
  /* thinner near the mouse */
  if (!calm && mouse) {
    const all = sets.flatMap(s => s.ls.map(c => ({c, h: s.h, now: REST}))); let mx = -1e4, my = -1e4, run = 0;
    const size = () => { all.forEach(l => { l.c.style.width = ''; }); const m = all.map(l => l.c.getBoundingClientRect().width / parseFloat(getComputedStyle(l.h).fontSize)); all.forEach((l, i) => l.c.style.width = m[i].toFixed(4) + 'em'); };
    document.fonts.load('900 40px Big').then(() => { if (!me.signal.aborted) { const t = h1.style.transform; h1.style.transform = ''; size(); h1.style.transform = t; } });
    const step = () => { run = 0; let busy = false; const see = new Map(sets.map(s => { const r = s.h.getBoundingClientRect(); return [s.h, r.bottom > -RAD && r.top < innerHeight + RAD]; }));
      const go = all.map(l => { if (!see.get(l.h)) return REST; const r = l.c.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - mx, r.top + r.height / 2 - my); return d >= RAD ? REST : REST + (NEAR - REST) * (1 - d / RAD); });
      all.forEach((l, i) => { const d = go[i] - l.now; if (Math.abs(d) < 2) { if (l.now !== go[i]) { l.now = go[i]; l.c.style.fontWeight = go[i] === REST ? '' : Math.round(go[i]); } return; } l.now += d * .16; l.c.style.fontWeight = Math.round(l.now); busy = true; });
      if (busy) ask(); };
    const ask = () => { if (!run && !me.signal.aborted) run = requestAnimationFrame(step); };
    addEventListener('pointermove', e => { if (!h1.isConnected) return me.abort(); mx = e.clientX; my = e.clientY; ask(); }, sig); addEventListener('scroll', ask, sig);
    document.documentElement.addEventListener('pointerleave', () => { mx = my = -1e4; ask(); }, sig);
  }
  /* pen lines under links */
  if (mouse) root.querySelectorAll('.under a, .steps a, footer .fl a').forEach(a => { a.addEventListener('pointerenter', () => penOn(a), sig); a.addEventListener('pointerleave', () => penOff(a), sig); });
  /* 9. steps: the card in front plays its little scene, then the next one comes, endlessly. On a computer the cards lie in a pile:
     the front one falls and goes to the back. On a phone they slide sideways. The numbered buttons jump to a step. */
  const how = root.querySelector('.how'), ol = how?.querySelector('.steps'), li = ol ? [...ol.children] : []; if (!li.length) return;
  const nav = [...how.querySelectorAll('[data-st]')], n = li.length, wide = matchMedia('(min-width:901px)'); let now = -1, on = false, seen = false, moving = 0;
  const mark = i => { if (i === now) return; now = i; li.forEach((c, k) => c.classList.toggle('on', k === i)); nav.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')); };
  const lay = (skip = -1) => li.forEach((c, i) => { if (i === skip) return; const r = (i - Math.max(0, now) + n) % n; c.style.transform = `translate3d(0,${-r * 24}px,${-r * 110}px)`; c.style.zIndex = n - r; c.style.opacity = 1; c.inert = r > 0; });
  const drop = i => { const old = li[now]; if (i === now || !old) { mark(i); lay(); return; } const from = now; mark(i); lay(from); old.inert = true; old.style.zIndex = n + 1; old.style.transform = `translate3d(0,${Math.round(innerHeight * .34)}px,0) rotate(-5deg)`; old.style.opacity = 0;
    setTimeout(() => { if (!old.isConnected || !on || now === from) return; old.style.transition = 'none'; const r = (from - now + n) % n; old.style.zIndex = n - r; old.style.transform = `translate3d(0,${-r * 24 + 14}px,${-r * 110}px)`; old.offsetWidth; old.style.transition = ''; old.style.transform = `translate3d(0,${-r * 24}px,${-r * 110}px)`; old.style.opacity = 1; }, 560); };
  const near = () => { const x = ol.scrollLeft + ol.clientWidth / 2; let best = 0, d = 1e9; li.forEach((c, i) => { const k = Math.abs(c.offsetLeft - ol.offsetLeft + c.offsetWidth / 2 - x); if (k < d) { d = k; best = i; } }); return ol.scrollLeft + ol.clientWidth >= ol.scrollWidth - 4 ? n - 1 : best; };
  const show = i => { if (on) return drop(i); moving = performance.now() + 900; mark(i); ol.scrollTo({left: li[i].offsetLeft - ol.offsetLeft - (ol.clientWidth - li[i].offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth'}); };
  const set = () => { on = wide.matches && !calm; how.classList.toggle('pile', on); how.classList.toggle('scenes', !calm); wide.matches ? ol.removeAttribute('tabindex') : ol.setAttribute('tabindex', '0');
    if (on) lay(); else { ol.style.transform = ''; li.forEach(c => { c.removeAttribute('style'); c.inert = false; }); } };
  set(); wide.addEventListener('change', set, sig);
  const auto = autoplay(how, how.querySelector('.hst'), () => show((Math.max(0, now) + 1) % n), 4600, me.signal), mine = () => auto.wait();
  ol.addEventListener('scroll', () => { if (!on && seen && performance.now() > moving) mark(near()); }, sig); ol.addEventListener('pointerdown', () => { if (!on) { moving = 0; mine(); } }, sig); ol.addEventListener('touchmove', () => { moving = 0; mine(); }, sig);
  const eye = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { seen = true; eye.disconnect(); mark(Math.max(0, now)); } }, {threshold: .45}); eye.observe(ol); me.signal.addEventListener('abort', () => eye.disconnect());
  nav.forEach((b, i) => b.addEventListener('click', () => { seen = true; mine(); show(i); }, sig));
  if (mouse) { const pin = how.firstElementChild; pin.addEventListener('pointermove', e => { if (on) ol.style.transform = `rotateX(${(-((e.clientY / innerHeight) - .5) * 6).toFixed(2)}deg) rotateY(${(((e.clientX / innerWidth) - .5) * 10).toFixed(2)}deg)`; }, sig); pin.addEventListener('pointerleave', () => { if (on) ol.style.transform = ''; }, sig); }
}
