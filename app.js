import { firebaseConfig } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInAnonymously, signInWithPopup, GoogleAuthProvider, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, doc, collection, setDoc, deleteDoc, getDoc, onSnapshot, query, where } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const $ = s => document.querySelector(s);
const root = $('#app'), banner = $('#banner'), navEl = $('#nav');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const norm = s => String(s ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?;:"]/g, '').replace(/\s+/g, ' ').trim();
const TYPES = {mc:'Multiple choice', gap:'Gap fill / short answer', write:'Writing (you mark it)'};
const GAP = /_{3,}/;
const say = (m, ms) => { banner.textContent = m || ''; if (ms) setTimeout(() => { if (banner.textContent === m) banner.textContent = ''; }, ms); };
const newCode = () => Array.from({length:5}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*32)]).join('');

if (!firebaseConfig || !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('PASTE')) {
  root.innerHTML = `<main><div class="empty"><h2>Almost there</h2><p>This website still needs its Firebase settings in <b>config.js</b>.</p></div></main>`;
  throw new Error('config missing');
}
const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const fs = initializeFirestore(fb, { ignoreUndefinedProperties: true });

/* --- tiny wrapper so the rest of the code stays simple --- */
const wrapDoc = s => ({ exists: s.exists(), id: s.id, data: () => s.data(), metadata: s.metadata });
const db = {
  doc: p => ({
    set: d => setDoc(doc(fs, p), d),
    delete: () => deleteDoc(doc(fs, p)),
    get: async () => wrapDoc(await getDoc(doc(fs, p))),
    onSnapshot: (cb, err) => onSnapshot(doc(fs, p), s => cb(wrapDoc(s)), err)
  }),
  collection: p => ({ onSnapshot: (cb, err) => onSnapshot(collection(fs, p), s => cb({ docs: s.docs.map(wrapDoc), metadata: s.metadata }), err) }),
  query: (p, field, op, val) => ({ onSnapshot: (cb, err) => onSnapshot(query(collection(fs, p), where(field, op, val)), s => cb({ docs: s.docs.map(wrapDoc), metadata: s.metadata }), err) })
};
const writers = {};
function write(path, data){
  const w = writers[path] ||= {busy:false, next:null};
  w.next = data;
  if (w.busy) return;
  w.busy = true;
  (async () => {
    while (w.next){ const d = w.next; w.next = null;
      try { await db.doc(path).set(d); }
      catch(e){ say(e.code === 'permission-denied' ? (teacher ? 'Not allowed to save that.' : 'Your class code has changed — please join the class again.') : 'Could not save: ' + (e.message || e)); }
    }
    w.busy = false;
    document.dispatchEvent(new CustomEvent('saved', {detail: path}));
  })();
}

/* --- state --- */
let me = null, teacher = false, teacherUid = undefined, myStudent = null;
let site = {}, klass = {};
let groups = new Map(), lives = new Map(), library = [], libDone = false;
let curGroup = null; try { curGroup = localStorage.getItem('group'); } catch(e){}
const gName = id => groups.get(id)?.name || 'class';
const gcode = () => groups.get(curGroup)?.code || '';
const liveDoc = () => 'live/' + (teacher ? curGroup : myStudent?.group);
const pickLive = () => { live = lives.get(curGroup) || {}; };
const groupList = () => [...groups.entries()].sort((a,b) => (a[1].level||'').localeCompare(b[1].level||'') || (a[1].name||'').localeCompare(b[1].name||''));
function groupSelect(){
  if (groups.size < 2) return groups.size ? `<span class="hint">Group: <b>${esc(gName(curGroup))}</b></span>` : '';
  return `<label class="gsel">Group <select id="gSel">${groupList().map(([id,g]) => `<option value="${esc(id)}" ${id===curGroup?'selected':''}>${esc(g.name)}${g.level?' ('+esc(g.level)+')':''}</option>`).join('')}</select></label>`;
}
function bindGroupSelect(){ const s = $('#gSel'); if (s) s.onchange = () => setGroup(s.value); }
function setGroup(id){ curGroup = id; try { localStorage.setItem('group', id); } catch(e){} pickLive(); route(); }
let tasks = new Map(), live = {}, answers = new Map(), grades = new Map(), students = new Map();
let myAns = {tasks:{}}, myAnsLoaded = false, myGrade = {tasks:{}};
let editing = null, showKeyOn = false;
let subs = [];
const stopSubs = () => { subs.forEach(u => { try { u(); } catch(e){} }); subs = []; };
const nameOf = id => (students.get(id)?.name) || 'Student';

/* ================ marking helpers ================ */
function autoMark(q, a){
  if (q.t === 'mc') return a === undefined || a === null || a === '' ? false : Number(a) === Number(q.k);
  if (q.t === 'gap') { if (!a) return false; return String(q.k||'').split('/').map(norm).filter(Boolean).includes(norm(a)); }
  return null;
}
const pts = q => Number(q.pts) > 0 ? Number(q.pts) : 1;
const maxOf = t => (t.qs||[]).reduce((s,q) => s + pts(q), 0);
const ansText = (q, a) => (a === undefined || a === null || a === '') ? '' : q.t === 'mc' ? ((q.o||[])[a] ?? '') : String(a);
const passageHTML = t => (t && t.text && String(t.text).trim()) ? `<div class="passage"><div class="ptag">Read</div><p>${esc(String(t.text).trim())}</p></div>` : '';
const keyText = q => q.t === 'mc' ? ((q.o||[])[q.k] ?? '') : q.t === 'gap' ? String(q.k||'').split('/')[0].trim() : '';
const curTask = () => live.taskId ? tasks.get(live.taskId) : null;

/* ================ routing ================ */
const TEACHER_VIEWS = ['live','tasks','homework','students','settings','preview','quiz'];
function route(){
  const v = location.hash.slice(1) || 'home';
  document.body.classList.remove('present');
  drawNav(v);
  if (v === 'join') return renderJoin();
  if (v === 'teacher') return renderTeacherLogin();
  if (v === 'class') return myStudent ? renderStudent(true) : (location.hash = 'join');
  if (!teacher && myStudent && v === 'homework') return renderStudentHomework();
  if (!teacher && myStudent && v.startsWith('hw-')) return renderStudentHw(v.slice(3));
  if (teacher && v.startsWith('hw-')) return renderHwMark(v.slice(3));
  if (TEACHER_VIEWS.includes(v)) {
    if (!teacher) return myStudent && v === 'homework' ? renderStudentHomework() : renderTeacherLogin();
    if (v === 'homework') return renderHomeworkT();
    if (v === 'quiz') return renderQuizHost();
    if (v === 'tasks') return renderTasks();
    if (v === 'students') return renderStudents();
    if (v === 'settings') return renderSettings();
    if (v === 'preview') return renderPreview();
    return renderLive();
  }
  renderHome();
}
addEventListener('hashchange', route);
const view = () => location.hash.slice(1) || 'home';
function drawNav(v){
  let items;
  if (teacher) items = [['live','Live class'],['tasks','Tasks'],['homework','Homework'],['students','Students & marks'],['settings','Settings'],['preview','Student view'],['out','Sign out']];
  else if (myStudent) { const todo = myHwList().filter(h => ['','w','n'].includes(hwStatus(h).k)).length; items = [['class','My class'],['homework', 'Homework' + (todo ? ` (${todo})` : '')],['leave','Leave']]; }
  else items = [['home','Home'],['join','Join class']];
  const cur = v.startsWith('hw-') ? 'homework' : v;
  navEl.innerHTML = items.map(([h,l]) => `<a href="#${h}" data-v="${h}" ${h===cur?'aria-current="page"':''}>${l}</a>`).join('');
  const out = navEl.querySelector('[data-v=out]'), leave = navEl.querySelector('[data-v=leave]');
  if (out) out.onclick = e => { e.preventDefault(); signOut(auth).then(() => { location.hash = 'home'; location.reload(); }); };
  if (leave) leave.onclick = async e => { e.preventDefault();
    if (leave.dataset.sure) { try { await db.doc('students/' + me).delete(); } catch(err){} await signOut(auth); location.hash = 'home'; location.reload(); }
    else { leave.dataset.sure = 1; leave.textContent = 'Tap again to leave'; setTimeout(() => { if (leave.isConnected){ delete leave.dataset.sure; leave.textContent = 'Leave'; } }, 3500); } };
  $('#brandName').textContent = site.name ? site.name : 'English class';
  document.title = (site.name || 'English class');
}

/* ================ HOME ================ */
const PLANE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><path d="M21.5 3.6 2.9 10.8c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.8.8.4 0 .6-.2.9-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.3-1.5ZM9 13.4l9.3-5.9c.4-.3.8-.1.5.2l-7.7 7-.3 3.3L9 13.4Z"/></svg>';
const tgUser = () => { const s = site; const raw = (s.telegram || (String(s.contact || '').match(/@([A-Za-z0-9_]{5,32})/) || [])[1] || '').replace(/^@/, '').trim(); return /^[A-Za-z0-9_]{5,32}$/.test(raw) ? raw : ''; };
function renderHome(){
  const s = site;
  const tg = tgUser();
  const tgBtn = cls => tg ? `<a class="tg ${cls}" href="https://t.me/${tg}" target="_blank" rel="noopener" aria-label="Message me on Telegram">${PLANE}<span>Message me on Telegram</span></a>` : '';
  root.innerHTML = `
  <section class="hero"><div class="in">
    <div><div class="eyebrow">Learn English with me</div><h1>${esc(s.headline || 'Learn English with me — live, together.')}</h1>
      <p class="tag">${esc(s.tagline || 'Join the class, answer the exercises on your phone or laptop, and get your marks straight away.')}</p>
      <div class="cta"><a class="y" href="#join">Join class</a>${tgBtn('')}${s.about ? `<a class="o" href="#home" id="toAbout">About me</a>` : ''}</div></div>
    <div class="note" aria-hidden="true">
      <div class="q">1. Yesterday I <span class="gapw">went</span> to school.<span class="m">✓</span></div><hr>
      <div class="q">2. She <span class="gapw">eated</span> pizza.<span class="m">✗ ate</span></div><hr>
      <div style="font-family:Caveat;font-size:34px;color:#d8231a">Good work! 1/2</div>
    </div>
  </div></section>
  <section class="feat">
    <div><div class="n">1</div><h3>Join with a code</h3><p>Your teacher gives you a short class code. Type your name and the code — no account needed.</p></div>
    <div><div class="n">2</div><h3>Answer live</h3><p>Exercises appear on your screen the moment your teacher sends them. Your answers save as you type.</p></div>
    <div><div class="n">3</div><h3>Get your mark</h3><p>Your teacher marks your work during the lesson and you see the result and comments right away.</p></div>
  </section>
  ${reviewsHTML()}
  <section class="about" id="about"><div class="in ab">
    <img class="me" src="teacher.jpg" width="600" height="600" alt="${esc(s.name || 'Your teacher')}">
    <div>
    <h2>${esc(s.aboutTitle || 'About your teacher')}</h2>
    <p>${esc(s.about || 'Your teacher can write a few words here about themselves and their classes from the Settings page.')}</p>
    ${s.contact && !(tg && String(s.contact).replace(/telegram\s*:?\s*/i,'').trim() === '@' + tg) ? `<p><b>Contact:</b> ${esc(s.contact)}</p>` : ''}
    ${tg ? `<p>${tgBtn('')}</p><p class="hint">Telegram: @${esc(tg)}</p>` : ''}
    </div>
  </div></section>
  <footer><div class="in"><span>© ${new Date().getFullYear()} ${esc(s.name || 'English class')}</span><a href="#teacher">Teacher sign-in</a></div></footer>
  ${tgBtn('float')}`;
  const ab = $('#toAbout'); if (ab) ab.onclick = e => { e.preventDefault(); $('#about').scrollIntoView({behavior: 'smooth'}); };
  if (!teacher) startPublicReviews();
  drawReviewList(); drawReviewForm();
}

/* ================ JOIN (students) ================ */
function renderJoin(){
  if (myStudent) { location.hash = 'class'; return; }
  root.innerHTML = `<main><form class="panel" id="jf">
    <h1>Join your class</h1>
    <p class="hint" style="margin:0">Type the class code or your personal code from your teacher.</p>
    <div><label for="jn">Your name</label><input id="jn" maxlength="40" autocomplete="name" required placeholder="e.g. Anna K."></div>
    <div><label for="jc">Code</label><input id="jc" class="code-in" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" required placeholder="ABCDE"></div>
    <p class="err" id="je" role="alert"></p>
    <button class="pri" type="submit" id="jb">Join</button>
  </form></main>`;
  const params = new URLSearchParams(location.search); if (params.get('code')) $('#jc').value = params.get('code');
  $('#jf').onsubmit = async e => {
    e.preventDefault();
    const name = $('#jn').value.trim().replace(/\s+/g,' ').slice(0,40), code = $('#jc').value.trim().toUpperCase();
    if (!name || !code) return;
    $('#jb').disabled = true; $('#je').textContent = '';
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      me = auth.currentUser.uid;
      const c = await db.doc('codes/' + code).get();
      if (!c.exists) { const e = new Error('bad code'); e.code = 'permission-denied'; throw e; }
      const group = c.data().group, pid = c.data().pid;
      const sd = { name, code, group, joined: Date.now(), ...(pid ? {pid} : {}) };
      await db.doc('students/' + me).set(sd);
      myStudent = sd;
      startStudent();
      location.hash = 'class';
    } catch(err) {
      $('#jb').disabled = false;
      $('#je').textContent = err.code === 'permission-denied' ? 'That class code is not right. Check it with your teacher.' : 'Could not join: ' + (err.message || err);
    }
  };
}

