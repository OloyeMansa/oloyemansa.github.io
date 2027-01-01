/* ABC and first words for young children (about 5 to 7) who can't read yet.
   Everything is pictures, sound and tapping. A wrong tap never ends a game. */
import { ic } from './icons.js?v=51';
import { face, sfx, confetti } from './fun.js?v=51';

/* two animals have no picture on many phones, so they are drawn here */
const JELLY = '<svg class="kpic" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="#c79bf2" stroke-width="6" stroke-linecap="round"><path d="M30 54q-8 12 0 20t0 18M44 56q-7 12 0 22t0 18M58 56q7 12 0 22t0 18M71 54q8 12 0 20t0 18"/></g><path d="M14 56C14 26 30 8 50 8s36 18 36 48c-6 7-12 7-18 0-6 7-12 7-18 0-6 7-12 7-18 0-6 7-12 7-18 0z" fill="#a66be8"/><path d="M27 38q4-15 16-19" stroke="#dcc2fa" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="40" cy="42" r="4.500" fill="#0b1838"/><circle cx="60" cy="42" r="4.500" fill="#0b1838"/><path d="M44 50q6 6 12 0" stroke="#0b1838" stroke-width="3.500" fill="none" stroke-linecap="round"/></svg>';
const NEST = '<svg class="kpic" viewBox="0 0 100 100" aria-hidden="true"><g stroke="#7cc4e8" stroke-width="2"><ellipse cx="32" cy="44" rx="13" ry="18" fill="#a9ddf5"/><ellipse cx="68" cy="44" rx="13" ry="18" fill="#a9ddf5"/><ellipse cx="50" cy="40" rx="14" ry="19" fill="#c4e9fb"/></g><path d="M8 50h84c0 26-18 42-42 42S8 76 8 50z" fill="#9a6334"/><g stroke="#c98d52" stroke-width="5" stroke-linecap="round" fill="none"><path d="M6 51q22 9 44 2t44-2M15 65q18 8 36 1t34 0M26 79q12 5 24 1t24 0"/><path d="m20 58 14 16M52 56 38 74M62 58l14 14M78 56 64 76" stroke="#7a4a22" stroke-width="4"/></g></svg>';
const AZ = [['ant','🐜'],['bear','🐻'],['cat','🐱'],['dog','🐶'],['elephant','🐘'],['fish','🐟'],['goat','🐐'],['horse','🐴'],['iguana','🦎'],['jellyfish',JELLY],['koala','🐨'],['lion','🦁'],['monkey','🐵'],['nest',NEST],['octopus','🐙'],['pig','🐷'],['queen','👸'],['rabbit','🐰'],['snake','🐍'],['tiger','🐯'],['umbrella','☂️'],['van','🚐'],['whale','🐳'],['fox','🦊'],['yo-yo','🪀'],['zebra','🦓']]
  .map(([w, e], i) => ({id: String.fromCharCode(97 + i), L: String.fromCharCode(65 + i), l: String.fromCharCode(97 + i), w, e}));
