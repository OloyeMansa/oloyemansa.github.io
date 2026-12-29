/* Seven small movements. Each one answers something the person did, takes less than half a second,
   and is off when the phone or computer asks for less motion. */
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const EASE = 'cubic-bezier(.2,.8,.2,1)';

/* 1. drawn underline: a pen line under one word of the headline (drawn each time the home page is opened).
   The page can be built again while the line is being drawn, so the line goes on from where it was. */
let pen0 = null; const WAIT = 600, DRAW = 600;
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

/* 3. growing card: a level step opens into its own card */
export function growCard(lad, btn, html){
  lad.querySelector('.lcard')?.remove(); lad.classList.remove('open');
  const L = lad.getBoundingClientRect(), b = btn.getBoundingClientRect(), c = document.createElement('div');
  c.className = 'lcard'; c.setAttribute('role', 'group'); c.setAttribute('aria-label', btn.textContent.trim()); c.innerHTML = html; const st = getComputedStyle(btn); c.style.background = st.backgroundColor; c.style.color = st.color; lad.append(c);
  btn.setAttribute('aria-expanded', 'true');
  const C = c.getBoundingClientRect(), small = `inset(${Math.max(0, b.top - C.top)}px ${Math.max(0, C.right - b.right)}px 0px ${Math.max(0, b.left - C.left)}px round 22px 22px 0px 0px)`, big = 'inset(0px 0px 0px 0px round 26px 26px 26px 26px)', m = !still();
  if (m) { c.animate({clipPath: [small, big]}, {duration: 420, easing: EASE}).finished.then(() => lad.classList.toggle('open', c.isConnected && !c.dataset.x), () => {}); [...c.children].forEach((x, i) => x.animate({opacity: [0, 1], transform: ['translateY(10px)', 'none']}, {duration: 260, delay: 140 + i * 40, easing: 'ease-out', fill: 'backwards'})); }
  else lad.classList.add('open');
  const close = async () => { if (c.dataset.x) return; c.dataset.x = 1; lad.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.focus({preventScroll: true}); if (m) await c.animate({clipPath: [big, small]}, {duration: 280, easing: 'ease-in-out', fill: 'forwards'}).finished.catch(() => {}); c.remove(); };
  c.querySelector('[data-x]').onclick = close; c.onkeydown = e => { if (e.key === 'Escape') close(); }; c.querySelector('[data-x]').focus({preventScroll: true});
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