/* ================ TEACHER LOGIN / CLAIM ================ */
async function renderTeacherLogin(){
  if (teacher) { location.hash = 'live'; return; }
  const u = auth.currentUser;
  const signedGoogle = u && !u.isAnonymous;
  let claimed = teacherUid;
  if (signedGoogle && claimed === undefined) {
    try { const s = await db.doc('settings/teacher').get(); claimed = teacherUid = s.exists ? s.data().uid : null; } catch(e){ claimed = null; }
  }
  root.innerHTML = `<main><div class="panel">
    <h1>Teacher sign-in</h1>
    ${!signedGoogle ? `<p class="hint" style="margin:0">Sign in with the Google account you use for this website.</p><button class="pri" id="gs">Sign in with Google</button>`
      : claimed === null ? `<p>Signed in as <b>${esc(u.email)}</b>. This website has no teacher yet.</p><button class="red" id="claim">Make me the teacher of this website</button>`
      : `<p>Signed in as <b>${esc(u.email)}</b>, but this website belongs to a different teacher account.</p><button class="ghost" id="so">Sign out</button>`}
    <p class="err" id="te" role="alert"></p></div></main>`;
  $('#gs')?.addEventListener('click', async () => {
    try { if (u && u.isAnonymous) { await signOut(auth); } await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch(e){ $('#te').textContent = e.code === 'auth/unauthorized-domain' ? 'This web address is not yet allowed in Firebase (Authentication → Settings → Authorized domains).' : 'Sign-in did not finish: ' + (e.message || e); }
  });
  $('#so')?.addEventListener('click', () => signOut(auth).then(() => location.reload()));
  $('#claim')?.addEventListener('click', async () => {
    try {
      await db.doc('settings/teacher').set({ uid: u.uid, email: u.email || '' });
      const gid = uid(), code = newCode();
      await db.doc('groups/' + gid).set({ name: 'My class', level: '', code });
      await db.doc('codes/' + code).set({ group: gid });
      teacherUid = u.uid; becomeTeacher(); location.hash = 'settings';
    } catch(e){ $('#te').textContent = 'Could not claim: ' + (e.message || e); }
  });
}

/* ================ TEACHER: LIVE ================ */
function boardHTML(t, showKey){
  if (!t) return `<div class="board"><h2>No task on the board</h2><p class="ins">Open <b>Tasks</b> and press “Send to class” on an exercise. It appears here and on every student's screen at once.</p></div>`;
  return `<div class="board"><h2>${esc(t.title)}</h2>${t.ins?`<p class="ins">${esc(t.ins)}</p>`:''}${passageHTML(t)}<ol>${(t.qs||[]).map(q => {
    let p = esc(q.p);
    if (q.t==='gap' && GAP.test(q.p)) p = esc(q.p).replace(GAP, '<span class="gap"></span>');
    let extra = '';
    if (q.t==='mc') extra = `<div class="opts">${(q.o||[]).map((o,i) => `<span class="${showKey && i===Number(q.k)?'k':''}">${esc(o)}</span>`).join('')}</div>`;
    if (q.t==='gap' && showKey) extra = `<span class="key">${esc(keyText(q))}</span>`;
    return `<li>${p}${extra}</li>`;
  }).join('')}</ol></div>`;
}
function renderLive(){
  if (view() !== 'live') return;
  const t = curTask();
  const list = studentsFor(t);
  const done = list.filter(s => s.st === 'submitted').length;
  root.innerHTML = `<main>
  <div class="bar t"><div class="grow"><h1 style="font-size:clamp(26px,3.5vw,38px)">${t ? esc(t.title) : 'Live class'}</h1>
    <div class="bar" style="margin:6px 0 0">${groupSelect()}<span class="hint">Code: <b>${esc(gcode() || '…')}</b></span></div></div>
    ${t ? `<button id="bKey" class="ghost">${showKeyOn?'Hide answers':'Show answers'}</button>
    <button id="bLock" class="ghost">${live.locked?'Unlock answers':'Lock answers'}</button>
    <button id="bPres" class="pri">Present</button>
    ${quizQs(t).length ? '<button id="bQuiz" class="red">Quiz race</button><button id="bTeam" class="red">Team battle</button>' : ''}
    <button id="bClose" class="ghost">End task</button>` : ''}
  </div>
  <div class="live">
    <section>${boardHTML(t, showKeyOn)}</section>
    <aside class="side">
      ${t ? `<div class="bar"><div class="grow"><div class="stat" id="cnt">${done} / ${list.length}</div><div class="hint">handed in${live.locked?' · answers locked':''}</div>
      <div class="prog"><b id="pb" style="width:${list.length?done/list.length*100:0}%"></b></div></div>
      ${t.qs && !t.qs.some(q => q.t==='write') ? `<button id="bAuto" class="red">Return auto-marks</button>` : ''}</div>
      <div class="cards" id="cards"></div>` : `<div class="empty">Students who join with code <b>${esc(gcode())}</b> will appear here when you send a task.</div>`}
    </aside>
  </div></main>`;
  bindGroupSelect();
  if (!t) return;
  $('#bKey').onclick = () => { showKeyOn = !showKeyOn; renderLive(); };
  $('#bLock').onclick = () => write(liveDoc(), {...live, locked: !live.locked});
  $('#bClose').onclick = () => write(liveDoc(), {taskId: null, at: Date.now()});
  $('#bPres').onclick = togglePresent;
  $('#bQuiz')?.addEventListener('click', () => startQuiz(t.id));
  $('#bTeam')?.addEventListener('click', () => startQuiz(t.id, 20, 'teams'));
  const ba = $('#bAuto'); if (ba) ba.onclick = returnAll;
  cardEls = new Map(); cardTask = t.id;
  updateCards();
}
function togglePresent(){
  const on = !document.body.classList.contains('present');
  document.body.classList.toggle('present', on);
  try { if (on) document.documentElement.requestFullscreen?.().catch(()=>{}); else if (document.fullscreenElement) document.exitFullscreen?.().catch(()=>{}); } catch(e){}
  const b = $('#bPres'); if (b) b.textContent = on ? 'Stop presenting' : 'Present';
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('present')) togglePresent(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('present')) { document.body.classList.remove('present'); const b = $('#bPres'); if (b) b.textContent = 'Present'; } });

function studentsFor(t){
  if (!t) return [];
  const out = [], seenIds = new Set();
  const since = (live.at || 0) - 3*3600e3;
  for (const [id, d] of answers){
    if (students.get(id)?.group !== curGroup) continue;
    const e = d.tasks && d.tasks[t.id];
    if (e) { out.push({id, st: e.status || 'working', a: e.a || [], updated: e.updated || 0}); seenIds.add(id); }
    else if ((d.seen || 0) > since) { out.push({id, st: 'joined', a: [], updated: d.seen}); seenIds.add(id); }
  }
  for (const [id, s] of students) if (s.group === curGroup && !seenIds.has(id) && (s.joined || 0) > since) out.push({id, st: 'joined', a: []});
  out.sort((x,y) => nameOf(x.id).localeCompare(nameOf(y.id)));
  return out;
}
let cardEls = new Map(), cardTask = null;
function updateCards(){
  const t = curTask(), box = $('#cards');
  if (!t || !box || cardTask !== t.id) return;
  const list = studentsFor(t);
  const done = list.filter(s => s.st === 'submitted').length;
  const c = $('#cnt'); if (c) c.textContent = `${done} / ${list.length}`;
  const pb = $('#pb'); if (pb) pb.style.width = (list.length ? done/list.length*100 : 0) + '%';
  if (!list.length && !box.children.length) box.innerHTML = `<div class="empty" id="noone">Waiting for students… They go to this website, press <b>Join class</b> and type code <b>${esc(gcode())}</b>.</div>`;
  if (list.length) $('#noone')?.remove();
  list.forEach((s, idx) => {
    let el = cardEls.get(s.id);
    if (!el) { el = makeCard(t, s.id); cardEls.set(s.id, el); }
    if (box.children[idx] !== el) box.insertBefore(el, box.children[idx] || null);
    fillCard(el, t, s);
  });
  for (const [id, el] of cardEls) if (!list.some(s => s.id === id)) { el.remove(); cardEls.delete(id); }
}
function makeCard(t, sid){
  const el = document.createElement('div');
  el.className = 'sc';
  el.innerHTML = `<header><b class="nm"></b><span class="pill st"></span></header>
  <div class="rows">${(t.qs||[]).map((q,i) => `<div class="qa"><span class="hint">${i+1}.</span><span class="ans"></span>
    <input type="number" inputmode="decimal" min="0" max="${pts(q)}" step="0.5" aria-label="Points for question ${i+1} (out of ${pts(q)})"></div>`).join('')}</div>
  <div class="tot"><span class="stamp"></span><span class="hint sum"></span></div>
  <div class="tot"><input class="cm" placeholder="Comment for the student (optional)" aria-label="Comment"><button class="red ret">Return mark</button></div>`;
  for (const inp of el.querySelectorAll('input')) inp.addEventListener('input', () => { inp.dataset.dirty = '1'; sumCard(el, t); });
  el.querySelector('.ret').onclick = () => returnMark(t, sid, el);
  return el;
}
function fillCard(el, t, s){
  el.querySelector('.nm').textContent = nameOf(s.id);
  const g = (grades.get(s.id)?.tasks || {})[t.id];
  const pill = el.querySelector('.st');
  pill.textContent = g ? 'Marked' : s.st === 'submitted' ? 'Handed in' : s.st === 'joined' ? 'Not started' : 'Working…';
  pill.className = 'pill st ' + (g ? 'g' : s.st === 'submitted' ? 's' : s.st === 'working' ? 'w' : '');
  el.classList.toggle('sub', s.st === 'submitted' && !g); el.classList.toggle('done', !!g);
  (t.qs||[]).forEach((q,i) => {
    const row = el.querySelectorAll('.qa')[i]; if (!row) return;
    const at = ansText(q, s.a[i]);
    const span = row.querySelector('.ans');
    const m = autoMark(q, s.a[i]);
    span.textContent = at || '—'; span.classList.toggle('blank', !at);
    if (m !== null && at) {
      const k = document.createElement('span'); k.className = 'mk ' + (m ? 'y' : 'n'); k.textContent = m ? ' ✓' : ' ✗'; span.append(k);
      if (!m && keyText(q)) { const kk = document.createElement('span'); kk.className = 'hint'; kk.textContent = ' (' + keyText(q) + ')'; span.append(kk); }
    }
    const inp = row.querySelector('input');
    if (document.activeElement !== inp && !inp.dataset.dirty) inp.value = g && g.m ? (g.m[i] ?? '') : (m === null ? '' : (m ? pts(q) : 0));
  });
  const cm = el.querySelector('.cm');
  if (document.activeElement !== cm && !cm.dataset.dirty) cm.value = g?.c || '';
  el.querySelector('.stamp').textContent = g ? `${g.score}/${g.max}` : '';
  el.querySelector('.ret').textContent = g ? 'Update mark' : 'Return mark';
  sumCard(el, t);
}
function sumCard(el, t){
  let s = 0, blank = 0;
  el.querySelectorAll('.qa input').forEach(i => { if (i.value === '') blank++; else s += Number(i.value) || 0; });
  el.querySelector('.sum').textContent = `Total ${s} / ${maxOf(t)}` + (blank ? ` · ${blank} to mark` : '');
}
function gradeDoc(sid, tid, g){
  const cur = grades.get(sid) || {tasks:{}};
  const next = {...cur, tasks: {...(cur.tasks || {}), [tid]: g}};
  grades.set(sid, next);
  write('grades/' + sid, next);
}
function returnMark(t, sid, el){
  const m = [...el.querySelectorAll('.qa input')].map((i, ix) => Math.max(0, Math.min(pts(t.qs[ix]), Number(i.value) || 0)));
  const score = m.reduce((a,b) => a + b, 0);
  gradeDoc(sid, t.id, {m, score, max: maxOf(t), c: el.querySelector('.cm').value.trim(), at: Date.now()});
  el.querySelectorAll('input').forEach(i => delete i.dataset.dirty);
  const s = studentsFor(t).find(x => x.id === sid); if (s) fillCard(el, t, s);
}
function returnAll(){
  const t = curTask(); if (!t) return;
  let n = 0;
  for (const s of studentsFor(t)) {
    if (s.st !== 'submitted' || (grades.get(s.id)?.tasks || {})[t.id]) continue;
    const m = t.qs.map((q,i) => autoMark(q, s.a[i]) ? pts(q) : 0);
    gradeDoc(s.id, t.id, {m, score: m.reduce((a,b) => a + b, 0), max: maxOf(t), c: '', at: Date.now()}); n++;
  }
  say(n ? `Returned marks to ${n} student${n > 1 ? 's' : ''}.` : 'No new hand-ins to mark yet.', 4000);
  updateCards();
}

/* ================ TEACHER: TASKS ================ */
let levelFilter = 'all';
function renderTasks(){
  if (view() !== 'tasks') return;
  const g = groups.get(curGroup);
  const levels = [...new Set([...tasks.values()].map(t => (t.level || '').trim()).filter(Boolean))].sort();
  if (levelFilter !== 'all' && levelFilter !== '' && !levels.includes(levelFilter)) levelFilter = 'all';
  const list = [...tasks.values()].filter(t => levelFilter === 'all' || (t.level || '') === levelFilter)
    .sort((a,b) => (b.lesson ?? -1) - (a.lesson ?? -1) || (b.created||0) - (a.created||0));
  const send = 'Send to ' + gName(curGroup);
  root.innerHTML = `<main><div class="bar"><h1 class="grow" style="font-size:clamp(26px,3.5vw,38px)">Tasks</h1>${groupSelect()}<button class="pri" id="bNew">New task</button></div>
  ${levels.length ? `<div class="bar chips" role="group" aria-label="Filter by level"><span class="hint">Level:</span>${['all', ...levels].map(l => `<button class="${l===levelFilter?'pri':'ghost'}" data-lv="${esc(l)}">${l==='all'?'All':esc(l)}</button>`).join('')}${g?.level ? `<span class="hint">This group is ${esc(g.level)}</span>` : ''}</div>` : ''}
  ${list.length ? `<div class="tgrid">${list.map(t => `<div class="tc ${live.taskId===t.id?'on':''}">
    <h3>${esc(t.title || 'Untitled')}</h3>
    <div class="hint">${t.level ? `<b>${esc(t.level)}</b> · ` : ''}${(t.qs||[]).length} question${(t.qs||[]).length===1?'':'s'} · ${maxOf(t)} points${t.src==='lesson' ? ' · from your lessons' : ''}</div>
    ${live.taskId===t.id ? '<span class="pill g" style="align-self:start">On the board now</span>' : ''}
    <div class="row"><button class="red" data-push="${esc(t.id)}">${live.taskId===t.id?'Re-send':esc(send)}</button>${quizQs(t).length ? `<button class="ghost" data-quiz="${esc(t.id)}">Quiz race</button><button class="ghost" data-team="${esc(t.id)}">Team battle</button>` : ''}<button class="ghost" data-hw="${esc(t.id)}">Set as homework</button><button class="ghost" data-edit="${esc(t.id)}">Edit</button><button class="ghost" data-dup="${esc(t.id)}">Copy</button><button class="ghost" data-del="${esc(t.id)}">Delete</button></div>
  </div>`).join('')}</div>` : `<div class="empty">No tasks ${levelFilter==='all'?'yet':'at this level'}. Press <b>New task</b>, or ask Claude for your next lesson — its exercises appear here by themselves.</div>`}
  <div id="edWrap"></div></main>`;
  bindGroupSelect();
  root.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { levelFilter = b.dataset.lv; renderTasks(); });
  $('#bNew').onclick = () => openEditor({id: uid(), title:'', ins:'', level: g?.level || '', qs:[{t:'mc', p:'', o:['','',''], k:0, pts:1}]});
  root.querySelectorAll('[data-push]').forEach(b => b.onclick = () => { if (!curGroup) { say('Make a group in Settings first.', 4000); return; } write(liveDoc(), {taskId: b.dataset.push, at: Date.now(), locked: false}); showKeyOn = false; location.hash = 'live'; });
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openEditor(structuredClone(tasks.get(b.dataset.edit))));
  root.querySelectorAll('[data-quiz]').forEach(b => b.onclick = () => startQuiz(b.dataset.quiz));
  root.querySelectorAll('[data-team]').forEach(b => b.onclick = () => startQuiz(b.dataset.team, 20, 'teams'));
  root.querySelectorAll('[data-hw]').forEach(b => b.onclick = () => { const t = tasks.get(b.dataset.hw); openHwEditor({id: uid(), title: t.title, ins: t.ins || '', text: t.text || '', due: '', groups: curGroup ? [curGroup] : [], pids: [], qs: structuredClone(t.qs || [])}); });
  root.querySelectorAll('[data-dup]').forEach(b => b.onclick = () => { const c = structuredClone(tasks.get(b.dataset.dup)); c.id = uid(); c.title = (c.title || '') + ' (copy)'; c.created = Date.now(); delete c.src; write('tasks/' + c.id, c); });
  root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (b.dataset.sure) { db.doc('tasks/' + b.dataset.del).delete().catch(e => say('Could not delete: ' + e.message)); for (const [gid, l] of lives) if (l.taskId === b.dataset.del) write('live/' + gid, {taskId: null, at: Date.now()}); }
    else { b.dataset.sure = 1; b.textContent = 'Sure? Delete'; b.className = 'red'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; b.className = 'ghost'; } }, 3500); }
  });
  if (editing) drawEditor();
}