const GROUPS = ['abcd','efgh','ijkl','mnop','qrst','uvw','xyz'].map(g => [...g].map(c => AZ[c.charCodeAt(0) - 97]));
const col = c => `<i class="kcol" style="background:${c}"></i>`;
const num = n => `<span class="knum"><b>${n}</b><span class="kdots" style="--n:${n > 5 ? 5 : n}">${'<i></i>'.repeat(n)}</span></span>`;
const set = (id, t, ru, pic, the, list) => ({id, t, ru, pic, words: list.map(([w, e]) => ({id: id + '.' + w, w, e, ask: the(w)}))});
const the = w => `Find the ${w}.`, bare = w => `Find ${w}.`;
export const KSETS = [
  set('animals', 'Animals', 'Животные', '🐶', the, [['cat','🐱'],['dog','🐶'],['fish','🐟'],['bird','🐦'],['pig','🐷'],['cow','🐮'],['duck','🦆'],['horse','🐴'],['frog','🐸'],['bear','🐻']]),
  set('colours', 'Colours', 'Цвета', '🎨', bare, [['red','#e53935'],['blue','#1e66e5'],['yellow','#ffd21f'],['green','#22a04b'],['orange','#ff8a1f'],['pink','#ff8fc0'],['black','#16181d'],['white','#ffffff'],['purple','#8e44d6'],['brown','#875030']].map(([w, c]) => [w, col(c)])),
  set('numbers', 'Numbers', 'Числа', '🔢', bare, ['one','two','three','four','five','six','seven','eight','nine','ten'].map((w, i) => [w, num(i + 1)])),
  set('food', 'Food', 'Еда', '🍎', the, [['apple','🍎'],['banana','🍌'],['milk','🥛'],['egg','🥚'],['bread','🍞'],['cheese','🧀'],['pear','🍐'],['cake','🍰'],['juice','🧃'],['ice cream','🍦']]),
  set('family', 'Family', 'Семья', '👨‍👩‍👧', w => /mum|dad|grand/.test(w) ? bare(w) : the(w), [['mum','👩'],['dad','👨'],['girl','👧'],['boy','👦'],['baby','👶'],['grandma','👵'],['grandpa','👴']]),
  set('body', 'My body', 'Моё тело', '👃', the, [['eye','👁️'],['ear','👂'],['nose','👃'],['mouth','👄'],['hand','✋'],['foot','🦶'],['leg','🦵']]),
  set('toys', 'Toys', 'Игрушки', '🧸', the, [['ball','⚽'],['teddy','🧸'],['car','🚗'],['train','🚂'],['kite','🪁'],['bike','🚲'],['robot','🤖'],['drum','🥁'],['balloon','🎈'],['boat','⛵']])
];
/* how to write each letter: one path for each move of the pen, in the usual order */
const O = 'M50 10C10 10 10 100 50 100 90 100 90 10 50 10', BOWL = 'M72 57C60 38 26 40 26 72 26 106 62 106 72 86', BACK = 'M28 62C40 38 76 40 76 72 76 106 40 106 28 84', ARCH = 'M28 66C36 38 72 38 72 66V100';
export const PEN = {
  A: ['M50 10 18 100','M50 10 82 100','M30 68H70'], B: ['M25 10V100','M25 10H45C75 10 75 53 45 53H25','M25 53H45C82 53 82 100 45 100H25'], C: ['M80 28C66 4 20 4 20 55 20 106 66 106 80 82'], D: ['M25 10V100','M25 10H40C90 10 90 100 40 100H25'],
  E: ['M27 10V100','M27 10H75','M27 54H68','M27 100H75'], F: ['M27 10V100','M27 10H75','M27 54H68'], G: ['M80 28C66 4 20 4 20 55 20 108 80 108 80 60H55'], H: ['M24 10V100','M76 10V100','M24 54H76'],
  I: ['M50 10V100','M34 10H66','M34 100H66'], J: ['M64 10V75C64 108 26 108 26 78'], K: ['M26 10V100','M74 10 26 58','M40 44 76 100'], L: ['M28 10V100H76'],
  M: ['M18 10V100','M18 10 50 65 82 10V100'], N: ['M24 10V100','M24 10 76 100V10'], O: [O], P: ['M27 10V100','M27 10H48C82 10 82 57 48 57H27'],
  Q: [O,'M58 76 82 106'], R: ['M27 10V100','M27 10H48C82 10 82 57 48 57H27','M46 57 76 100'], S: ['M76 26C66 2 24 6 24 32 24 58 78 50 78 76 78 106 30 108 22 82'], T: ['M50 10V100','M18 10H82'],
  U: ['M24 10V68C24 111 76 111 76 68V10'], V: ['M18 10 50 100 82 10'], W: ['M12 10 31 100 50 30 69 100 88 10'], X: ['M22 10 78 100','M78 10 22 100'], Y: ['M20 10 50 55','M80 10 50 55V100'], Z: ['M22 10H78L22 100H78'],
  a: [BOWL,'M72 45V100'], b: ['M28 10V100',BACK], c: [BOWL], d: [BOWL,'M72 10V100'], e: ['M27 72H73C73 36 27 36 27 72 27 106 60 106 71 88'], f: ['M68 18C56 4 44 14 44 30V100','M28 46H62'], g: [BOWL,'M72 45V108C72 134 36 132 30 116'],
  h: ['M28 10V100',ARCH], i: ['M50 45V100','M50 20V21'], j: ['M56 45V108C56 128 38 130 32 120','M56 20V21'], k: ['M30 10V100','M68 46 30 78','M42 68 70 100'], l: ['M50 10V100'],
  m: ['M16 45V100','M16 64C22 40 50 40 50 64V100','M50 64C56 40 84 40 84 64V100'], n: ['M28 45V100',ARCH], o: ['M50 45C18 45 18 100 50 100 82 100 82 45 50 45'], p: ['M28 45V130',BACK], q: [BOWL,'M72 45V130'],
  r: ['M36 45V100','M36 66C42 46 56 42 68 50'], s: ['M68 56C58 40 30 42 30 58 30 76 70 68 70 86 70 104 38 106 28 90'], t: ['M46 22V82C46 102 60 104 70 96','M28 46H66'], u: ['M28 45V78C28 108 64 104 72 80','M72 45V100'],
  v: ['M26 45 50 100 74 45'], w: ['M14 45 32 100 50 55 68 100 86 45'], x: ['M28 45 72 100','M72 45 28 100'], y: ['M28 45 51 98','M74 45 40 130'], z: ['M28 45H72L28 100H72']
};

