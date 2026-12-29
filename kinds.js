/* More question types: match, sort, lines (put in order), fix (correct the mistake), label (a picture).
   Answers are saved as one text, parts joined with "|". Each type has:
   key(q) right answer · hide(q, o) what students get · html(q, i, a) · board(q) · editor(q, i) · parse(el) · problem(q) · fresh() */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean = s => String(s ?? '').replace(/\|/g, '/').trim();
const parts = a => String(a ?? '').split('|');
const nice = v => parts(v).map(x => x || '–').join(' · ');

export function addKinds(KINDS, {mixed, norm, picHTML}){
  const same = (a, b) => norm(a) === norm(b);
  /* part of the points: 3 of 4 pairs right gives 0.75 */
  const frac = (q, a) => { const k = parts(KINDS[q.t].key(q)), v = parts(a); return k.length ? k.filter((x, i) => same(x, v[i])).length / k.length : 0; };
  const hid = (id, v) => `<input type="hidden" id="a${id}" value="${esc(v || '')}">`;
  const slots = (i, a, rows, bank) => {
    const v = a ? parts(a) : [], left = [...bank]; rows.forEach((_, n) => { const k = left.findIndex(x => x === v[n]); if (k >= 0) left.splice(k, 1); else v[n] = ''; });
    return `<div class="slots">${hid(i, a)}<div class="srows">${rows.map((r, n) => `<div class="srow"><span class="sl">${r}</span><button type="button" class="slot kb ${v[n] ? 'full' : ''}" data-n="${n}" aria-label="Answer ${n + 1}">${esc(v[n] || '')}</button></div>`).join('')}</div><div class="sbank" role="group" aria-label="Choices">${left.map(x => `<button type="button" class="chip kb">${esc(x)}</button>`).join('')}</div></div>`; };
  const rowsBoard = (rows, key) => `<div class="kbd">${rows.map((r, n) => `<div><span>${r}</span>${key ? `<b>${esc(key[n])}</b>` : '<i></i>'}</div>`).join('')}</div>`;
  const bankBoard = l => `<div class="opts">${l.map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
  const area = (cls, i, label, value, ph) => `<div><label for="${cls}${i}">${label}</label><textarea class="${cls}" id="${cls}${i}" rows="5" placeholder="${esc(ph)}">${esc(value)}</textarea></div>`;
  const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
  const pins = (q, list, extra = '') => `<div class="pinned">${picHTML(q)}${list.map((p, n) => `<b class="pinm" style="left:${Number(p.x)}%;top:${Number(p.y)}%">${n + 1}</b>`).join('')}${extra}</div>`;

  KINDS.match = { name: 'Match the pairs', short: 'Match', nice, frac,
    fresh: () => ({t: 'match', p: 'Match the pairs.', o: [], pts: 4}),
    key: q => q.o ? q.o.map(x => x.r).join('|') : '', rows: q => q.o.map(x => x.l),
    hide: (q, o) => { const {o: _, ...r} = o; return {...r, L: q.o.map(x => x.l), R: mixed(q.o.map(x => x.r))}; },
    html(q, i, a){ const v = q.L ? q : this.hide(q, q); return slots(i, a, v.L.map(esc), v.R); },
    board(q, key){ const v = q.L ? q : this.hide(q, q); return rowsBoard(v.L.map(esc), key && q.o?.map(x => x.r)) + (key ? '' : bankBoard(v.R)); },
    editor: (q, i) => area('qkA', i, 'Pairs, one on each line. Type = between them', (q.o || []).filter(x => x?.l !== undefined).map(x => `${x.l} = ${x.r}`).join('\n'), 'hot = cold\nbig = small\nold = young'),
    parse: el => ({o: lines(el.querySelector('.qkA')?.value).map(l => { const k = l.indexOf('='); return {l: clean(k < 0 ? l : l.slice(0, k)), r: clean(k < 0 ? '' : l.slice(k + 1))}; })}),
    problem: q => (q.o || []).length < 2 ? 'at least two pairs' : q.o.some(x => !x.l || !x.r) ? 'a = between the two parts of every pair' : new Set(q.o.map(x => norm(x.r))).size < q.o.length ? 'different right-hand parts (two are the same)' : '' };

  KINDS.sort = { name: 'Sort into groups', short: 'Sort', nice, frac,
    fresh: () => ({t: 'sort', p: 'Put each word in the right group.', c: [], o: [], pts: 4}),
    key: q => q.o ? q.o.map(x => (q.c || [])[x.c] ?? '').join('|') : '', rows: q => q.o.map(x => x.w),
    hide: (q, o) => { const {o: _, ...r} = o; return {...r, W: q.o.map(x => x.w)}; },
    html(q, i, a){ const v = q.W ? q : this.hide(q, q), s = a ? parts(a) : []; return `<div class="sorts">${hid(i, a)}${v.W.map((w, n) => `<div class="sortr" role="group" aria-label="${esc(w)}"><b>${esc(w)}</b><span>${v.c.map(c => `<button type="button" class="cat kb" data-n="${n}" aria-pressed="${s[n] === c}">${esc(c)}</button>`).join('')}</span></div>`).join('')}</div>`; },
    board(q, key){ const v = q.W ? q : this.hide(q, q); return `<p class="kcat">${v.c.map(c => `<b>${esc(c)}</b>`).join('')}</p>` + (key ? rowsBoard(v.W.map(esc), q.o?.map(x => q.c[x.c])) : bankBoard(v.W)); },
    editor: (q, i) => `<div class="keepo" data-w="${esc(JSON.stringify((q.o || []).map(x => x.w)))}">` + area('qkA', i, 'One group on each line: its name, then a colon and the words', (q.c || []).map((c, n) => `${c}: ${(q.o || []).filter(x => x.c === n).map(x => x.w).join(', ')}`).join('\n'), 'Food: bread, rice, cheese\nDrink: water, milk, tea') + '</div>',
    parse: el => { const g = lines(el.querySelector('.qkA')?.value).map(l => { const k = l.indexOf(':'); return [clean(k < 0 ? l : l.slice(0, k)), k < 0 ? [] : l.slice(k + 1).split(',').map(clean).filter(Boolean)]; });
      const o = []; for (let n = 0; g.some(x => x[1][n]); n++) g.forEach((x, c) => { if (x[1][n]) o.push({w: x[1][n], c}); }); let was = []; try { was = JSON.parse(el.querySelector('.keepo')?.dataset.w || '[]'); } catch(e){} // words keep their place, because answers are saved by place
      const old = was.map(w => o.find(x => x.w === w)).filter(Boolean), add = o.filter(x => !old.includes(x)); return {c: g.map(x => x[0]), o: [...old, ...mixed(add.map((_, n) => n)).map(n => add[n])]}; },
    problem: q => (q.c || []).length < 2 ? 'at least two groups' : (q.o || []).length < 2 ? 'some words after each colon' : '' };

  KINDS.lines = { name: 'Put the lines in order', short: 'Order lines', nice, frac,
    fresh: () => ({t: 'lines', p: 'Put the conversation in order.', o: [], pts: 4}),
    key: q => q.o ? q.o.join('|') : '', rows: q => q.o.map((_, n) => n + 1),
    hide: (q, o) => { const {o: _, ...r} = o; return {...r, W: mixed(q.o)}; },
    html(q, i, a){ const v = q.W ? q : this.hide(q, q), on = a ? parts(a).filter(x => v.W.includes(x)) : [], tok = x => `<button type="button" class="tok ln">${esc(x)}</button>`;
      return `<div class="ord lns" data-sep="|"><input type="hidden" id="a${i}" value="${esc(on.join('|'))}"><div class="ord-line" aria-label="Your order">${on.map(tok).join('')}</div><div class="ord-bank" aria-label="Lines">${v.W.filter(x => !on.includes(x)).map(tok).join('')}</div></div>`; },
    board(q, key){ const v = q.W ? q : this.hide(q, q); return `<div class="kln">${(key && q.o ? q.o : v.W).map((x, n) => `<div>${key ? `<b>${n + 1}</b>` : ''}${esc(x)}</div>`).join('')}</div>`; },
    editor: (q, i) => area('qkA', i, 'The lines in the right order. Students get them mixed up', (q.o || []).filter(x => typeof x === 'string').join('\n'), 'A: Hello! Can I help you?\nB: Yes, a coffee, please.\nA: Here you are.'),
    parse: el => ({o: lines(el.querySelector('.qkA')?.value).map(clean)}),
    problem: q => (q.o || []).length < 2 ? 'at least two lines' : new Set(q.o).size < q.o.length ? 'different lines (two are the same)' : '' };

  KINDS.fix = { name: 'Correct the mistake', short: 'Find the mistake', nice: v => String(v ?? ''),
    fresh: () => ({t: 'fix', p: 'One word is wrong. Correct the sentence.', s: '', k: '', pts: 1}),
    frac: (q, a) => a && String(q.k || '').split('/').some(k => same(k, a)) ? 1 : 0,
    key: q => String(q.k || '').split('/')[0].trim(),
    hide: (q, o) => o,
    html: (q, i, a) => `<div class="fixq">${hid(i, a)}<textarea class="fixv" rows="2" data-was="${esc(q.s)}" autocapitalize="off" spellcheck="false" aria-label="Correct this sentence">${esc(a || q.s)}</textarea><button type="button" class="ghost sm kb fixr">Start again</button></div>`,
    board: (q, key) => `<p class="kfix">${esc(q.s)}</p>${key ? `<span class="key">${esc(KINDS.fix.key(q))}</span>` : ''}`,
    editor: (q, i) => `<div class="two e"><div><label for="qkS${i}">Sentence with the mistake</label><input class="qkS" id="qkS${i}" value="${esc(q.s)}" placeholder="She go to school every day."></div><div><label for="qkK${i}">Correct sentence. Separate other right answers with /</label><input class="qkK" id="qkK${i}" value="${esc(typeof q.k === 'string' ? q.k : '')}" placeholder="She goes to school every day."></div></div>`,
    parse: el => ({s: el.querySelector('.qkS')?.value.trim() || '', k: el.querySelector('.qkK')?.value.trim() || ''}),
    problem: q => !q.s ? 'the sentence with the mistake' : !q.k ? 'the correct sentence' : String(q.k).split('/').some(k => same(k, q.s)) ? 'a real mistake: the two sentences are the same' : '' };

  KINDS.label = { name: 'Label the picture', short: 'Label a picture', nice, frac, ownPic: true,
    fresh: () => ({t: 'label', p: 'Write the names on the picture.', o: [], pts: 4}),
    key: q => q.o ? q.o.map(x => x.n).join('|') : '', rows: q => q.o.map((_, n) => n + 1),
    hide: (q, o) => { const {o: _, ...r} = o; return {...r, P: q.o.map(({x, y}) => ({x, y})), R: mixed(q.o.map(x => x.n))}; },
    html(q, i, a){ const v = q.P ? q : this.hide(q, q); return pins(q, v.P) + slots(i, a, v.P.map((_, n) => `<b class="pn">${n + 1}</b>`), v.R); },
    board(q, key){ const v = q.P ? q : this.hide(q, q); return pins(q, v.P) + (key ? rowsBoard(v.P.map((_, n) => n + 1), q.o?.map(x => x.n)) : bankBoard(v.R)); },
    editor: (q, i) => `<div class="lab" data-pins="${esc(JSON.stringify(q.o || []))}">${q.img ? labHTML(q) : '<p class="hint">Add a picture first. Then click on it to put numbers and write the names.</p>'}</div>`,
    parse: el => { const box = el.querySelector('.lab'); let o = []; try { o = JSON.parse(box?.dataset.pins || '[]'); } catch(e){} el.querySelectorAll('.labn').forEach((x, n) => { if (o[n]) o[n].n = clean(x.value); }); return {o}; },
    problem: q => !q.img ? 'a picture' : (q.o || []).length < 2 ? 'at least two numbers. Click on the picture' : q.o.some(x => !x.n) ? 'a name for every number' : new Set(q.o.map(x => norm(x.n))).size < q.o.length ? 'different names' : '' };
  const labHTML = q => `<p class="hint" style="margin:0 0 8px">Click on the picture to add a number.</p>${pins(q, q.o || [], '<span class="hit"></span>')}<div class="labl">${(q.o || []).map((x, n) => `<div class="bar"><b class="pn">${n + 1}</b><input class="labn grow" value="${esc(x.n || '')}" aria-label="Name for number ${n + 1}" placeholder="Name"><button type="button" class="ghost sm" data-unpin="${n}">Remove</button></div>`).join('')}</div>`;
  const redraw = (qe, o) => { let img; try { img = JSON.parse(qe.dataset.img || 'null'); } catch(e){} const box = qe.querySelector('.lab'); box.dataset.pins = JSON.stringify(o); box.innerHTML = img ? labHTML({img, o}) : '<p class="hint">Add a picture first.</p>'; qe.dispatchEvent(new Event('input', {bubbles: true})); };
  KINDS.label.pic = qe => { const box = qe.querySelector('.lab'); if (box) redraw(qe, KINDS.label.parse(qe).o); };

  /* ---- taps ---- */
  const put = (inp, list) => { inp.value = list.some(Boolean) ? list.join('|') : ''; inp.dispatchEvent(new Event('input', {bubbles: true})); };
  document.addEventListener('click', e => {
    const b = e.target.closest?.('.slot,.chip,.cat,.fixr,.hit,[data-unpin]'); if (!b || b.disabled) return;
    if (b.matches('.hit')) { const r = b.getBoundingClientRect(), qe = b.closest('.qe'), o = KINDS.label.parse(qe).o; if (o.length >= 12) return; o.push({n: '', x: Math.round((e.clientX - r.left) / r.width * 1000) / 10, y: Math.round((e.clientY - r.top) / r.height * 1000) / 10}); redraw(qe, o); const l = qe.querySelectorAll('.labn'); l[l.length - 1]?.focus(); return; }
    if (b.dataset.unpin !== undefined) { const qe = b.closest('.qe'), o = KINDS.label.parse(qe).o; o.splice(Number(b.dataset.unpin), 1); return redraw(qe, o); }
    if (b.matches('.fixr')) { const t = b.parentElement.querySelector('.fixv'); t.value = t.dataset.was; t.dispatchEvent(new Event('input', {bubbles: true})); t.focus(); return; }
    if (b.matches('.cat')) { const box = b.closest('.sorts'), inp = box.querySelector('input'); b.parentElement.querySelectorAll('.cat').forEach(x => x.setAttribute('aria-pressed', x === b)); put(inp, [...box.querySelectorAll('.sortr')].map(r => r.querySelector('[aria-pressed=true]')?.textContent || '')); return; }
    const box = b.closest('.slots'), inp = box.querySelector('input'), all = [...box.querySelectorAll('.slot')], bank = box.querySelector('.sbank');
    const chip = t => { const c = document.createElement('button'); c.type = 'button'; c.className = 'chip kb'; c.textContent = t; return c; };
    if (b.matches('.chip')) { const s = all.find(x => x.classList.contains('on') && !x.textContent) || all.find(x => !x.textContent); if (!s) return; s.textContent = b.textContent; s.classList.add('full', 'pop'); s.classList.remove('on'); setTimeout(() => s.classList.remove('pop'), 300); b.remove(); }
    else { const was = b.classList.contains('on'); all.forEach(x => x.classList.remove('on')); if (b.textContent) { bank.append(chip(b.textContent)); b.textContent = ''; b.classList.remove('full'); b.classList.add('on'); } else if (!was) b.classList.add('on'); }
    put(inp, all.map(x => x.textContent));
  });
  // capture: the hidden answer must be right before the page counts and saves it
  document.addEventListener('input', e => { const t = e.target; if (t.classList?.contains('fixv')) t.parentElement.querySelector('input[type=hidden]').value = norm(t.value) === norm(t.dataset.was) && t.value.trim() === t.dataset.was.trim() ? '' : t.value.trim(); }, true);
}