function openEditor(t){ editing = t; drawEditor(); $('#edWrap')?.scrollIntoView({behavior:'smooth', block:'start'}); }
function snapshotEditor(){
  const ed = $('#ed'); if (!ed || !editing) return;
  editing.title = $('#eT').value; editing.ins = $('#eI').value; editing.level = $('#eL').value; editing.text = $('#eTx').value;
  editing.qs = [...ed.querySelectorAll('.qe')].map(el => {
    const t = el.querySelector('.qt').value, p = el.querySelector('.qp').value, pt = Number(el.querySelector('.qpts').value) || 1;
    if (t === 'mc') {
      const lines = el.querySelector('.qo').value.split('\n').map(s => s.trim()).filter(Boolean);
      let k = lines.findIndex(l => l.startsWith('*')); if (k < 0) k = 0;
      return {t, p, o: lines.map(l => l.replace(/^\*\s*/, '')), k, pts: pt};
    }
    if (t === 'gap') return {t, p, k: el.querySelector('.qk').value, pts: pt};
    return {t, p, pts: pt};
  });
  try { sessionStorage.setItem('draft', JSON.stringify(editing)); } catch(e){}
}
function drawEditor(){
  const w = $('#edWrap'); if (!w || !editing) return;
  const t = editing;
  w.innerHTML = `<form class="ed" id="ed">
    <h2 style="font-size:26px">${tasks.has(t.id) ? 'Edit task' : 'New task'}</h2>
    <div><label for="eT">Title</label><input id="eT" value="${esc(t.title)}" placeholder="e.g. Past simple — irregular verbs"></div>
    <div class="meta"><div><label for="eI">Instructions for students</label><input id="eI" value="${esc(t.ins)}" placeholder="e.g. Choose the correct form."></div>
    <div><label for="eL">Level (optional)</label><input id="eL" value="${esc(t.level)}" placeholder="A2"></div></div>
    <div><label for="eTx">Reading text (optional — shown in its own box above the questions)</label><textarea id="eTx" rows="5" placeholder="Paste a story or text here, if the questions are about a reading.">${esc(t.text||'')}</textarea></div>
    <div id="qs" style="display:grid;gap:12px">${(t.qs||[]).map((q,i) => qEditor(q,i)).join('')}</div>
    <div class="bar"><button type="button" class="ghost" data-add="mc">+ Multiple choice</button><button type="button" class="ghost" data-add="gap">+ Gap fill</button><button type="button" class="ghost" data-add="write">+ Writing</button></div>
    <div class="bar"><button class="pri" type="submit">Save task</button><button class="red" type="button" id="eSP">Save and send to class</button><button class="ghost" type="button" id="eX">Cancel</button><span class="hint" id="eMsg"></span></div>
  </form>`;
  const ed = $('#ed');
  ed.addEventListener('input', snapshotEditor);
  ed.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { snapshotEditor(); const ty = b.dataset.add; editing.qs.push(ty==='mc' ? {t:'mc',p:'',o:['','',''],k:0,pts:1} : ty==='gap' ? {t:'gap',p:'',k:'',pts:1} : {t:'write',p:'',pts:5}); drawEditor(); $('#qs').lastElementChild?.querySelector('.qp')?.focus(); });
  ed.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { snapshotEditor(); editing.qs.splice(Number(b.dataset.rm), 1); drawEditor(); });
  ed.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { snapshotEditor(); const i = Number(b.dataset.up); if (i > 0) { [editing.qs[i-1], editing.qs[i]] = [editing.qs[i], editing.qs[i-1]]; drawEditor(); } });
  ed.querySelectorAll('.qt').forEach(s => s.onchange = () => { snapshotEditor(); const q = editing.qs[Number(s.dataset.i)]; if (q.t === 'mc' && !q.o) { q.o = ['','','']; q.k = 0; } drawEditor(); });
  const save = push => {
    snapshotEditor();
    const t = editing;
    if (!t.title.trim()) { $('#eMsg').textContent = 'Give the task a title.'; $('#eT').focus(); return; }
    if (!t.qs.length) { $('#eMsg').textContent = 'Add at least one question.'; return; }
    const bad = t.qs.findIndex(q => !q.p.trim() || (q.t === 'mc' && q.o.length < 2));
    if (bad >= 0) { $('#eMsg').textContent = `Question ${bad+1} needs a prompt${t.qs[bad].t==='mc' ? ' and at least two options' : ''}.`; return; }
    const d = {id: t.id, title: t.title.trim(), ins: t.ins.trim(), text: (t.text||'').trim(), level: t.level.trim(), qs: t.qs, created: t.created || Date.now(), updated: Date.now()};
    write('tasks/' + t.id, d); tasks.set(t.id, d);
    if (push) { write(liveDoc(), {taskId: t.id, at: Date.now(), locked: false}); showKeyOn = false; }
    editing = null; try { sessionStorage.removeItem('draft'); } catch(e){}
    if (push) location.hash = 'live'; else renderTasks();
  };
  ed.onsubmit = e => { e.preventDefault(); save(false); };
  $('#eSP').onclick = () => save(true);
  $('#eX').onclick = () => { editing = null; try { sessionStorage.removeItem('draft'); } catch(e){} w.innerHTML = ''; };
}
function qEditor(q, i){
  const body = q.t === 'mc'
    ? `<div><label for="o${i}">Options — one per line, put * before the correct one</label><textarea class="qo" id="o${i}" rows="4" placeholder="went&#10;*goed&#10;gone">${esc((q.o||[]).map((o,j) => (j===Number(q.k)?'*':'') + o).join('\n'))}</textarea></div>`
    : q.t === 'gap'
    ? `<div><label for="k${i}">Correct answer — separate accepted alternatives with /</label><input class="qk" id="k${i}" value="${esc(q.k)}" placeholder="went / had gone"></div>`
    : `<p class="hint" style="margin:0">Students write freely; you give the points when marking.</p>`;
  return `<div class="qe"><div class="top"><b>Q${i+1}</b><select class="qt" data-i="${i}" aria-label="Question type">${Object.entries(TYPES).map(([k,v]) => `<option value="${k}" ${q.t===k?'selected':''}>${v}</option>`).join('')}</select>
    <span style="margin-left:auto"></span><button type="button" class="ghost" data-up="${i}" aria-label="Move question up" ${i?'':'disabled'}>↑</button><button type="button" class="ghost" data-rm="${i}">Remove</button></div>
    <div class="two"><div><label for="p${i}">${q.t==='gap' ? 'Sentence — type ___ where the gap goes' : 'Question'}</label><textarea class="qp" id="p${i}" rows="2">${esc(q.p)}</textarea></div>
    <div><label for="pt${i}">Points</label><input class="qpts" id="pt${i}" type="number" min="0.5" step="0.5" value="${esc(pts(q))}"></div></div>
    ${body}</div>`;
}

/* ================ TEACHER: STUDENTS & MARKS ================ */
function renderStudents(){
  if (view() !== 'students') return;
  const studs = [...students.entries()].filter(([,s]) => s.group === curGroup).sort((a,b) => (a[1].name||'').localeCompare(b[1].name||''));
  const graded = [...tasks.values()].filter(t => studs.some(([id]) => (grades.get(id)?.tasks || {})[t.id])).sort((a,b) => (a.created||0) - (b.created||0));
  const hwCols = [...homework.values()].filter(h => studs.some(([id, st]) => hwGrades.has(subId(h.id, st.pid || id)))).sort((a,b) => (a.due||'').localeCompare(b.due||''));
  root.innerHTML = `<main><div class="bar"><h1 class="grow" style="font-size:clamp(26px,3.5vw,38px)">Students & marks</h1>${groupSelect()}<span class="hint">${studs.length} student${studs.length===1?'':'s'} · code <b>${esc(gcode())}</b></span></div>
  ${studs.length ? `<div class="scroll"><table class="gb"><thead><tr><th>Student</th>${graded.map(t => `<th>${esc(t.title)}</th>`).join('')}${hwCols.map(h => `<th>HW: ${esc(h.title)}</th>`).join('')}<th></th></tr></thead><tbody>
  ${studs.map(([id, s]) => `<tr><td><b>${esc(s.name)}</b></td>${graded.map(t => { const g = (grades.get(id)?.tasks || {})[t.id]; return `<td class="s">${g ? esc(g.score) + '/' + esc(g.max) : ''}</td>`; }).join('')}${hwCols.map(h => { const g = hwGrades.get(subId(h.id, s.pid || id)); return `<td class="s">${g ? esc(g.score) + '/' + esc(g.max) : ''}</td>`; }).join('')}
    <td><button class="ghost" data-rm="${esc(id)}">Remove</button></td></tr>`).join('')}
  </tbody></table></div><p class="hint">Removing a student signs them out. They can join again with the group's code.</p>`
  : `<div class="empty">No students in this group yet. Give them the web address and code <b>${esc(gcode())}</b>.</div>`}
  ${profilesHTML()}</main>`;
  bindGroupSelect(); bindProfiles();
  root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    if (b.dataset.sure) db.doc('students/' + b.dataset.rm).delete().catch(e => say('Could not remove: ' + e.message));
    else { b.dataset.sure = 1; b.textContent = 'Sure?'; b.className = 'red'; }
  });
}


/* ================ TEACHER: SETTINGS ================ */
function renderSettings(){
  if (view() !== 'settings') return;
  const act = document.activeElement;
  if (act && act.closest && act.closest('#setf, #grps, #pcodes') && /INPUT|TEXTAREA|SELECT/.test(act.tagName)) return;
  const s = site;
  const link = location.origin + location.pathname;
  root.innerHTML = `<main><h1 style="font-size:clamp(26px,3.5vw,38px);margin-bottom:18px">Settings</h1>
  <div class="ed" style="margin-top:0" id="grps">
    <h2 style="font-size:22px">Groups and class codes</h2>
    <p class="hint" style="margin:0">Make one group for each level or class. Each group has its own code, so a task you send only reaches that group. Students go to <b>${esc(link)}</b>, press <b>Join class</b> and type their group's code.</p>
    ${groupList().map(([id, g]) => `<div class="grow-row qe" data-g="${esc(id)}">
      <div class="meta"><div><label>Group name</label><input class="gN" maxlength="40" value="${esc(g.name)}"></div><div><label>Level</label><input class="gL" maxlength="12" value="${esc(g.level)}" placeholder="A1"></div></div>
      <div class="bar"><span class="codebox" style="font-size:34px">${esc(g.code)}</span><span class="grow"></span>
        <button class="ghost gSave">Save</button><button class="ghost gCopy">Copy join link</button><button class="ghost gNew">New code</button><button class="ghost gDel">Delete</button></div>
      <p class="hint" style="margin:0">Join link: ${esc(link)}?code=${esc(g.code)}#join</p>
    </div>`).join('')}
    <form class="bar" id="gAdd"><div class="grow"><label for="nN">New group name</label><input id="nN" maxlength="40" placeholder="e.g. Teens A2"></div><div style="width:110px"><label for="nL">Level</label><input id="nL" maxlength="12" placeholder="A2"></div><button class="pri" type="submit" style="align-self:end">Add group</button></form>
  </div>
  <form class="ed set" id="setf">
    <h2 style="font-size:22px">Your home page</h2>
    <div><label for="sN">Site name (shown at the top)</label><input id="sN" maxlength="60" value="${esc(s.name)}" placeholder="e.g. English with Ms Lee"></div>
    <div><label for="sH">Big headline</label><input id="sH" maxlength="100" value="${esc(s.headline)}" placeholder="Learn English with me — live, together."></div>
    <div><label for="sT">Short line under the headline</label><textarea id="sT" rows="2" maxlength="240">${esc(s.tagline)}</textarea></div>
    <div><label for="sAT">About section title</label><input id="sAT" maxlength="80" value="${esc(s.aboutTitle)}" placeholder="About your teacher"></div>
    <div><label for="sA">About you and your classes</label><textarea id="sA" rows="6" maxlength="2000">${esc(s.about)}</textarea></div>
    <div><label for="sTg">Telegram username (adds a "Message me on Telegram" button)</label><input id="sTg" maxlength="33" value="${esc(s.telegram || tgUser())}" placeholder="@yourname" autocapitalize="off" spellcheck="false"></div>
    <div><label for="sC">Other contact (optional, shown publicly)</label><input id="sC" maxlength="120" value="${esc(s.contact)}"></div>
    <div class="bar"><button class="pri" type="submit">Save home page</button><a href="#home" class="hint">See the home page</a><span class="hint" id="sMsg"></span></div>
  </form>
  ${teacherReviewsHTML()}</main>`;
  bindTeacherReviews();
  root.querySelectorAll('[data-g]').forEach(row => {
    const id = row.dataset.g, g = () => groups.get(id) || {};
    row.querySelector('.gSave').onclick = () => { write('groups/' + id, {...g(), name: row.querySelector('.gN').value.trim() || 'Group', level: row.querySelector('.gL').value.trim()}); say('Group saved.', 2000); };
    row.querySelector('.gCopy').onclick = async () => { try { await navigator.clipboard.writeText(`${link}?code=${g().code}#join`); say('Join link copied.', 2500); } catch(e){ say('Copy did not work — select the link instead.', 3000); } };
    row.querySelector('.gNew').onclick = async e => { const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? Group must rejoin'; return; }
      const old = g().code, code = newCode();
      try { await db.doc('codes/' + code).set({group: id}); await db.doc('groups/' + id).set({...g(), code}); if (old) await db.doc('codes/' + old).delete(); } catch(err){ say('Could not change code: ' + err.message); } };
    row.querySelector('.gDel').onclick = async e => { const b = e.currentTarget;
      if (groups.size < 2) { say('Keep at least one group.', 3000); return; }
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? Delete group'; b.className = 'red gDel'; return; }
      try { if (g().code) await db.doc('codes/' + g().code).delete(); await db.doc('groups/' + id).delete(); await db.doc('live/' + id).delete(); } catch(err){ say('Could not delete: ' + err.message); } };
  });
  $('#gAdd').onsubmit = async e => {
    e.preventDefault();
    const name = $('#nN').value.trim(), level = $('#nL').value.trim();
    if (!name) { $('#nN').focus(); return; }
    const gid = uid(), code = newCode();
    try { await db.doc('codes/' + code).set({group: gid}); await db.doc('groups/' + gid).set({name, level, code}); if (!curGroup) setGroup(gid); }
    catch(err){ say('Could not add group: ' + err.message); }
  };
  $('#setf').onsubmit = e => {
    e.preventDefault();
    const d = {name: $('#sN').value.trim(), headline: $('#sH').value.trim(), tagline: $('#sT').value.trim(), aboutTitle: $('#sAT').value.trim(), about: $('#sA').value.trim(), contact: $('#sC').value.trim(), telegram: $('#sTg').value.trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '')};
    site = {...site, ...d}; write('settings/site', site); $('#sMsg').textContent = 'Saved ✓'; drawNav('settings');
  };
}


/* ================ TEACHER: PREVIEW ================ */
function renderPreview(){
  if (view() !== 'preview') return;
  root.innerHTML = `<main><p class="hint" style="text-align:center">This is what students see right now. Nothing you type here is saved.</p><div id="stu"></div></main>`;
  drawStudentTask($('#stu'), curTask(), {preview: true});
}