export function initKids({root, P, saveP, award, speak: voice, shuffle, attr, ruOn, today}){
  let run = 0; // a new screen makes every older timer stop
  const A = () => { const a = P().abc || {}; return {l: a.l || {}, w: a.w || {}, s: a.s || 0, t: a.t || null}; };
  const later = (f, ms) => { const r = run; setTimeout(() => { if (r === run && root.querySelector('.kz')) f(); }, ms); };
  /* slow recordings. then: runs after the voice has finished, and always within 9 seconds, even with no sound */
  const speak = (t, then, wait = 700) => { if (!then) return voice(t, 'kid'); const r = run; let d = false; const go = () => { if (d || r !== run) return; d = true; later(then, wait); }; voice(t, 'kid', go); setTimeout(go, 2600 + String(t).length * 110); };
  const say = (t, ms = 250) => later(() => speak(t), ms);
  const ru = t => ruOn() && t ? `<span class="kru" lang="ru">${t}</span>` : '';
  const save = f => award(0, p => { const a = {l: {}, w: {}, s: 0, ...(p.abc || {})}; f(a); p.abc = a; });
  const good = ['Yes!', 'Well done!', 'Great job!']; let gi = 0;
  const letterSay = x => `${x.L}|${x.w}`, forSay = x => x.id === 'x' ? 'X is in fox.' : `${x.L} is for ${x.w}.`;

  /* ---- first page ---- */
  function hub(){
    run++; const a = A(), got = AZ.filter(x => a.l[x.id]).length, next = GROUPS.findIndex(g => g.some(x => !a.l[x.id]));
    root.innerHTML = `<main class="kz"><p class="kback"><a href="#practice">← Practice</a></p>
      <section class="khero">${face('happy', 120)}<div class="grow"><h1>ABC and animals</h1><p>For children who are new to English. Listen, look and tap.</p>${ru('Для детей, которые только начинают. Слушай, смотри и нажимай.')}</div>
        <a class="btn red kgo" href="#p-abc-g${next < 0 ? 1 : next + 1}">${ic('play', 26)} Play</a></section>
      <h2>Letters ${ru('Буквы')}</h2>
      <div class="kpath">${GROUPS.map((g, i) => { const ok = g.every(x => a.l[x.id]); return `<a class="kg c${i % 4} ${ok ? 'ok' : ''} ${i === next ? 'now' : ''}" href="#p-abc-g${i + 1}" aria-label="Letters ${g.map(x => x.L).join(', ')}${ok ? ', done' : ''}"><b>${g.map(x => x.L).join(' ')}</b><span aria-hidden="true">${g.map(x => `<i>${x.e}</i>`).join('')}</span>${ok ? `<em>${ic('check', 20)}</em>` : ''}</a>`; }).join('')}</div>
      <h2>Games ${ru('Игры')}</h2>
      <div class="kgames">${[['board','🔤','ABC board','Азбука'],['pop','🎈','Balloons','Шарики'],['write','✏️','Write letters','Пишем буквы'],['mem','🃏','Find two','Найди пару']].map(([h, e, t, r], i) => `<a class="kt c${i}" href="#p-abc-${h}"><span aria-hidden="true">${e}</span><b>${t}</b>${ru(r)}</a>`).join('')}</div>
      <h2>First words ${ru('Первые слова')}</h2>
      <div class="kgames">${KSETS.map((s, i) => { const k = s.words.filter(w => a.w[w.id]).length; return `<a class="kt c${(i + 1) % 4}" href="#p-abc-w-${s.id}"><span aria-hidden="true">${s.pic}</span><b>${s.t}</b>${ru(s.ru)}<span class="prog" role="img" aria-label="${k} of ${s.words.length} words"><b style="width:${k / s.words.length * 100}%"></b></span></a>`; }).join('')}</div>
      <a class="ktest" href="#p-abc-test"><span aria-hidden="true">⭐</span><span class="grow"><b>My little test</b>${ru('Маленький тест')}<small>10 pictures. Listen and tap.${a.t ? ` Last time: ${a.t.r} of ${a.t.n}.` : ''}</small></span><span class="btn">${ic('play', 20)} Start</span></a>
      <h2>My animals and friends <small>${got} of 26</small></h2><div class="kzoo">${AZ.map(x => a.l[x.id] ? `<button type="button" class="in" data-say="${attr(letterSay(x))}" aria-label="${x.L}, ${x.w}">${x.e}</button>` : `<span aria-hidden="true">${x.L}</span>`).join('')}</div>
      <p class="hint">For grown-ups: turn the sound on and sit together for the first game. Finish a letter box to collect its animals.${ru('Для взрослых: включите звук и первую игру пройдите вместе.')}</p></main>`;
  }

  /* ---- one screen after another ---- */
  const bar = (n, of) => `<div class="pz-bar"><a class="xb" href="#p-abc" aria-label="Stop">${ic('x')}</a><span class="prog grow" role="img" aria-label="${n} of ${of} done"><b style="width:${n / of * 100}%"></b></span></div>`;
  function play(steps, end){
    let i = 0, miss = 0, right = 0;
    const next = ok => { if (ok === false) miss++; else if (ok) right++; i++; draw(); };
    const draw = () => { run++; if (i >= steps.length) return end({miss, right}); const s = steps[i]; root.innerHTML = `<main class="kz kplay">${bar(i, steps.length)}<div class="kst"></div></main>`; scrollTo(0, 0); KIND[s.k](root.querySelector('.kst'), s, next); };
    draw();
  }
  const arrow = `<button type="button" class="btn red karr" aria-label="Next">${ic('arrow-right', 34)}</button>`;
  const ear = t => `<button type="button" class="kear" data-say="${attr(t)}" aria-label="Listen again">${ic('volume-2', 40)}</button>`;
  const tile = (o, how) => how === 'L' ? `<b class="kl">${o.L}</b>` : how === 'l' ? `<b class="kl">${o.l}</b>` : `<span class="ke">${o.e}</span>`;
  const KIND = {
    meet(el, {x, letter}, next){
      const t = letter ? letterSay(x) : x.w;
      el.innerHTML = `<button type="button" class="kcard" data-say="${attr(t)}" aria-label="${attr(t.replace('|', ', '))}">${letter ? `<span class="kbig">${x.L}<i>${x.l}</i></span>` : ''}<span class="ke">${x.e}</span><span class="kw">${letter ? x.w.replace(new RegExp(x.l), m => `<u>${m}</u>`) : attr(x.w)}</span></button>${arrow}`;
      el.querySelector('.karr').onclick = () => next(); say(t);
    },
    /* listen and tap. ask: what to say, how: what the tiles show, top: a big letter above */
    find(el, {x, o, ask, how, top, test, after}, next){
      const list = shuffle([x, ...o]); let tried = 0, over = false;
      el.innerHTML = `${top ? `<div class="ktop">${top}</div>` : ''}${ear(ask)}<div class="kopts n${list.length}">${list.map((y, i) => `<button type="button" class="kopt" data-i="${i}" aria-label="${attr(how ? y[how] : y.w)}">${tile(y, how)}</button>`).join('')}</div><p class="sr" role="status"></p>`;
      const all = [...el.querySelectorAll('.kopt')], st = el.querySelector('.sr'), okB = all[list.indexOf(x)];
      say(ask);
      all.forEach(b => b.onclick = () => {
        if (over) return; const y = list[b.dataset.i];
        if (y === x) { over = true; b.classList.add('ok'); all.forEach(z => z !== b && z.classList.add('dim')); sfx('ok'); st.textContent = 'Yes'; if (!tried) award(1); later(() => speak(test ? good[gi++ % 3] : after || good[gi++ % 3], () => next(!tried)), 300); }
        else if (test) { over = true; b.classList.add('no'); okB.classList.add('ok'); sfx('pop'); st.textContent = 'Not this one'; later(() => speak(how ? x.L : x.w, () => next(false), 900), 300); }
        else { tried++; b.classList.add('no'); b.disabled = true; sfx('pop'); st.textContent = 'Try again'; later(() => speak('Try again.|' + ask), 250); later(() => okB.classList.add('hint'), 900); }
      });
    },
    write(el, {c, x}, next){ pen(el, c, x, () => next(true)); }
  };
  const others = (list, x, n) => shuffle(list.filter(y => y !== x && y.w !== x.w)).slice(0, n);
  /* letters that look alike are kept apart for beginners */
  const LOOK = ['bdpq', 'il', 'ij', 'mn', 'mw', 'nu', 'hn', 'uv', 'vy', 'vw', 'ceo', 'oq', 'ocg', 'kx', 'ft', 'sz', 'ef', 'pr'];
  const far = (x, pool, n) => { const a = shuffle(pool.filter(y => y !== x && !LOOK.some(g => g.includes(x.l) && g.includes(y.l)))), b = shuffle(AZ.filter(y => y !== x && !a.includes(y) && !LOOK.some(g => g.includes(x.l) && g.includes(y.l)))); return [...a, ...b].slice(0, n); };

  function group(i){
    const g = GROUPS[i], f = (x, n, more) => ({k: 'find', x, o: far(x, g, n), ...more});
    const S = [], ask = x => `Find the letter ${x.L}.`;
    g.forEach((x, j) => { S.push({k: 'meet', x, letter: true}); if (j === 1) S.push({k: 'find', x: g[0], o: [g[1]], ask: ask(g[0]), how: 'L'}, {k: 'find', x: g[1], o: [g[0]], ask: ask(g[1]), how: 'L'}); });
    shuffle(g).slice(0, 3).forEach(x => S.push(f(x, 2, {ask: ask(x), how: 'L'})));
    shuffle(g).slice(0, 3).forEach(x => S.push({k: 'find', x, o: others(g, x, 2), ask: forSay(x), top: x.L + `<i>${x.l}</i>`, after: letterSay(x)}));
    shuffle(g).slice(0, 2).forEach(x => S.push(f(x, 2, {ask: ask(x), how: 'l', top: x.L, after: x.L})));
    shuffle(g).slice(0, 2).forEach(x => S.push({k: 'write', c: x.L, x}));
    play(S, r => { save(a => { g.forEach(x => a.l = {...a.l, [x.id]: (a.l[x.id] || 0) + 1}); }); fin(r, {pics: g, again: () => group(i), next: i < 6 ? `#p-abc-g${i + 2}` : '#p-abc-pop'}); });
  }
  function words(s){
    const a = A(), w5 = shuffle(s.words).sort((x, y) => (a.w[x.id] || 0) - (a.w[y.id] || 0)).slice(0, 5), S = [], f = (x, n) => ({k: 'find', x, o: others(w5, x, n), ask: x.ask, after: x.w});
    w5.forEach((x, j) => { S.push({k: 'meet', x}); if (j === 1) S.push({...f(x, 1), o: [w5[0]]}, {...f(w5[0], 1), o: [x]}); });
    shuffle(w5).forEach(x => S.push(f(x, 2)));
    play(S, r => { save(a => { a.w = {...a.w}; w5.forEach(x => a.w[x.id] = (a.w[x.id] || 0) + 1); }); const left = s.words.some(x => !A().w[x.id]), n = KSETS[(KSETS.indexOf(s) + 1) % KSETS.length]; fin(r, {pics: w5, again: () => words(s), next: left ? null : `#p-abc-w-${n.id}`}); });
  }
  /* ten questions from things the child has already played with; animals and the first letters if there are too few */
  function test(){
    const a = A(), knownW = KSETS.flatMap(s => s.words).filter(w => a.w[w.id]), knownL = AZ.filter(x => a.l[x.id]);
    const W = [...shuffle(knownW), ...shuffle(KSETS[0].words.filter(w => !knownW.includes(w)))].slice(0, 7), L = [...shuffle(knownL), ...shuffle(GROUPS[0].filter(x => !knownL.includes(x)))].slice(0, 3);
    const S = [...W.map(x => ({k: 'find', x, o: others(KSETS.find(s => s.words.includes(x)).words, x, 2), ask: x.ask, test: true})), ...L.map(x => ({k: 'find', x, o: far(x, knownL.length > 3 ? knownL : AZ, 2), ask: `Find the letter ${x.L}.`, how: 'L', test: true}))];
    run++; root.innerHTML = `<main class="kz kplay kcen">${face('happy', 150)}<h1>My little test</h1>${ru('Послушай и нажми на картинку.')}<p class="tagline">Listen. Tap the picture.</p><button type="button" class="btn red karr" aria-label="Start">${ic('play', 34)}</button><p><a href="#p-abc">Back</a></p></main>`;
    root.querySelector('.karr').onclick = () => play(S, r => { save(a => { a.t = {r: r.right, n: S.length, d: today()}; }); fin(r, {score: `${r.right} of ${S.length}`, pics: W.slice(0, 4), again: test}); });
  }
  function fin({miss, right}, {pics, again, next, score}){
    run++; const n = score ? (right >= 9 ? 3 : right >= 6 ? 2 : 1) : miss <= 2 ? 3 : miss <= 5 ? 2 : 1; save(a => { a.s = (a.s || 0) + n; }); award(5); confetti(80); sfx('win'); 
    root.innerHTML = `<main class="kz kplay kcen">${face('proud', 130)}<div class="kstars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => `<span class="${i <= n ? 'on' : ''}" style="--i:${i}">★</span>`).join('')}</div><h1>Well done!</h1>${score ? `<p class="tagline">${score}</p>` : ''}<div class="kgot">${pics.map(x => `<button type="button" data-say="${attr(x.L ? letterSay(x) : x.w)}" aria-label="${x.w}"><span class="ke">${x.e}</span></button>`).join('')}</div>
      <div class="bar mid">${next ? `<a class="btn red kgo" href="${next}">${ic('arrow-right', 26)} Next</a>` : ''}<button type="button" class="btn ${next ? 'line' : 'red'} kgo" id="ag">${ic('rotate-ccw', 24)} Again</button><a class="btn line kgo" href="#p-abc">${ic('house', 24)} All games</a></div></main>`;
    root.querySelector('#ag').onclick = again; say('Well done!', 700);
  }

  /* ---- the ABC board: tap a letter and hear it, or hear them all ---- */
  function board(){
    run++; let on = false;
    root.innerHTML = `<main class="kz"><p class="kback"><a href="#p-abc">← ABC and animals</a></p><div class="bar"><h1 class="grow">ABC board</h1><button type="button" class="btn red" id="abcAll">${ic('play', 22)} <span>Say the ABC</span></button></div><div class="kboard">${AZ.map((x, i) => `<button type="button" class="c${i % 4}" data-i="${i}" aria-label="${x.L}, ${x.w}"><b>${x.L}<i>${x.l}</i></b><span class="ke">${x.e}</span><small>${x.w}</small></button>`).join('')}</div></main>`;
    const bs = [...root.querySelectorAll('.kboard button')], go = root.querySelector('#abcAll'), lit = i => bs.forEach((b, j) => b.classList.toggle('lit', i === j));
    const stop = () => { on = false; run++; go.innerHTML = `${ic('play', 22)} <span>Say the ABC</span>`; };
    bs.forEach((b, i) => b.onclick = () => { if (on) stop(); lit(i); speak(letterSay(AZ[i])); });
    go.onclick = () => { if (on) { stop(); lit(-1); return; } run++; on = true; go.innerHTML = `${ic('x', 22)} <span>Stop</span>`; let i = 0; const step = () => { if (i > 25) { stop(); lit(-1); return; } lit(i); bs[i].scrollIntoView({block: 'nearest', behavior: 'smooth'}); speak(AZ[i].L, step, 550); i++; }; step(); };
  }

  /* ---- balloons: pop every balloon with the letter you hear ---- */
  function pop(){
    const known = AZ.filter(x => A().l[x.id]), pool = known.length >= 4 ? known : GROUPS[0]; let n = 0; const ROUNDS = 5; const order = shuffle(pool).slice(0, ROUNDS); while (order.length < ROUNDS) order.push(pool[order.length % pool.length]);
    const miss = [0];
    const draw = () => { run++; if (n >= ROUNDS) return fin({miss: miss[0], right: ROUNDS}, {pics: order.slice(0, 4), again: pop});
      const x = order[n], bad = far(x, pool, 2), L = shuffle([x, x, x, ...bad, ...bad].slice(0, 7)), ask = `Find the letter ${x.L}.`; let left = 3;
      root.innerHTML = `<main class="kz kplay">${bar(n, ROUNDS)}<div class="kpoph">${ear(ask)}<span class="kleft" aria-label="3 to find">${'<i></i>'.repeat(3)}</span></div><div class="ksky">${L.map((y, i) => `<button type="button" class="kbal c${i % 4}" data-l="${y.L}" aria-label="${y.L}" style="--x:${i};--d:${-(i * 5.3 % 13).toFixed(1)}s;--t:${(13 + i % 3 * 2).toFixed(1)}s"><svg viewBox="0 0 80 104" aria-hidden="true"><path d="M40 84q-5 9 0 18" fill="none" stroke="#5d6b8a" stroke-width="2"/><path d="m34 86 6-8 6 8z"/><ellipse cx="40" cy="42" rx="36" ry="41"/><path d="M18 30q4-13 14-17" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/></svg><b class="kl">${y.L}</b></button>`).join('')}</div></main>`;
      say(ask); const dots = root.querySelectorAll('.kleft i');
      root.querySelectorAll('.kbal').forEach(b => b.onclick = () => {
        if (b.classList.contains('bang') || !left) return;
        if (b.dataset.l === x.L) { b.classList.add('bang'); sfx('ok'); dots[3 - left].classList.add('on'); left--; award(1); if (left) speak(x.L); else { later(() => speak(good[gi++ % 3], () => { n++; draw(); }), 300); } }
        else { miss[0]++; b.classList.add('shk'); setTimeout(() => b.classList.remove('shk'), 500); sfx('pop'); speak(b.dataset.l + '|' + ask); }
      }); };
    draw();
  }

  /* ---- find two: big and simple, six cards ---- */
  function memo(){
    run++; const a = A(), ws = shuffle(KSETS[0].words).sort((x, y) => (a.w[y.id] ? 1 : 0) - (a.w[x.id] ? 1 : 0)).slice(0, 3), cs = shuffle([...ws, ...ws]); let open = [], left = 3, tries = 0, busy = false;
    root.innerHTML = `<main class="kz kplay">${bar(0, 3)}<div class="kmem">${cs.map((c, i) => `<button type="button" class="kmc" data-i="${i}" aria-label="Card ${i + 1}"><span class="kf">${face('hi', 60)}</span><span class="ke">${c.e}</span></button>`).join('')}</div><p class="sr" role="status"></p></main>`;
    root.querySelectorAll('.kmc').forEach(b => b.onclick = () => {
      if (busy || b.classList.contains('up')) return; const c = cs[b.dataset.i]; b.classList.add('up'); b.setAttribute('aria-label', c.w); sfx('flip'); speak(c.w); open.push(b); if (open.length < 2) return;
      const [x, y] = open; open = []; tries++;
      if (cs[x.dataset.i] === cs[y.dataset.i]) { left--; award(1); later(() => { x.classList.add('ok'); y.classList.add('ok'); sfx('ok'); root.querySelector('.pz-bar .prog b').style.width = (3 - left) / 3 * 100 + '%'; }, 350); if (!left) later(() => fin({miss: Math.max(0, tries - 5), right: 3}, {pics: ws, again: memo}), 1700); }
      else { busy = true; later(() => { [x, y].forEach(z => { z.classList.remove('up'); z.setAttribute('aria-label', 'Card'); }); busy = false; }, 1900); }
    });
  }

  /* ---- write with a finger: follow the dots ---- */
  const NS = 'http://www.w3.org/2000/svg';
  function pen(el, c, x, done){
    const ps = PEN[c]; let si = 0, k = 0, down = false, over = false;
    el.innerHTML = `<div class="kpenh">${ear(x.L)}<span class="ke">${x.e}</span></div><svg class="kpen" viewBox="0 -4 100 144" role="img" aria-label="Write the letter ${c}"><path class="kln" d="M0 100H100M0 10H100"/>${ps.map(d => `<path class="kgh" d="${d}"/>`).join('')}${ps.map(d => `<path class="kin" d="${d}"/>`).join('')}${ps.map(d => `<path class="kdt" d="${d}"/>`).join('')}<circle class="khd" r="8"/></svg><div class="bar mid"><button type="button" class="ghost" id="pSee">${ic('eye', 20)} Show me</button><button type="button" class="ghost" id="pSkip">${ic('arrow-right', 20)} Skip</button></div>`;
    const svg = el.querySelector('.kpen'), ink = [...el.querySelectorAll('.kin')], dot = el.querySelector('.khd'), dts = [...el.querySelectorAll('.kdt')];
    const len = ink.map(p => p.getTotalLength()), pts = ink.map((p, i) => { const n = Math.max(1, Math.round(len[i] / 4)); return Array.from({length: n + 1}, (_, j) => p.getPointAtLength(len[i] * j / n)); });
    const show = () => { ink.forEach((p, i) => { const f = i < si ? 1 : i > si ? 0 : k / (pts[i].length - 1); p.style.strokeDasharray = `${len[i] * f + (f ? .1 : 0)} 9999`; p.style.opacity = f ? 1 : 0; dts[i].style.opacity = i === si ? 1 : 0; }); const q = pts[si]?.[k]; dot.style.display = q ? '' : 'none'; if (q) { dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y); } };
    const at = e => { const m = svg.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return p; };
    const move = e => { if (!down || over) return; const p = at(e), L = pts[si]; let moved = false;
      for (let g = 0; g < 4 && k < L.length - 1; g++) { let j = -1; for (let n = Math.min(L.length - 1, k + 4); n > k; n--) if (Math.hypot(L[n].x - p.x, L[n].y - p.y) < 13) { j = n; break; } if (j < 0) break; k = j; moved = true; }
      if (k >= L.length - 1 && Math.hypot(L.at(-1).x - p.x, L.at(-1).y - p.y) < 14) { si++; k = 0; down = false; sfx('tick'); if (si === ps.length) { over = true; svg.classList.add('ok'); sfx('ok'); award(1); later(() => speak(letterSay(x), done), 300); } moved = true; }
      if (moved) show(); };
    svg.onpointerdown = e => { if (over) return; e.preventDefault(); svg.classList.remove('demo'); const p = at(e), q = pts[si][k]; if (Math.hypot(q.x - p.x, q.y - p.y) < 20) { down = true; try { svg.setPointerCapture(e.pointerId); } catch(e){} move(e); } else { dot.classList.remove('bump'); void dot.getBoundingClientRect(); dot.classList.add('bump'); } };
    svg.onpointermove = move; svg.onpointerup = svg.onpointercancel = () => { down = false; };
    /* show me: the dot draws the letter once */
    el.querySelector('#pSee').onclick = () => { if (over) return; si = 0; k = 0; down = false; const r = ++run; const t = () => { if (r !== run || !svg.isConnected || down) return; k++; if (k > pts[si].length - 1) { si++; k = 0; } if (si >= ps.length) { later(() => { si = 0; k = 0; show(); }, 700); show(); return; } show(); setTimeout(t, 45); }; speak(x.L); show(); setTimeout(t, 200); };
    el.querySelector('#pSkip').onclick = () => { if (!over) done(); };
    show(); say(x.L);
  }
  function write(){
    run++; root.innerHTML = `<main class="kz"><p class="kback"><a href="#p-abc">← ABC and animals</a></p><h1>Write letters</h1><p class="tagline">Choose a letter. Start at the orange dot.</p>${ru('Выбери букву. Начни с оранжевой точки.')}<div class="kpick">${AZ.map((x, i) => `<button type="button" class="c${i % 4}" data-i="${i}" aria-label="Write ${x.L}">${x.L}<i>${x.l}</i></button>`).join('')}</div></main>`;
    root.querySelectorAll('.kpick button').forEach(b => b.onclick = () => { const i = Number(b.dataset.i), x = AZ[i]; play([{k: 'write', c: x.L, x}, {k: 'write', c: x.l, x}], r => fin(r, {pics: [x], again: () => b.onclick(), next: '#p-abc-write'})); });
  }

  return v => {
    const r = v.slice(6); // after "p-abc-"
    if (/^g[1-7]$/.test(r)) return group(Number(r[1]) - 1);
    if (r.startsWith('w-')) { const s = KSETS.find(s => s.id === r.slice(2)); return s ? words(s) : hub(); }
    const go = {board, pop, mem: memo, write, test}[r]; return go ? go() : hub();
  };
}