/* ================ STUDENT ================ */
let stuDrawn = null, saveT = null;
function renderStudent(force){
  if (view() !== 'class') return;
  if (gameActive()) { ensureGameJoin(); if (force) stuDrawn = null; renderStudentGame(); return; }
  if (String(stuDrawn || '').split(':').length > 2) { stuDrawn = null; clearInterval(quizTimer); quizTimer = null; }
  const t = curTask();
  const key = t ? t.id + ':' + (t.updated || 0) : 'none';
  if (!force && stuDrawn === key && $('#stu')) { updateStudentStatus(); return; }
  stuDrawn = key;
  root.innerHTML = `<main><p class="hint" style="text-align:center;margin:0 0 12px">Hi, <b>${esc(myStudent?.name)}</b></p><div id="stu"></div></main>`;
  drawStudentTask($('#stu'), t, {});
}
function drawStudentTask(box, t, {preview}){
  if (!t) {
    box.innerHTML = `<div class="st"><div class="wait"><div class="dot"></div><h2 style="font-size:32px">Waiting for your teacher</h2><p class="hint">Your next task will appear here by itself. Keep this page open.</p></div>${preview ? '' : marksHTML()}</div>`;
    return;
  }
  const mine = preview ? {} : (myAns.tasks[t.id] || {});
  const a = mine.a ? [...mine.a] : [];
  box.innerHTML = `<div class="st">
    <div class="sth"><h2>${esc(t.title)}</h2>${t.ins ? `<p style="font-size:18px;margin:10px 0 0">${esc(t.ins)}</p>` : ''}</div>
    ${passageHTML(t)}
    <div id="res"></div>
    <form id="sf">${(t.qs||[]).map((q,i) => sqHTML(q, i, a[i])).join('')}
    <div class="bar"><button class="pri" type="submit" id="sSub">Hand in</button><span class="save" id="sSave" role="status"></span></div></form>
    ${preview ? '' : marksHTML()}</div>`;
  const f = box.querySelector('#sf');
  const collect = () => (t.qs||[]).map((q,i) => {
    if (q.t === 'mc') { const c = f.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : null; }
    return f.querySelector(`#a${i}`)?.value ?? '';
  });
  f.addEventListener('input', () => {
    if (preview) return;
    $('#sSave').textContent = 'Saving…';
    clearTimeout(saveT);
    saveT = setTimeout(() => saveMine(t.id, {a: collect(), status: 'working', updated: Date.now()}), 700);
  });
  f.onsubmit = e => {
    e.preventDefault();
    if (preview) { $('#sSave').textContent = 'Preview only — not handed in.'; return; }
    clearTimeout(saveT);
    const cur = myAns.tasks[t.id] || {};
    if (cur.status === 'submitted') saveMine(t.id, {...cur, a: collect(), status: 'working', updated: Date.now()});
    else saveMine(t.id, {a: collect(), status: 'submitted', updated: Date.now(), at: Date.now()});
  };
  if (!preview) updateStudentStatus();
}
function sqHTML(q, i, a){
  let inner;
  if (q.t === 'mc') {
    inner = `<div class="p">${i+1}. ${esc(q.p)}</div><div class="ch" role="radiogroup">${(q.o||[]).map((o,j) => `<label><input type="radio" name="q${i}" value="${j}" ${a !== null && a !== undefined && a !== '' && Number(a) === j ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div>`;
  } else if (q.t === 'gap') {
    const field = `<input id="a${i}" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(a || '')}" aria-label="Answer for question ${i+1}">`;
    inner = GAP.test(q.p) ? `<div class="p">${i+1}. ${esc(q.p).replace(GAP, field)}</div>` : `<div class="p">${i+1}. ${esc(q.p)}</div>${field}`;
  } else {
    inner = `<div class="p">${i+1}. ${esc(q.p)}</div><textarea id="a${i}" rows="6" aria-label="Your writing for question ${i+1}">${esc(a || '')}</textarea><div class="hint" id="wc${i}"></div>`;
  }
  return `<div class="sq" data-i="${i}">${inner}<div class="fbw"></div></div>`;
}
function saveMine(tid, entry){
  myAns = {...myAns, tasks: {...myAns.tasks, [tid]: entry}};
  updateStudentStatus();
  whenLoaded(() => write('answers/' + me, myAns));
}
let loadedCbs = [];
const whenLoaded = fn => myAnsLoaded ? fn() : loadedCbs.push(fn);
function updateStudentStatus(){
  const t = curTask(); if (!t || teacher) return;
  const f = $('#sf'); if (!f) return;
  const e = myAns.tasks[t.id] || {};
  const g = (myGrade.tasks || {})[t.id];
  const locked = !!live.locked || !!g || e.status === 'submitted';
  f.querySelectorAll('input,textarea').forEach(x => x.disabled = locked);
  const sub = $('#sSub'), sv = $('#sSave');
  if (g) { sub.hidden = true; sv.textContent = ''; }
  else if (e.status === 'submitted') { sub.hidden = false; sub.textContent = 'Change my answers'; sub.className = 'ghost'; sub.disabled = !!live.locked; sv.textContent = 'Handed in ✓ Your teacher can see your answers.'; }
  else { sub.hidden = false; sub.textContent = 'Hand in'; sub.className = 'pri'; sub.disabled = !!live.locked; if (live.locked) sv.textContent = 'Your teacher has locked answers.'; else if (/Handed in|locked/.test(sv.textContent)) sv.textContent = ''; }
  (t.qs||[]).forEach((q,i) => { if (q.t === 'write') { const ta = $('#a'+i), wc = $('#wc'+i); if (ta && wc) { const n = (ta.value.trim().match(/\S+/g) || []).length; wc.textContent = n + ' word' + (n === 1 ? '' : 's'); } } });
  const res = $('#res');
  if (g) {
    res.innerHTML = `<div class="res"><div class="big">${esc(g.score)}/${esc(g.max)}</div><div class="cm"></div></div>`;
    res.querySelector('.cm').textContent = g.c || (g.score === g.max ? 'Excellent — full marks!' : 'Marked. Check the corrections below.');
    (t.qs||[]).forEach((q,i) => {
      const w = f.querySelector(`.sq[data-i="${i}"] .fbw`); if (!w) return;
      const got = g.m ? g.m[i] : 0, full = pts(q), ok = got >= full;
      w.innerHTML = `<div class="fb ${ok ? 'y' : ''}"></div>`;
      w.firstChild.textContent = (ok ? '✓ ' : '✗ ') + `${got ?? 0}/${full}` + (!ok && keyText(q) ? ` — answer: ${keyText(q)}` : '');
    });
  } else { res.innerHTML = ''; f.querySelectorAll('.fbw').forEach(w => w.innerHTML = ''); }
  const mk = $('#marks'); if (mk) mk.outerHTML = marksHTML();
}
function marksHTML(){
  const list = Object.entries(myGrade.tasks || {}).sort((a,b) => (b[1].at||0) - (a[1].at||0));
  if (!list.length) return '<div id="marks"></div>';
  return `<div class="marks" id="marks"><h3 style="font-size:20px">Your marks</h3><ul>${list.map(([tid,g]) => `<li><span>${esc(tasks.get(tid)?.title || 'Task')}</span><b class="mk n">${esc(g.score)}/${esc(g.max)}</b></li>`).join('')}</ul></div>`;
}
document.addEventListener('saved', e => { if (!teacher && e.detail === 'answers/' + me) { const sv = $('#sSave'); if (sv && sv.textContent === 'Saving…') sv.textContent = 'Saved'; } });
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('#sf textarea')) updateStudentStatus(); });

/* ================ SHARED QUESTION EDITOR HELPERS ================ */
function parseQs(box){
  return [...box.querySelectorAll('.qe')].map(el => {
    const t = el.querySelector('.qt').value, p = el.querySelector('.qp').value, pt = Number(el.querySelector('.qpts').value) || 1;
    if (t === 'mc') {
      const lines = el.querySelector('.qo').value.split('\n').map(s => s.trim()).filter(Boolean);
      let k = lines.findIndex(l => l.startsWith('*')); if (k < 0) k = 0;
      return {t, p, o: lines.map(l => l.replace(/^\*\s*/, '')), k, pts: pt};
    }
    if (t === 'gap') return {t, p, k: el.querySelector('.qk').value, pts: pt};
    return {t, p, pts: pt};
  });
}
const fmtDue = d => { if (!d) return 'No due date'; const x = new Date(d + 'T00:00'); return isNaN(x) ? d : x.toLocaleDateString(undefined, {weekday:'short', day:'numeric', month:'short'}); };
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
const isLate = (due, at) => { if (!due) return false; const end = new Date(due + 'T23:59:59').getTime(); return (at || Date.now()) > end; };
const STARS = n => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);

/* ================ REVIEWS ================ */
let reviews = new Map(), myReview = null, rvSub = null, rvAllSub = null;
function startPublicReviews(){
  if (rvSub) return;
  rvSub = db.query('reviews', 'hidden', '==', false).onSnapshot(s => {
    reviews = new Map(s.docs.map(d => [d.id, d.data()]));
    drawReviewList();
  }, () => {});
}
function reviewsHTML(){
  return `<section class="reviews" id="reviews"><div class="in">
    <div class="bar"><h2 class="grow">What students say</h2><span class="hint" id="rvAvg"></span></div>
    <div class="rvgrid" id="rvList"><p class="hint">Loading reviews…</p></div>
    <button class="ghost" id="rvMore" hidden>Show all reviews</button>
    <div id="rvFormWrap"></div>
  </div></section>`;
}
let rvShowAll = false;
function drawReviewList(){
  const box = $('#rvList'); if (!box) return;
  const list = [...reviews.values()].filter(r => !r.hidden).sort((a,b) => (b.created||0) - (a.created||0));
  const shown = rvShowAll ? list : list.slice(0, 6);
  box.innerHTML = list.length ? shown.map(r => `<figure class="rv"><div class="rvst" aria-label="${Number(r.stars)||0} out of 5 stars">${STARS(Math.max(1, Math.min(5, Number(r.stars)||0)))}</div><blockquote>${esc(r.text)}</blockquote><figcaption>— ${esc(r.name)}</figcaption></figure>`).join('')
    : `<p class="hint">No reviews yet. Be the first to write one!</p>`;
  const avg = list.length ? (list.reduce((s,r) => s + (Number(r.stars)||0), 0) / list.length) : 0;
  const a = $('#rvAvg'); if (a) a.textContent = list.length ? `${avg.toFixed(1)} ★ from ${list.length} review${list.length>1?'s':''}` : '';
  const more = $('#rvMore'); if (more) { more.hidden = list.length <= 6 || rvShowAll; more.onclick = () => { rvShowAll = true; drawReviewList(); }; }
}
async function drawReviewForm(){
  const w = $('#rvFormWrap'); if (!w) return;
  const u = auth.currentUser;
  if (u && !u.isAnonymous && teacher) { w.innerHTML = `<p class="hint">You're signed in as the teacher. Manage reviews in Settings.</p>`; return; }
  if (u && myReview === null) { try { const s = await db.doc('reviews/' + u.uid).get(); myReview = s.exists ? s.data() : false; } catch(e){ myReview = false; } }
  if (!w.isConnected) return;
  const r = myReview || {};
  w.innerHTML = `<details class="rvform" ${myReview ? '' : ''}><summary class="pri">${myReview ? 'Edit your review' : 'Write a review'}</summary>
    <form id="rvF" class="set" style="margin-top:14px">
      ${myReview && myReview.hidden ? `<p class="hint" style="margin:0">Your review is waiting for the teacher to approve it.</p>` : ''}
      <div><label for="rvN">Your name</label><input id="rvN" maxlength="40" required value="${esc(r.name || myStudent?.name || '')}" placeholder="e.g. Anna K."></div>
      <fieldset class="stars"><legend>Your rating</legend>${[5,4,3,2,1].map(n => `<input type="radio" name="rvS" id="rvS${n}" value="${n}" ${Number(r.stars||5)===n?'checked':''}><label for="rvS${n}" title="${n} star${n>1?'s':''}">★</label>`).join('')}</fieldset>
      <div><label for="rvT">Your review</label><textarea id="rvT" rows="4" maxlength="600" minlength="3" required placeholder="What do you like about the lessons?">${esc(r.text || '')}</textarea></div>
      <div class="bar"><button class="pri" type="submit" id="rvB">${myReview ? 'Update review' : 'Post review'}</button>${myReview ? '<button class="ghost" type="button" id="rvDel">Delete my review</button>' : ''}<span class="hint" id="rvMsg" role="status"></span></div>
    </form></details>`;
  $('#rvF').onsubmit = async e => {
    e.preventDefault();
    const name = $('#rvN').value.trim().replace(/\s+/g,' ').slice(0,40), text = $('#rvT').value.trim().slice(0,600);
    const stars = Number((document.querySelector('input[name=rvS]:checked') || {}).value || 5);
    if (!name || text.length < 3) return;
    const btn = $('#rvB'), msgEl = $('#rvMsg');
    const show = t => { if (msgEl.isConnected) msgEl.textContent = t; else say(t, 5000); };
    btn.disabled = true; msgEl.textContent = 'Posting…';
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      const id = auth.currentUser.uid;
      const approve = !!site.approveReviews;
      const hidden = myReview ? (!!myReview.hidden || approve) : approve;
      const d = {name, stars, text, hidden, created: myReview?.created || Date.now(), updated: Date.now()};
      await db.doc('reviews/' + id).set(d);
      myReview = d;
      show(hidden ? 'Thank you! Your review will appear after the teacher approves it.' : 'Thank you for your review!');
      setTimeout(drawReviewForm, 2500);
    } catch(err) { if (btn.isConnected) btn.disabled = false; show('Could not post: ' + (err.message || err)); }
  };
  const del = $('#rvDel'); if (del) del.onclick = async () => {
    if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Sure? Delete'; return; }
    try { await db.doc('reviews/' + auth.currentUser.uid).delete(); myReview = false; drawReviewForm(); } catch(err){ say('Could not delete: ' + err.message); }
  };
}
function teacherReviewsHTML(){
  const list = [...reviews.values()].map((r,i) => r).length ? [...reviews.entries()].sort((a,b) => (b[1].created||0) - (a[1].created||0)) : [];
  return `<div class="ed" id="rvAdmin">
    <h2 style="font-size:22px">Reviews</h2>
    <label class="chk"><input type="checkbox" id="rvApprove" ${site.approveReviews ? 'checked' : ''}> Approve new reviews before they appear on the home page</label>
    ${list.length ? list.map(([id, r]) => `<div class="qe rvrow" data-rv="${esc(id)}">
      <div class="bar"><b class="grow">${esc(r.name)} · <span class="rvst">${STARS(Math.max(1, Math.min(5, Number(r.stars)||0)))}</span></b><span class="pill ${r.hidden ? '' : 's'}">${r.hidden ? 'Hidden' : 'Showing'}</span></div>
      <p style="margin:0;white-space:pre-wrap"></p>
      <div class="bar"><span class="hint grow">${r.created ? new Date(r.created).toLocaleDateString() : ''}</span><button class="ghost rvTog">${r.hidden ? 'Show on home page' : 'Hide'}</button><button class="ghost rvDel">Delete</button></div>
    </div>`).join('') : '<p class="hint" style="margin:0">No reviews yet.</p>'}
  </div>`;
}
function bindTeacherReviews(){
  const ap = $('#rvApprove'); if (ap) ap.onchange = () => { site = {...site, approveReviews: ap.checked}; write('settings/site', site); say(ap.checked ? 'New reviews now wait for your approval.' : 'New reviews now appear straight away.', 3000); };
  root.querySelectorAll('[data-rv]').forEach(row => {
    const id = row.dataset.rv, r = reviews.get(id); if (!r) return;
    row.querySelector('p').textContent = r.text;
    row.querySelector('.rvTog').onclick = () => write('reviews/' + id, {...r, hidden: !r.hidden});
    row.querySelector('.rvDel').onclick = e => { const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? Delete'; b.className = 'red rvDel'; return; }
      db.doc('reviews/' + id).delete().catch(err => say('Could not delete: ' + err.message)); };
  });
}

/* ================ PERSONAL CODES (teacher) ================ */
let profiles = new Map();
function profilesHTML(){
  const link = location.origin + location.pathname;
  const list = [...profiles.entries()].sort((a,b) => (a[1].name||'').localeCompare(b[1].name||''));
  return `<div class="ed" id="pcodes">
    <h2 style="font-size:22px">Personal codes</h2>
    <p class="hint" style="margin:0">A personal code belongs to one student. They use it instead of the group code, it works on any phone or computer, and you can give homework to that student alone. Put them in a group, or give them their own one-to-one group.</p>
    ${list.length ? `<div class="scroll"><table class="gb"><thead><tr><th>Student</th><th>Group</th><th>Code</th><th></th></tr></thead><tbody>
      ${list.map(([pid, p]) => `<tr data-p="${esc(pid)}"><td><b>${esc(p.name)}</b></td><td>${esc(gName(p.group))}</td><td class="codecell">${esc(p.code)}</td>
      <td><div class="bar" style="margin:0;flex-wrap:nowrap"><button class="ghost pCopy">Copy link</button><button class="ghost pNew">New code</button><button class="ghost pDel">Delete</button></div></td></tr>`).join('')}
    </tbody></table></div>` : ''}
    <form class="bar" id="pAdd"><div class="grow"><label for="pN">Student name</label><input id="pN" maxlength="40" placeholder="e.g. Anna K."></div>
      <div><label for="pG">Group</label><select id="pG"><option value="__own">Their own (one-to-one)</option>${groupList().map(([id,g]) => `<option value="${esc(id)}">${esc(g.name)}${g.level?' ('+esc(g.level)+')':''}</option>`).join('')}</select></div>
      <div style="width:90px"><label for="pL">Level</label><input id="pL" maxlength="12" placeholder="A2"></div>
      <button class="pri" type="submit" style="align-self:end">Make code</button></form>
  </div>`;
}
function bindProfiles(){
  const link = location.origin + location.pathname;
  root.querySelectorAll('[data-p]').forEach(row => {
    const pid = row.dataset.p, p = () => profiles.get(pid) || {};
    row.querySelector('.pCopy').onclick = async () => { try { await navigator.clipboard.writeText(`${link}?code=${p().code}#join`); say('Join link copied.', 2500); } catch(e){ say('Copy did not work — the code is ' + p().code, 4000); } };
    row.querySelector('.pNew').onclick = async e => { const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? Old code stops'; return; }
      const old = p().code, code = newCode();
      try { await db.doc('codes/' + code).set({group: p().group, pid}); await db.doc('profiles/' + pid).set({...p(), code}); if (old) await db.doc('codes/' + old).delete(); } catch(err){ say('Could not change code: ' + err.message); } };
    row.querySelector('.pDel').onclick = async e => { const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? Delete'; b.className = 'red pDel'; return; }
      try { if (p().code) await db.doc('codes/' + p().code).delete(); await db.doc('profiles/' + pid).delete(); } catch(err){ say('Could not delete: ' + err.message); } };
  });
  const f = $('#pAdd'); if (f) f.onsubmit = async e => {
    e.preventDefault();
    const name = $('#pN').value.trim().slice(0,40); if (!name) { $('#pN').focus(); return; }
    let gid = $('#pG').value; const level = $('#pL').value.trim();
    try {
      if (gid === '__own') { gid = uid(); const gc = newCode(); await db.doc('codes/' + gc).set({group: gid}); await db.doc('groups/' + gid).set({name: name + ' (1-to-1)', level, code: gc, solo: true}); }
      const pid = uid(), code = newCode();
      await db.doc('codes/' + code).set({group: gid, pid});
      await db.doc('profiles/' + pid).set({name, group: gid, code, created: Date.now()});
      say(`Personal code for ${name}: ${code}`, 6000);
    } catch(err){ say('Could not make the code: ' + err.message); }
  };
}

/* ================ HOMEWORK: shared state ================ */
let hwKeyOn = false;
let homework = new Map(), hwSubs = new Map(), hwGrades = new Map(), hwEditing = null;
const mySid = () => myStudent?.pid || me;
const subId = (hid, sid) => hid + '__' + sid;
function hwAssignees(h){
  // teacher view: everyone who should do this homework, keyed by sid
  const out = new Map();
  for (const [u, s] of students) {
    const sid = s.pid || u;
    if ((h.groups || []).includes(s.group) || (s.pid && (h.pids || []).includes(s.pid))) out.set(sid, {sid, name: s.pid ? (profiles.get(s.pid)?.name || s.name) : s.name});
  }
  for (const pid of (h.pids || [])) if (!out.has(pid)) out.set(pid, {sid: pid, name: profiles.get(pid)?.name || 'Student', notJoined: true});
  return [...out.values()].sort((a,b) => a.name.localeCompare(b.name));
}
const assignLabel = h => [...(h.groups || []).map(g => gName(g)), ...(h.pids || []).map(p => profiles.get(p)?.name || 'a student')].join(', ') || 'nobody yet';

/* ================ HOMEWORK: teacher list + editor ================ */
function renderHomeworkT(){
  if (view() !== 'homework') return;
  const list = [...homework.values()].sort((a,b) => (b.due||'').localeCompare(a.due||'') || (b.created||0) - (a.created||0));
  root.innerHTML = `<main><div class="bar"><h1 class="grow" style="font-size:clamp(26px,3.5vw,38px)">Homework</h1><button class="pri" id="hNew">New homework</button></div>
  <p class="hint" style="margin-top:0">Tip: on the Tasks page, any task can be turned into homework with "Set as homework".</p>
  ${list.length ? `<div class="tgrid">${list.map(h => {
    const who = hwAssignees(h), done = who.filter(w => hwSubs.get(subId(h.id, w.sid))?.status === 'submitted').length, marked = who.filter(w => hwGrades.has(subId(h.id, w.sid))).length;
    const over = h.due && h.due < todayStr();
    return `<div class="tc"><h3>${esc(h.title)}</h3>
      <div class="hint"><b>Due ${esc(fmtDue(h.due))}</b>${over ? ' · closed' : ''} · ${(h.qs||[]).length} questions · ${maxOf(h)} points</div>
      <div class="hint">For: ${esc(assignLabel(h))}</div>
      <div class="prog"><b style="width:${who.length ? done/who.length*100 : 0}%"></b></div>
      <div class="hint">${done} of ${who.length} handed in · ${marked} marked</div>
      <div class="row"><button class="red" data-hopen="${esc(h.id)}">Mark</button><button class="ghost" data-hedit="${esc(h.id)}">Edit</button><button class="ghost" data-hdel="${esc(h.id)}">Delete</button></div></div>`; }).join('')}</div>`
  : `<div class="empty">No homework yet. Press <b>New homework</b>, or use "Set as homework" on any task.</div>`}
  <div id="hwEdWrap"></div></main>`;
  $('#hNew').onclick = () => openHwEditor({id: uid(), title: '', ins: '', due: '', groups: curGroup ? [curGroup] : [], pids: [], qs: [{t:'write', p:'', pts:5}]});
  root.querySelectorAll('[data-hopen]').forEach(b => b.onclick = () => { location.hash = 'hw-' + b.dataset.hopen; });
  root.querySelectorAll('[data-hedit]').forEach(b => b.onclick = () => openHwEditor(structuredClone(homework.get(b.dataset.hedit))));
  root.querySelectorAll('[data-hdel]').forEach(b => b.onclick = () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? Delete'; b.className = 'red'; return; }
    db.doc('homework/' + b.dataset.hdel).delete().catch(e => say('Could not delete: ' + e.message));
  });
  if (hwEditing) drawHwEditor();
}
function openHwEditor(h){ hwEditing = h; if (view() !== 'homework') { location.hash = 'homework'; return; } drawHwEditor(); $('#hwEdWrap')?.scrollIntoView({behavior:'smooth', block:'start'}); }
function snapshotHw(){
  const ed = $('#hwEd'); if (!ed || !hwEditing) return;
  hwEditing.title = $('#hT').value; hwEditing.ins = $('#hI').value; hwEditing.due = $('#hD').value; hwEditing.text = $('#hTx').value;
  hwEditing.groups = [...ed.querySelectorAll('input[name=hg]:checked')].map(i => i.value);
  hwEditing.pids = [...ed.querySelectorAll('input[name=hp]:checked')].map(i => i.value);
  hwEditing.qs = parseQs($('#hqs'));
}
function drawHwEditor(){
  const w = $('#hwEdWrap'); if (!w || !hwEditing) return;
  const h = hwEditing;
  w.innerHTML = `<form class="ed" id="hwEd">
    <h2 style="font-size:26px">${homework.has(h.id) ? 'Edit homework' : 'New homework'}</h2>
    <div><label for="hT">Title</label><input id="hT" maxlength="100" value="${esc(h.title)}" placeholder="e.g. Unit 3 — comparatives practice"></div>
    <div class="meta"><div><label for="hI">Instructions</label><input id="hI" maxlength="300" value="${esc(h.ins)}" placeholder="e.g. Do it before Thursday's lesson."></div>
    <div><label for="hD">Due date</label><input id="hD" type="date" value="${esc(h.due)}"></div></div>
    <fieldset class="assign"><legend>Give it to</legend>
      <div class="chips">${groupList().map(([id,g]) => `<label class="chk"><input type="checkbox" name="hg" value="${esc(id)}" ${(h.groups||[]).includes(id)?'checked':''}> ${esc(g.name)}${g.level?' ('+esc(g.level)+')':''}</label>`).join('')}</div>
      ${profiles.size ? `<div class="hint" style="margin:8px 0 4px">Or individual students (personal codes):</div><div class="chips">${[...profiles.entries()].sort((a,b)=>(a[1].name||'').localeCompare(b[1].name||'')).map(([pid,p]) => `<label class="chk"><input type="checkbox" name="hp" value="${esc(pid)}" ${(h.pids||[]).includes(pid)?'checked':''}> ${esc(p.name)}</label>`).join('')}</div>` : ''}
    </fieldset>
    <div><label for="hTx">Reading text (optional — shown in its own box above the questions)</label><textarea id="hTx" rows="5" placeholder="Paste a story or text here, if the questions are about a reading.">${esc(h.text||'')}</textarea></div>
    <div id="hqs" style="display:grid;gap:12px">${(h.qs||[]).map((q,i) => qEditor(q,i)).join('')}</div>
    <div class="bar"><button type="button" class="ghost" data-add="mc">+ Multiple choice</button><button type="button" class="ghost" data-add="gap">+ Gap fill</button><button type="button" class="ghost" data-add="write">+ Writing</button></div>
    <div class="bar"><button class="pri" type="submit">Save and give homework</button><button class="ghost" type="button" id="hX">Cancel</button><span class="hint" id="hMsg"></span></div>
  </form>`;
  const ed = $('#hwEd');
  ed.addEventListener('input', snapshotHw); ed.addEventListener('change', snapshotHw);
  ed.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { snapshotHw(); const ty = b.dataset.add; hwEditing.qs.push(ty==='mc' ? {t:'mc',p:'',o:['','',''],k:0,pts:1} : ty==='gap' ? {t:'gap',p:'',k:'',pts:1} : {t:'write',p:'',pts:5}); drawHwEditor(); $('#hqs').lastElementChild?.querySelector('.qp')?.focus(); });
  ed.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { snapshotHw(); hwEditing.qs.splice(Number(b.dataset.rm), 1); drawHwEditor(); });
  ed.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { snapshotHw(); const i = Number(b.dataset.up); if (i > 0) { [hwEditing.qs[i-1], hwEditing.qs[i]] = [hwEditing.qs[i], hwEditing.qs[i-1]]; drawHwEditor(); } });
  ed.querySelectorAll('.qt').forEach(s => s.onchange = () => { snapshotHw(); const q = hwEditing.qs[Number(s.dataset.i)]; if (q.t === 'mc' && !q.o) { q.o = ['','','']; q.k = 0; } drawHwEditor(); });
  ed.onsubmit = e => {
    e.preventDefault(); snapshotHw();
    const h = hwEditing, msg = $('#hMsg');
    if (!h.title.trim()) { msg.textContent = 'Give the homework a title.'; $('#hT').focus(); return; }
    if (!h.groups.length && !h.pids.length) { msg.textContent = 'Choose at least one group or student.'; return; }
    if (!h.qs.length) { msg.textContent = 'Add at least one question.'; return; }
    const bad = h.qs.findIndex(q => !q.p.trim() || (q.t === 'mc' && q.o.length < 2));
    if (bad >= 0) { msg.textContent = `Question ${bad+1} needs a prompt${h.qs[bad].t==='mc' ? ' and at least two options' : ''}.`; return; }
    const d = {id: h.id, title: h.title.trim(), ins: h.ins.trim(), text: (h.text||'').trim(), hideAns: !!h.hideAns, due: h.due || '', groups: h.groups, pids: h.pids, qs: h.qs, created: h.created || Date.now(), updated: Date.now()};
    write('homework/' + h.id, d); homework.set(h.id, d);
    hwEditing = null; renderHomeworkT(); say('Homework saved. Students see it under Homework.', 4000);
  };
  $('#hX').onclick = () => { hwEditing = null; w.innerHTML = ''; };
}

/* ================ HOMEWORK: teacher marking ================ */
function renderHwMark(hid){
  const h = homework.get(hid);
  if (!h) { root.innerHTML = `<main><p class="hint">Loading homework…</p></main>`; return; }
  const who = hwAssignees(h);
  root.innerHTML = `<main><div class="bar"><a href="#homework" class="hint">← All homework</a></div>
    <div class="bar"><div class="grow"><h1 style="font-size:clamp(26px,3.5vw,38px)">${esc(h.title)}</h1><div class="hint">Due ${esc(fmtDue(h.due))} · for ${esc(assignLabel(h))}</div></div>
    <button class="ghost" id="hKey">${hwKeyOn ? 'Hide answer key' : 'Show answer key'}</button><button class="ghost" id="hSA" title="Whether students see the right answers next to their mistakes after you mark">Students see answers: ${h.hideAns ? 'Off' : 'On'}</button>
    ${!(h.qs||[]).some(q => q.t === 'write') ? '<button class="red" id="hAuto">Return auto-marks</button>' : ''}</div>
    ${hwKeyOn ? `<div class="passage keybox"><div class="ptag">Answer key</div>${passageHTML(h) ? '' : ''}<ol>${(h.qs||[]).map(q => `<li>${esc(q.p)} <b>${q.t==='write' ? '(marked by you)' : esc(keyText(q))}</b></li>`).join('')}</ol></div>` : ''}
    <div class="cards hwcards" id="hwCards">${who.length ? '' : '<div class="empty">No students in the chosen groups yet.</div>'}</div></main>`;
  const box = $('#hwCards');
  who.forEach(w => { const el = hwCard(h, w); box.append(el); });
  $('#hKey').onclick = () => { hwKeyOn = !hwKeyOn; renderHwMark(hid); };
  $('#hSA').onclick = () => { const d = {...h, hideAns: !h.hideAns, updated: Date.now()}; write('homework/' + hid, d); homework.set(hid, d); say(d.hideAns ? 'Students will not see the right answers.' : 'Students will see the right answers after you mark.', 3500); renderHwMark(hid); };
  const ba = $('#hAuto'); if (ba) ba.onclick = () => {
    let n = 0;
    for (const w of who) { const sub = hwSubs.get(subId(hid, w.sid)); if (sub?.status !== 'submitted' || hwGrades.has(subId(hid, w.sid))) continue;
      const m = h.qs.map((q,i) => autoMark(q, (sub.a||[])[i]) ? pts(q) : 0);
      write('hwgrades/' + subId(hid, w.sid), {hw: hid, owner: w.sid, m, score: m.reduce((a,b)=>a+b,0), max: maxOf(h), c: '', at: Date.now()}); n++; }
    say(n ? `Returned marks to ${n} student${n>1?'s':''}.` : 'No new hand-ins to mark.', 4000);
  };
}
function hwCard(h, w){
  const sid = w.sid, sub = hwSubs.get(subId(h.id, sid)), g = hwGrades.get(subId(h.id, sid));
  const el = document.createElement('div'); el.className = 'sc' + (g ? ' done' : sub?.status === 'submitted' ? ' sub' : '');
  const st = g ? 'Marked' : sub?.status === 'submitted' ? 'Handed in' + (isLate(h.due, sub.at) ? ' (late)' : '') : sub ? 'Started' : w.notJoined ? 'Has not joined yet' : 'Not started';
  el.innerHTML = `<header><b class="nm"></b><span class="pill ${g ? 'g' : sub?.status === 'submitted' ? 's' : sub ? 'w' : ''}">${esc(st)}</span></header>
    ${sub ? `<div class="rows">${(h.qs||[]).map((q,i) => `<div class="qa"><span class="hint">${i+1}.</span><span class="ans"></span><input type="number" inputmode="decimal" min="0" max="${pts(q)}" step="0.5" aria-label="Points for question ${i+1} (out of ${pts(q)})"></div>`).join('')}</div>
    <div class="tot"><span class="stamp"></span><span class="hint sum"></span></div>
    <div class="tot"><input class="cm" placeholder="Comment for the student (optional)" aria-label="Comment"><button class="red ret">${g ? 'Update mark' : 'Return mark'}</button></div>` : ''}`;
  el.querySelector('.nm').textContent = w.name;
  if (!sub) return el;
  (h.qs||[]).forEach((q,i) => {
    const row = el.querySelectorAll('.qa')[i], a = (sub.a||[])[i], at = ansText(q, a), m = autoMark(q, a);
    const span = row.querySelector('.ans'); span.textContent = at || '—'; span.classList.toggle('blank', !at);
    if (m !== null && at) { const k = document.createElement('span'); k.className = 'mk ' + (m ? 'y' : 'n'); k.textContent = m ? ' ✓' : ' ✗'; span.append(k);
      if (!m && keyText(q)) { const kk = document.createElement('span'); kk.className = 'hint'; kk.textContent = ' (' + keyText(q) + ')'; span.append(kk); } }
    row.querySelector('input').value = g && g.m ? (g.m[i] ?? '') : (m === null ? '' : (m ? pts(q) : 0));
  });
  el.querySelector('.cm').value = g?.c || '';
  el.querySelector('.stamp').textContent = g ? `${g.score}/${g.max}` : '';
  const sum = () => { let s = 0, blank = 0; el.querySelectorAll('.qa input').forEach(i => { if (i.value === '') blank++; else s += Number(i.value)||0; }); el.querySelector('.sum').textContent = `Total ${s} / ${maxOf(h)}` + (blank ? ` · ${blank} to mark` : ''); };
  el.querySelectorAll('.qa input').forEach(i => i.addEventListener('input', sum)); sum();
  el.querySelector('.ret').onclick = () => {
    const m = [...el.querySelectorAll('.qa input')].map((i, ix) => Math.max(0, Math.min(pts(h.qs[ix]), Number(i.value) || 0)));
    const d = {hw: h.id, owner: sid, m, score: m.reduce((a,b)=>a+b,0), max: maxOf(h), c: el.querySelector('.cm').value.trim(), at: Date.now()};
    write('hwgrades/' + subId(h.id, sid), d); hwGrades.set(subId(h.id, sid), d);
    el.querySelector('.stamp').textContent = `${d.score}/${d.max}`; el.querySelector('.ret').textContent = 'Update mark'; el.className = 'sc done';
    say(`Mark returned to ${w.name}.`, 2500);
  };
  return el;
}

/* ================ HOMEWORK: student ================ */
let stuHw = new Map(), hwSaveT = null, hwShown = null;
function myHwList(){ return [...stuHw.values()].sort((a,b) => (a.due||'9').localeCompare(b.due||'9')); }
function hwStatus(h){
  const sid = mySid(), sub = hwSubs.get(subId(h.id, sid)), g = hwGrades.get(subId(h.id, sid));
  if (g) return {k:'g', t:`Marked ${g.score}/${g.max}`};
  if (sub?.status === 'submitted') return {k:'s', t:'Handed in'};
  if (h.due && h.due < todayStr()) return {k:'n', t:'Overdue'};
  if (sub) return {k:'w', t:'Started'};
  return {k:'', t:'To do'};
}
function renderStudentHomework(){
  if (view() !== 'homework') return;
  const list = myHwList();
  root.innerHTML = `<main><div class="st"><h1 style="font-size:clamp(30px,5vw,44px);margin-bottom:14px">Your homework</h1>
    ${list.length ? `<div class="hwlist">${list.map(h => { const s = hwStatus(h); return `<a class="hwitem" href="#hw-${esc(h.id)}"><div class="grow"><b>${esc(h.title)}</b><div class="hint">Due ${esc(fmtDue(h.due))} · ${(h.qs||[]).length} questions</div></div><span class="pill ${s.k === 'n' ? 'late' : s.k}">${esc(s.t)}</span></a>`; }).join('')}</div>`
    : `<div class="empty">No homework right now. 🎉</div>`}</div></main>`;
}
function renderStudentHw(hid){
  const h = stuHw.get(hid);
  if (!h) { root.innerHTML = `<main><div class="st"><p class="hint">Loading… If this stays, the homework may have been removed.</p><a href="#homework">← Back to homework</a></div></main>`; return; }
  hwShown = hid;
  const sid = mySid(), sub = hwSubs.get(subId(hid, sid)) || {}, a = sub.a ? [...sub.a] : [];
  root.innerHTML = `<main><div class="st"><a href="#homework" class="hint">← All homework</a>
    <div class="sth" style="margin-top:10px"><h2>${esc(h.title)}</h2><p style="margin:8px 0 0">Due ${esc(fmtDue(h.due))}${h.ins ? ' · ' + esc(h.ins) : ''}</p></div>
    ${passageHTML(h)}
    <div id="hres"></div>
    <form id="hf">${(h.qs||[]).map((q,i) => sqHTML(q, i, a[i])).join('')}
    <div class="bar"><button class="pri" type="submit" id="hSub">Hand in</button><span class="save" id="hSave" role="status"></span></div></form></div></main>`;
  const f = $('#hf');
  const collect = () => (h.qs||[]).map((q,i) => { if (q.t === 'mc') { const c = f.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : null; } return f.querySelector(`#a${i}`)?.value ?? ''; });
  const save = status => { const cur = hwSubs.get(subId(hid, sid)) || {}; const d = {hw: hid, owner: sid, name: myStudent?.name || '', a: collect(), status, updated: Date.now(), at: status === 'submitted' ? Date.now() : (cur.at || null)}; hwSubs.set(subId(hid, sid), d); write('hwsubs/' + subId(hid, sid), d); updateStudentHw(); };
  f.addEventListener('input', () => { $('#hSave').textContent = 'Saving…'; clearTimeout(hwSaveT); hwSaveT = setTimeout(() => save('working'), 800); });
  f.onsubmit = e => { e.preventDefault(); clearTimeout(hwSaveT); const cur = hwSubs.get(subId(hid, sid)); save(cur?.status === 'submitted' ? 'working' : 'submitted'); };
  updateStudentHw();
}
function updateStudentHw(){
  const hid = hwShown, h = stuHw.get(hid), f = $('#hf'); if (!h || !f || view() !== 'hw-' + hid) return;
  const sid = mySid(), sub = hwSubs.get(subId(hid, sid)) || {}, g = hwGrades.get(subId(hid, sid));
  const locked = !!g || sub.status === 'submitted';
  f.querySelectorAll('input,textarea').forEach(x => x.disabled = locked);
  const b = $('#hSub'), sv = $('#hSave');
  if (g) { b.hidden = true; sv.textContent = ''; }
  else if (sub.status === 'submitted') { b.hidden = false; b.textContent = 'Change my answers'; b.className = 'ghost'; sv.textContent = 'Handed in ✓' + (isLate(h.due, sub.at) ? ' (after the due date)' : '') + ' Your teacher will mark it.'; }
  else { b.hidden = false; b.textContent = 'Hand in'; b.className = 'pri'; if (/Handed in/.test(sv.textContent)) sv.textContent = ''; }
  const res = $('#hres');
  if (g) {
    res.innerHTML = `<div class="res"><div class="big">${esc(g.score)}/${esc(g.max)}</div><div class="cm"></div></div>`;
    res.querySelector('.cm').textContent = g.c || (g.score === g.max ? 'Excellent — full marks!' : 'Marked. Check the corrections below.');
    (h.qs||[]).forEach((q,i) => { const w = f.querySelector(`.sq[data-i="${i}"] .fbw`); if (!w) return; const got = g.m ? g.m[i] : 0, full = pts(q), ok = got >= full;
      w.innerHTML = `<div class="fb ${ok ? 'y' : ''}"></div>`; w.firstChild.textContent = (ok ? '✓ ' : '✗ ') + `${got ?? 0}/${full}` + (!ok && !h.hideAns && keyText(q) ? ` — answer: ${keyText(q)}` : ''); });
  } else res.innerHTML = '';
}
document.addEventListener('saved', e => { if (!teacher && String(e.detail).startsWith('hwsubs/')) { const sv = $('#hSave'); if (sv && sv.textContent === 'Saving…') sv.textContent = 'Saved'; } });

/* ================ LIVE QUIZ RACE + TEAM BATTLE ================ */
const QCOL = [['#d8231a','▲'],['#1d4ed8','◆'],['#c9971f','●'],['#138a4b','■'],['#7c3aed','★'],['#0e7490','✚']];
const TEAMS = [{n:'Red', c:'#d8231a'}, {n:'Blue', c:'#1d4ed8'}, {n:'Gold', c:'#b8860b'}, {n:'Green', c:'#138a4b'}];
let games = new Map(), gameAns = new Map(), myGame = null, myGA = null, quizTimer = null, qSeenAt = {}, gameHostDraw = null;
const quizQs = t => (t?.qs || []).map((q, i) => ({...q, _i: i})).filter(q => q.t === 'mc' || q.t === 'gap');
const ordinal = n => n + (['th','st','nd','rd'][(n % 100 - 20) % 10] || ['th','st','nd','rd'][n % 100] || 'th');
const MAXP = 20;
/* Correct answers score 20 points if answered at once, losing 1 point per twentieth of the time (1 point per second at 20 s), never below 1. */
function qPoints(q, a, dur){
  if (!a || a.a === undefined || a.a === null || a.a === '') return 0;
  if (!autoMark(q, a.a)) return 0;
  const frac = Math.min(Math.max((a.ms || 0) / (dur * 1000), 0), 0.9999);
  return Math.max(1, MAXP - Math.floor(frac * MAXP));
}
function gamePlayers(g){
  const out = [];
  for (const [id, d] of gameAns) if (d.game === g.id && d.gid === g.gid) out.push({id, uid: d.owner, name: d.name || nameOf(d.owner), ans: d.ans || {}});
  return out.sort((a,b) => a.name.localeCompare(b.name));
}
function gameScores(g, upto){
  const t = tasks.get(g.taskId), qs = quizQs(t);
  return gamePlayers(g).map(p => {
    let s = 0, last = 0, right = 0;
    for (let i = 0; i <= upto && i < qs.length; i++) { const pts = qPoints(qs[i], p.ans[i], g.dur); s += pts; if (pts) right++; if (i === upto) last = pts; }
    return {...p, s, last, right, team: (g.teams || {})[p.uid]};
  }).sort((a,b) => b.s - a.s || a.name.localeCompare(b.name));
}
function teamTotals(g, upto){
  const sc = gameScores(g, upto);
  const ts = Array.from({length: g.nt || 3}, (_, i) => ({i, n: TEAMS[i].n, c: TEAMS[i].c, s: 0, last: 0, members: []}));
  for (const p of sc) { const t = ts[p.team]; if (t) { t.s += p.s; t.last += p.last; t.members.push(p); } }
  ts.forEach(t => t.r = 1 + ts.filter(o => o.s > t.s).length);
  return ts;
}
/* ---- teacher ---- */
function startQuiz(taskId, dur, mode){
  if (!curGroup) { say('Make a group in Settings first.', 4000); return; }
  const t = tasks.get(taskId); if (!quizQs(t).length) { say('This task has no multiple-choice or gap questions for a quiz.', 4000); return; }
  const g = {id: uid(), gid: curGroup, taskId, title: t.title, mode: mode || 'race', nt: 3, teams: {}, roster: {}, state: 'lobby', qi: -1, dur: dur || 20, n: quizQs(t).length, at: Date.now(), scores: {}, top: [], teamScores: []};
  games.set(curGroup, g); write('game/' + curGroup, g);
  location.hash = 'quiz';
}
function setGame(patch){ const g = {...games.get(curGroup), ...patch}; games.set(curGroup, g); write('game/' + curGroup, g); renderQuizHost(); }
function shuffled(a){ a = [...a]; for (let i = a.length - 1; i > 0; i--) { const r = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[r]] = [a[r], a[i]]; } return a; }
function makeTeams(g){
  const ps = shuffled(gamePlayers(g)), teams = {}, roster = {};
  const offset = crypto.getRandomValues(new Uint32Array(1))[0] % g.nt;
  ps.forEach((p, i) => { teams[p.uid] = (i + offset) % g.nt; roster[p.uid] = {n: p.name, t: teams[p.uid]}; });
  return {teams, roster};
}
/* players who joined after teams were made go into the smallest team */
function fillTeams(g){
  if (g.mode !== 'teams' || !g.teams || !Object.keys(g.teams).length) return null;
  const ps = gamePlayers(g), teams = {...g.teams}, roster = {...(g.roster || {})};
  let changed = false;
  for (const p of ps) if (teams[p.uid] === undefined) {
    const sizes = Array.from({length: g.nt}, (_, i) => Object.values(teams).filter(v => v === i).length);
    const min = Math.min(...sizes), opts = sizes.map((s, i) => s === min ? i : -1).filter(i => i >= 0);
    teams[p.uid] = opts[crypto.getRandomValues(new Uint32Array(1))[0] % opts.length]; roster[p.uid] = {n: p.name, t: teams[p.uid]}; changed = true;
  }
  return changed ? {teams, roster} : null;
}
function publishScores(g, upto){
  const sc = gameScores(g, upto), scores = {};
  sc.forEach(p => { scores[p.uid] = {s: p.s, r: 1 + sc.filter(o => o.s > p.s).length, last: p.last, of: sc.length}; });
  const out = {scores, top: sc.slice(0, 5).map(p => ({name: p.name, s: p.s}))};
  if (g.mode === 'teams') out.teamScores = teamTotals(g, upto).map(t => ({n: t.n, s: t.s, r: t.r, last: t.last}));
  return out;
}
function quizNext(){
  const g = games.get(curGroup); if (!g) return;
  if (g.state === 'lobby') {
    let patch = {state: 'question', qi: 0, qAt: Date.now()};
    if (g.mode === 'teams' && !Object.keys(g.teams || {}).length) Object.assign(patch, makeTeams(g));
    return setGame(patch);
  }
  if (g.state === 'question') return setGame({state: 'reveal', ...publishScores(g, g.qi)});
  if (g.state === 'reveal' || g.state === 'board') return g.qi + 1 < g.n ? setGame({state: 'question', qi: g.qi + 1, qAt: Date.now()}) : setGame({state: 'final', ...publishScores(g, g.qi)});
}
function teamBarsHTML(ts, big){
  const max = Math.max(1, ...ts.map(t => t.s));
  return `<div class="tb ${big ? 'big' : ''}">${[...ts].sort((a,b) => b.s - a.s).map(t => `<div class="tb-row"><span class="tb-name" style="--c:${t.c}">Team ${esc(t.n)}</span><span class="tb-track"><b style="width:${Math.max(3, t.s / max * 100)}%;background:${t.c}"></b></span><span class="tb-s">${t.s}${t.last ? `<small> +${t.last}</small>` : ''}</span></div>`).join('')}</div>`;
}
function renderQuizHost(){
  if (view() !== 'quiz') { clearInterval(quizTimer); quizTimer = null; return; }
  let g = games.get(curGroup);
  if (!g || g.state === 'off') { root.innerHTML = `<main><div class="empty">No game running for this group. On <a href="#tasks">Tasks</a>, press <b>Quiz race</b> or <b>Team battle</b> on a task.</div></main>`; return; }
  const fill = fillTeams(g); if (fill) { setGame(fill); return; }
  const isT = g.mode === 'teams', label = isT ? 'Team battle' : 'Quiz race';
  const t = tasks.get(g.taskId), qs = quizQs(t), q = qs[g.qi], players = gamePlayers(g);
  const link = location.host + location.pathname.replace(/\/$/, '');
  const teamsMade = isT && Object.keys(g.teams || {}).length > 0;
  let body = '';
  if (g.state === 'lobby') {
    const lobbyPlayers = teamsMade
      ? `<div class="qz-teams">${Array.from({length: g.nt}, (_, i) => `<div class="qz-team" style="--c:${TEAMS[i].c}"><h3>Team ${TEAMS[i].n}</h3>${players.filter(p => g.teams[p.uid] === i).map(p => `<span class="qz-chip" data-u="${esc(p.uid)}"></span>`).join('')}</div>`).join('')}</div>`
      : `<div class="qz-players">${players.length ? players.map(p => `<span class="qz-chip" data-u="${esc(p.uid)}"></span>`).join('') : '<span class="qz-wait">Waiting for players…</span>'}</div>`;
    body = `<div class="qz-lobby"><div class="qz-eyebrow">${label}</div><h1>${esc(g.title)}</h1>
      <p class="qz-join">Go to <b>${esc(link)}</b> and join with code <b class="qz-code">${esc(gcode())}</b></p>
      ${lobbyPlayers}
      <p class="qz-count"><b>${players.length}</b> player${players.length === 1 ? '' : 's'} ready · ${g.n} questions · ${g.dur} seconds each · ${MAXP} points down to 1 for a right answer${isT ? ` · ${g.nt} teams` : ''}</p></div>`;
  } else if (g.state === 'question' && q) {
    const answered = players.filter(p => p.ans[g.qi] !== undefined).length;
    body = `<div class="qz-q"><div class="qz-top"><span>Question ${g.qi + 1} of ${g.n}</span><span class="qz-tleft" id="qzT">${g.dur}</span><span>${answered} / ${players.length} answered</span></div>
      <div class="qz-timebar"><b id="qzBar"></b></div>
      <h1 class="qz-prompt">${esc(q.p).replace(GAP, '<span class="qz-gap">_____</span>')}</h1>
      ${q.t === 'mc' ? `<div class="qz-opts">${(q.o||[]).map((o,i) => `<div class="qz-opt" style="--c:${QCOL[i % 6][0]}"><span class="qz-sh">${QCOL[i % 6][1]}</span>${esc(o)}</div>`).join('')}</div>` : `<p class="qz-type">Type your answer on your phone</p>`}</div>`;
  } else if (g.state === 'reveal' && q) {
    const counts = (q.o || []).map((_, i) => players.filter(p => p.ans[g.qi] && Number(p.ans[g.qi].a) === i).length);
    const right = players.filter(p => p.ans[g.qi] && autoMark(q, p.ans[g.qi].a)).length;
    body = `<div class="qz-q"><div class="qz-top"><span>Question ${g.qi + 1} of ${g.n}</span><span>${right} of ${players.length} got it right</span></div>
      <h1 class="qz-prompt">${esc(q.p).replace(GAP, `<span class="qz-gap ok">${esc(keyText(q))}</span>`)}</h1>
      ${q.t === 'mc' ? `<div class="qz-opts">${(q.o||[]).map((o,i) => `<div class="qz-opt ${i === Number(q.k) ? 'right' : 'dim'}" style="--c:${QCOL[i % 6][0]}"><span class="qz-sh">${QCOL[i % 6][1]}</span>${esc(o)}<span class="qz-n">${counts[i]}</span></div>`).join('')}</div>`
        : `<p class="qz-type">Answer: <b>${esc(keyText(q))}</b></p>`}
      ${isT ? teamBarsHTML(teamTotals(g, g.qi), false) : ''}</div>`;
  } else if (g.state === 'board') {
    const sc = gameScores(g, g.qi);
    body = isT
      ? `<div class="qz-board"><div class="qz-eyebrow">Team scores · after question ${g.qi + 1} of ${g.n}</div>${teamBarsHTML(teamTotals(g, g.qi), true)}
         <p class="qz-mvp">Top players: ${sc.slice(0, 3).map((p, i) => `<span class="qz-nm" style="--c:${TEAMS[p.team]?.c || '#fff'}"></span> ${p.s}`).join(' · ')}</p></div>`
      : `<div class="qz-board"><div class="qz-eyebrow">Leaderboard · after question ${g.qi + 1} of ${g.n}</div>
      <ol>${sc.slice(0, 5).map(p => `<li><span class="qz-nm"></span><span class="qz-gain">${p.last ? '+' + p.last : ''}</span><b>${p.s}</b></li>`).join('')}</ol></div>`;
  } else if (g.state === 'final') {
    const sc = gameScores(g, g.n - 1);
    if (isT) {
      const ts = teamTotals(g, g.n - 1).sort((a,b) => b.s - a.s), top = ts.filter(x => x.r === 1);
      const win = top.length > 1 ? `It's a draw: ${top.map(x => 'Team ' + x.n).join(' and ')}!` : `Team ${ts[0].n} wins!`;
      body = `<div class="qz-final"><div class="qz-eyebrow">Final results</div><h1 style="color:${top.length > 1 ? '#fff' : ts[0].c};text-shadow:0 2px 0 #fff">${esc(win)}</h1>
        ${teamBarsHTML(ts, true)}
        ${sc[0] ? `<p class="qz-mvp">Star player: <span class="qz-nm" style="--c:${TEAMS[sc[0].team]?.c || '#fff'}"></span> with ${sc[0].s} points</p>` : ''}
        <div class="qz-confetti" aria-hidden="true">${Array.from({length: 40}, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 7) * .35}s;--c:${top.length > 1 ? QCOL[i % 4][0] : ts[0].c}"></i>`).join('')}</div></div>`;
    } else {
      const pod = [sc[1], sc[0], sc[2]];
      body = `<div class="qz-final"><div class="qz-eyebrow">Final results</div><h1>${sc[0] ? 'Winner!' : 'No players'}</h1>
        <div class="qz-podium">${pod.map((p, i) => p ? `<div class="qz-pod p${[2,1,3][i]}"><div class="qz-pname"></div><div class="qz-pscore">${p.s}</div><div class="qz-block">${[2,1,3][i]}</div></div>` : '<div></div>').join('')}</div>
        ${sc.length > 3 ? `<p class="hint">${sc.slice(3).map((p,i) => `${i + 4}. <span class="qz-rest"></span> ${p.s}`).join(' · ')}</p>` : ''}
        <div class="qz-confetti" aria-hidden="true">${Array.from({length: 40}, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 7) * .35}s;--c:${QCOL[i % 4][0]}"></i>`).join('')}</div></div>`;
    }
  }
  const last = g.qi + 1 >= g.n;
  const btn = g.state === 'lobby' ? (isT && !teamsMade ? 'Make teams and start' : 'Start') : g.state === 'question' ? 'Show answer' : (g.state === 'reveal' || g.state === 'board') ? (last ? 'Final results' : 'Next question') : '';
  root.innerHTML = `<main class="qz-wrap"><div class="qz-stage">${body}</div>
    <div class="bar qz-ctrl">${btn ? `<button class="pri" id="qzNext">${btn}</button>` : ''}
      ${g.state === 'reveal' ? `<button class="ghost" id="qzBoard">${isT ? 'Team scores' : 'Leaderboard'}</button>` : ''}
      ${g.state === 'lobby' && isT ? `<button class="ghost" id="qzMake">${teamsMade ? 'Shuffle teams' : 'Make teams'}</button><label class="chk">Teams <select id="qzNt">${[2,3,4].map(n => `<option ${n === g.nt ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
      ${g.state === 'lobby' ? `<label class="chk">Seconds per question <select id="qzDur">${[10,15,20,30,45].map(s => `<option ${s === g.dur ? 'selected' : ''}>${s}</option>`).join('')}</select></label>` : ''}
      ${g.state === 'final' ? '<button class="pri" id="qzAgain">Play again</button>' : ''}
      <button class="ghost" id="qzFs">Full screen</button><button class="ghost" id="qzEnd">${g.state === 'final' ? 'Close game' : 'End game'}</button>
      <span class="hint">Space = next</span></div></main>`;
  // names via textContent
  const nameByUid = Object.fromEntries(players.map(p => [p.uid, p.name]));
  root.querySelectorAll('.qz-chip[data-u]').forEach(c => c.textContent = nameByUid[c.dataset.u] || '');
  if (g.state === 'board') { const sc = gameScores(g, g.qi); root.querySelectorAll('.qz-nm').forEach((c, i) => c.textContent = sc[i].name); }
  if (g.state === 'final') {
    const sc = gameScores(g, g.n - 1);
    if (isT) { const c = root.querySelector('.qz-nm'); if (c && sc[0]) c.textContent = sc[0].name; }
    else { const pod = [sc[1], sc[0], sc[2]].filter(Boolean); root.querySelectorAll('.qz-pname').forEach((c, i) => c.textContent = pod[i].name); root.querySelectorAll('.qz-rest').forEach((c, i) => c.textContent = sc[i + 3].name); }
  }
  $('#qzNext')?.addEventListener('click', quizNext);
  $('#qzBoard')?.addEventListener('click', () => setGame({state: 'board'}));
  $('#qzMake')?.addEventListener('click', () => { if (!players.length) { say('Wait for players to join first.', 3000); return; } setGame(makeTeams(games.get(curGroup))); });
  $('#qzNt')?.addEventListener('change', e => { const nt = Number(e.target.value); const g2 = {...games.get(curGroup), nt}; setGame(Object.keys(g2.teams || {}).length ? {nt, ...makeTeams(g2)} : {nt}); });
  $('#qzDur')?.addEventListener('change', e => setGame({dur: Number(e.target.value)}));
  $('#qzAgain')?.addEventListener('click', () => startQuiz(g.taskId, g.dur, g.mode));
  $('#qzEnd').onclick = e => { const b = e.currentTarget; if (g.state !== 'final' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? End game'; return; } write('game/' + curGroup, {...g, state: 'off'}); games.set(curGroup, {...g, state: 'off'}); location.hash = 'live'; };
  $('#qzFs').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch(e){} };
  clearInterval(quizTimer); quizTimer = null;
  if (g.state === 'question') {
    const tick = () => {
      const left = Math.max(0, g.dur - (Date.now() - g.qAt) / 1000);
      const el = $('#qzT'), bar = $('#qzBar'); if (el) el.textContent = Math.ceil(left); if (bar) bar.style.width = (left / g.dur * 100) + '%';
      const ps = gamePlayers(g), done = ps.length && ps.every(p => p.ans[g.qi] !== undefined);
      if (left <= 0 || done) { clearInterval(quizTimer); quizTimer = null; const cur = games.get(curGroup); if (cur && cur.id === g.id && cur.state === 'question' && cur.qi === g.qi) quizNext(); }
    };
    tick(); quizTimer = setInterval(tick, 250);
  }
}
document.addEventListener('keydown', e => { if (teacher && view() === 'quiz' && (e.key === ' ' || e.key === 'Enter') && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) { e.preventDefault(); quizNext(); } });
/* ---- student ---- */
function gameActive(){ return myGame && myGame.state && myGame.state !== 'off' && tasks.has(myGame.taskId); }
function ensureGameJoin(){
  if (!gameActive() || !myStudent) return;
  if (myGA && myGA.game === myGame.id) return;
  myGA = {owner: me, gid: myStudent.group, game: myGame.id, name: myStudent.name || 'Player', ans: {}};
  write('gameans/' + myStudent.group + '__' + me, myGA);
}
function renderStudentGame(){
  const g = myGame, t = tasks.get(g.taskId), qs = quizQs(t), q = qs[g.qi];
  const isT = g.mode === 'teams', myT = isT ? (g.teams || {})[me] : undefined, team = myT !== undefined ? TEAMS[myT] : null;
  const sc = (g.scores || {})[me], tsc = team ? (g.teamScores || [])[myT] : null;
  const mine = myGA && myGA.game === g.id ? (myGA.ans || {})[g.qi] : undefined;
  const key = [g.id, g.state, g.qi, mine ? 1 : 0, myT ?? '-', Object.keys(g.teams || {}).length].join(':');
  if (stuDrawn === key && $('#qzs')) return;
  stuDrawn = key;
  const teamTag = team ? `<div class="qz-s-team" style="--c:${team.c}">Team ${team.n}</div>` : '';
  const mates = team ? Object.entries(g.roster || {}).filter(([u, r]) => r.t === myT && u !== me).map(([, r]) => r.n) : [];
  let html = '';
  if (g.state === 'lobby') html = `<div class="qz-s-wait">${team ? '' : '<div class="dot"></div>'}<h2>You're in, <span id="qzMe"></span>!</h2>
    ${team ? `<p>You're in <b style="color:${team.c}">Team ${team.n}</b>${mates.length ? ' with <span id="qzMates"></span>' : ''}.</p>` : isT ? '<p>Your teacher will put you in a team soon.</p>' : ''}
    <p>Look at the big screen. The game starts soon.</p></div>`;
  else if (g.state === 'question' && q) {
    if (!qSeenAt[g.id + ':' + g.qi]) qSeenAt[g.id + ':' + g.qi] = performance.now();
    if (mine !== undefined) html = `<div class="qz-s-wait"><div class="dot"></div><h2>Answer sent!</h2><p>Waiting for everyone…</p></div>`;
    else html = `<div class="qz-s-q"><div class="qz-top"><span>Question ${g.qi + 1} of ${g.n}</span><span id="qzSL"></span></div><div class="qz-timebar"><b id="qzSB"></b></div>
      <p class="qz-s-prompt">${esc(q.p).replace(GAP, '_____')}</p>
      ${q.t === 'mc' ? `<div class="qz-s-opts">${(q.o||[]).map((o,i) => `<button class="qz-s-opt" data-a="${i}" style="--c:${QCOL[i % 6][0]}"><span class="qz-sh">${QCOL[i % 6][1]}</span><span>${esc(o)}</span></button>`).join('')}</div>`
        : `<form id="qzGap" class="bar"><input id="qzIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your answer" aria-label="Your answer" style="flex:1"><button class="pri">Send</button></form>`}</div>`;
  } else if ((g.state === 'reveal' || g.state === 'board') && q) {
    const ok = mine !== undefined && autoMark(q, mine.a);
    html = `<div class="qz-s-res ${ok ? 'ok' : 'no'}"><h2>${mine === undefined ? 'Too slow!' : ok ? 'Correct!' : 'Not this time'}</h2>
      ${sc ? `<p class="qz-s-pts">${ok ? '+' + sc.last : '+0'}</p><p>You: <b>${sc.s}</b> points${isT ? '' : ` · you're <b>${ordinal(sc.r)}</b> of ${sc.of}`}</p>` : ''}
      ${tsc ? `<p>Team ${team.n}: <b>${tsc.s}</b> points · <b>${ordinal(tsc.r)}</b> of ${(g.teamScores || []).length}</p>` : ''}
      ${!ok ? `<p>Answer: <b>${esc(keyText(q))}</b></p>` : ''}</div>`;
  } else if (g.state === 'final') {
    if (isT && tsc) html = `<div class="qz-s-res final" style="background:${team.c}"><h2>${tsc.r === 1 ? `Team ${team.n} wins!` : `Team ${team.n} came ${ordinal(tsc.r)}`}</h2><p class="qz-s-pts">${tsc.s}</p><p>team points</p>${sc ? `<p>You scored <b>${sc.s}</b> for your team.</p>` : ''}<p>Great game! Wait for your teacher.</p></div>`;
    else html = `<div class="qz-s-res final"><h2>${sc ? (sc.r === 1 ? 'You won!' : `You came ${ordinal(sc.r)}!`) : 'Game over'}</h2>${sc ? `<p class="qz-s-pts">${sc.s}</p><p>points · ${sc.of} players</p>` : ''}<p>Great game! Wait for your teacher.</p></div>`;
  }
  root.innerHTML = `<main><div class="st" id="qzs">${teamTag}<div class="qz-eyebrow">${isT ? 'Team battle' : 'Quiz race'} · ${esc(g.title)}</div>${html}</div></main>`;
  const n = $('#qzMe'); if (n) n.textContent = myStudent?.name || '';
  const m = $('#qzMates'); if (m) m.textContent = mates.join(', ');
  const send = a => {
    const ms = performance.now() - (qSeenAt[g.id + ':' + g.qi] || performance.now());
    myGA = {...myGA, ans: {...(myGA.ans || {}), [g.qi]: {a, ms: Math.round(ms)}}};
    write('gameans/' + myStudent.group + '__' + me, myGA); renderStudentGame();
  };
  root.querySelectorAll('.qz-s-opt').forEach(b => b.onclick = () => send(Number(b.dataset.a)));
  const gf = $('#qzGap'); if (gf) { gf.onsubmit = e => { e.preventDefault(); const v = $('#qzIn').value.trim(); if (v) send(v); }; $('#qzIn').focus(); }
  clearInterval(quizTimer); quizTimer = null;
  if (g.state === 'question' && mine === undefined) {
    const seen = qSeenAt[g.id + ':' + g.qi];
    const tick = () => { const left = Math.max(0, g.dur - (performance.now() - seen) / 1000); const l = $('#qzSL'), b = $('#qzSB'); if (l) l.textContent = Math.ceil(left) + 's'; if (b) b.style.width = (left / g.dur * 100) + '%'; if (left <= 0) { clearInterval(quizTimer); quizTimer = null; } };
    tick(); quizTimer = setInterval(tick, 250);
  }
}

/* ================ SUBSCRIPTIONS ================ */
function commonSubs(){
  subs.push(db.collection('tasks').onSnapshot(s => {
    tasks = new Map(s.docs.map(d => { const v = d.data(); return [v.id || d.id, {...v, id: v.id || d.id}]; }));
    refresh('tasks');
    if (teacher) importLibrary();
  }, onErr));
  if (teacher) {
    subs.push(db.collection('live').onSnapshot(s => {
      const prev = JSON.stringify(live);
      lives = new Map(s.docs.map(d => [d.id, d.data() || {}]));
      pickLive();
      if (prev !== JSON.stringify(live)) refresh('live');
    }, onErr));
  } else {
    subs.push(db.doc(liveDoc()).onSnapshot(s => {
      const prev = JSON.stringify(live);
      live = s.exists ? (s.data() || {}) : {};
      if (prev !== JSON.stringify(live)) refresh('live');
    }, onErr));
  }
}
/* Tasks Claude makes with your lessons live in library.json on the website.
   New ones are copied into your task list automatically (once each). */
let libImported = null;
async function importLibrary(){
  if (libDone || !teacher) return;
  libDone = true;
  try {
    const r = await fetch('library.json?v=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) return;
    library = (await r.json()).tasks || [];
    const st = await db.doc('settings/library').get();
    libImported = new Set(st.exists ? (st.data().imported || []) : []);
    const fresh = library.filter(t => t && t.id && !libImported.has(t.id));
    if (!fresh.length) return;
    for (const t of fresh) {
      const d = {id: t.id, title: String(t.title || 'Task'), ins: String(t.ins || ''), text: String(t.text || ''), level: String(t.level || ''), lesson: t.lesson ?? null, qs: (t.qs || []).map(q => ({t: q.t, p: String(q.p || ''), ...(q.o ? {o: q.o.map(String)} : {}), ...(q.k !== undefined ? {k: q.k} : {}), pts: Number(q.pts) || 1})), src: 'lesson', created: Date.now(), updated: Date.now()};
      if (!tasks.has(t.id)) await db.doc('tasks/' + t.id).set(d);
      libImported.add(t.id);
    }
    await db.doc('settings/library').set({imported: [...libImported]});
    say(`${fresh.length} new task${fresh.length>1?'s':''} from your lessons added to Tasks.`, 6000);
  } catch(e){ console.warn('library', e); }
}

function onErr(e){
  if (e && e.code === 'permission-denied' && !teacher && myStudent) {
    stopSubs(); myStudent = null;
    say('Your class code has changed, or your teacher removed you. Please join again.');
    location.hash = 'join'; route();
  } else say('Connection problem: ' + (e && e.message || e));
}
function refresh(what){
  const v = view();
  if (teacher) {
    if (v === 'live') { if (what === 'answers' || what === 'grades' || what === 'students') updateCards(); else renderLive(); }
    else if (v === 'tasks' && !editing && what !== 'answers') renderTasks();
    else if (v === 'students' && what !== 'answers') renderStudents();
    else if (v === 'preview' && (what === 'tasks' || what === 'live')) renderPreview();
    else if (v === 'settings' && (what === 'groups' || what === 'reviews')) renderSettings();
    else if (v === 'students' && what === 'profiles') renderStudents();
    else if (v === 'homework' && !hwEditing && ['homework','hwsubs','hwgrades','profiles','students'].includes(what)) renderHomeworkT();
    else if (v.startsWith('hw-') && ['homework','hwsubs','hwgrades','profiles'].includes(what)) { const a = document.activeElement; if (!(a && a.closest && a.closest('#hwCards') && /INPUT|TEXTAREA/.test(a.tagName))) renderHwMark(v.slice(3)); }
    if (v === 'quiz' && ['game','gameans','tasks','students','groups'].includes(what)) renderQuizHost();
    if (what === 'groups' && v !== 'settings') route();
  } else {
    if (v === 'class' && (what === 'tasks' || what === 'live' || what === 'game' || what === 'gameans')) renderStudent();
    if (['homework','hwsubs','hwgrades'].includes(what)) {
      drawNav(v);
      if (v === 'homework') renderStudentHomework();
      else if (v.startsWith('hw-')) { if (what === 'homework' && hwShown !== v.slice(3)) renderStudentHw(v.slice(3)); else if (hwShown === v.slice(3) && stuHw.has(hwShown) && $('#hf')) updateStudentHw(); else renderStudentHw(v.slice(3)); }
    }
  }
}
function becomeTeacher(){
  teacher = true; stopSubs(); commonSubs();
  let migrated = false;
  subs.push(db.collection('groups').onSnapshot(async s => {
    groups = new Map(s.docs.map(d => [d.id, d.data() || {}]));
    if (!groups.size && !migrated) {
      migrated = true;
      try { const k = await db.doc('settings/class').get(); const code = k.exists ? k.data().code : newCode();
        await db.doc('codes/' + code).set({group: 'main'}); await db.doc('groups/main').set({name: 'My class', level: '', code}); } catch(e){ say('Could not set up groups: ' + e.message); }
      return;
    }
    if (!groups.has(curGroup)) { curGroup = groupList()[0]?.[0] || null; try { localStorage.setItem('group', curGroup); } catch(e){} }
    pickLive();
    refresh('groups');
  }, onErr));
  subs.push(db.collection('students').onSnapshot(s => { students = new Map(s.docs.map(d => [d.id, d.data()])); refresh('students'); }, onErr));
  subs.push(db.collection('answers').onSnapshot(s => { answers = new Map(s.docs.map(d => [d.id, d.data() || {}])); refresh('answers'); }, onErr));
  subs.push(db.collection('grades').onSnapshot(s => { grades = new Map(s.docs.map(d => [d.id, d.data() || {tasks:{}}])); refresh('grades'); }, onErr));
  subs.push(db.collection('game').onSnapshot(s => { games = new Map(s.docs.map(d => [d.id, d.data()])); refresh('game'); }, onErr));
  subs.push(db.collection('gameans').onSnapshot(s => { gameAns = new Map(s.docs.map(d => [d.id, d.data()])); refresh('gameans'); }, onErr));
  subs.push(db.collection('profiles').onSnapshot(s => { profiles = new Map(s.docs.map(d => [d.id, d.data()])); refresh('profiles'); }, onErr));
  subs.push(db.collection('homework').onSnapshot(s => { homework = new Map(s.docs.map(d => { const v = d.data(); return [v.id || d.id, {...v, id: v.id || d.id}]; })); refresh('homework'); }, onErr));
  subs.push(db.collection('hwsubs').onSnapshot(s => { hwSubs = new Map(s.docs.map(d => [d.id, d.data()])); refresh('hwsubs'); }, onErr));
  subs.push(db.collection('hwgrades').onSnapshot(s => { hwGrades = new Map(s.docs.map(d => [d.id, d.data()])); refresh('hwgrades'); }, onErr));
  subs.push(db.collection('reviews').onSnapshot(s => { reviews = new Map(s.docs.map(d => [d.id, d.data()])); refresh('reviews'); if (view() === 'home') drawReviewList(); }, onErr));
  try { const d = sessionStorage.getItem('draft'); if (d) editing = JSON.parse(d); } catch(e){}
}
function startStudent(){
  stopSubs();
  if (!myStudent?.group) { myStudent = null; say('Please join your class again with your class code.'); location.hash = 'join'; return; }
  commonSubs();
  subs.push(db.doc('answers/' + me).onSnapshot(s => {
    if (s.metadata && s.metadata.fromCache && !myAnsLoaded) return;
    if (!myAnsLoaded) {
      const server = s.exists ? (s.data() || {}) : {};
      myAns = {...server, tasks: {...(server.tasks || {}), ...(myAns.tasks || {})}, seen: Date.now()};
      myAnsLoaded = true;
      write('answers/' + me, myAns);
      loadedCbs.splice(0).forEach(f => f());
      stuDrawn = null; renderStudent();
    }
  }, onErr));
  subs.push(db.doc('game/' + myStudent.group).onSnapshot(s => { myGame = s.exists ? s.data() : null; refresh('game'); }, e => console.warn('game', e)));
  subs.push(db.doc('gameans/' + myStudent.group + '__' + me).onSnapshot(s => { const d = s.exists ? s.data() : null; if (d && (!myGA || myGA.game !== d.game || Object.keys(d.ans || {}).length > Object.keys(myGA.ans || {}).length)) { myGA = d; refresh('gameans'); } }, e => console.warn('gameans', e)));
  const hwA = new Map(), hwB = new Map(), mergeHw = () => { stuHw = new Map([...hwA, ...hwB]); refresh('homework'); };
  subs.push(db.query('homework', 'groups', 'array-contains', myStudent.group).onSnapshot(s => { hwA.clear(); s.docs.forEach(d => hwA.set(d.data().id || d.id, {...d.data(), id: d.data().id || d.id})); mergeHw(); }, e => console.warn('hw', e)));
  if (myStudent.pid) subs.push(db.query('homework', 'pids', 'array-contains', myStudent.pid).onSnapshot(s => { hwB.clear(); s.docs.forEach(d => hwB.set(d.data().id || d.id, {...d.data(), id: d.data().id || d.id})); mergeHw(); }, e => console.warn('hw2', e)));
  subs.push(db.query('hwsubs', 'owner', '==', mySid()).onSnapshot(s => { const fresh = new Map(s.docs.map(d => [d.id, d.data()])); for (const [k, v] of hwSubs) if (!fresh.has(k) || (v.updated || 0) > (fresh.get(k).updated || 0)) fresh.set(k, v); hwSubs = fresh; refresh('hwsubs'); }, e => console.warn('hwsubs', e)));
  subs.push(db.query('hwgrades', 'owner', '==', mySid()).onSnapshot(s => { hwGrades = new Map(s.docs.map(d => [d.id, d.data()])); refresh('hwgrades'); }, e => console.warn('hwgrades', e)));
  subs.push(db.doc('grades/' + me).onSnapshot(s => {
    myGrade = s.exists ? {tasks:{}, ...s.data()} : {tasks:{}};
    updateStudentStatus();
    if (!curTask()) { const mk = $('#marks'); if (mk) mk.outerHTML = marksHTML(); }
  }, () => {}));
}

/* ================ BOOT ================ */
onSnapshot(doc(fs, 'settings/site'), s => { site = s.exists() ? s.data() : {}; drawNav(view()); if (view() === 'home') renderHome(); }, () => {});
let booted = false;
onAuthStateChanged(auth, async u => {
  me = u ? u.uid : null; teacher = false; myStudent = null;
  if (u && !u.isAnonymous) {
    try { const s = await db.doc('settings/teacher').get(); teacherUid = s.exists ? s.data().uid : null; } catch(e){ teacherUid = null; }
    if (teacherUid === u.uid) { becomeTeacher(); if (!TEACHER_VIEWS.includes(view())) location.hash = 'live'; }
  } else if (u && u.isAnonymous) {
    try { const s = await db.doc('students/' + u.uid).get(); if (s.exists) { myStudent = s.data(); startStudent(); if (['home','join',''].includes(view())) location.hash = 'class'; } }
    catch(e){ myStudent = null; }
  }
  booted = true;
  route();
});
