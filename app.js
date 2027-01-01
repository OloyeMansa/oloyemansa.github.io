import { firebaseConfig } from './config.js';
import { ic } from './icons.js?v=51';
import { qrcode } from './qrcode.js?v=51';
import { LEVELS, LEVEL_INFO, ALLWORDS, SETS } from './content.js?v=51';
import { SLIDES, ASK, slideHTML, steps, forStudents, toText, fromText, parseLesson, LESSON_EXAMPLE, problem as slideProblem, card, LINES3 } from './lessons.js?v=51';
import { addKinds } from './kinds.js?v=51';
import { face, moodFor, sfx, muted, setMuted, confetti, toast, levelOf, levelHTML as xpHTML, BADGES, badgeHTML } from './fun.js?v=51';
import { initPractice, sayBtns, tilesHTML, speak, streakOf, xpWeek, canSpeak, loose, mergeP } from './practice.js?v=51';
import { penLine, shrinkTitle, levelLine, handTick, tickEnd, glide, skel, homeMoves } from './motion.js?v=51';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInAnonymously, signInWithPopup, GoogleAuthProvider, signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, doc, collection, setDoc, deleteDoc, getDoc, onSnapshot, query, where, getDocs, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const $ = s => document.querySelector(s);
window.__booted = true;
const root = $('#app'), banner = $('#banner'), navEl = $('#nav');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const norm = s => String(s ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?;:"“”]/g, '').replace(/[-–]/g, ' ').replace(/\s+/g, ' ').trim();
/* In a whole sentence, or in "o'clock", a missing apostrophe is not a mistake. In a one-word answer (doesnt) it is. */
const APO = new Set(`o'clock don't doesn't didn't isn't aren't wasn't weren't can't won't couldn't shouldn't wouldn't haven't hasn't hadn't mustn't needn't i'm you're they're he's she's that's what's there's i've you've they've you'll they'll`.split(' '));
const apoOf = Object.fromEntries([...APO].map(w => [w.replace("'", ''), w]));
const soft = s => { const w = norm(s).split(' '); return w.map(x => x === 'oclock' || (w.length > 2 && apoOf[x]) ? apoOf[x] : x).join(' '); };
const mixed = a => { a = [...a]; let seed = 7; for (const c of a.join(' ')) seed = (seed * 31 + c.charCodeAt(0)) % 9973; const same = a.join('|'); for (let i = a.length - 1; i > 0; i--) { seed = (seed * 137 + 71) % 9973; const j = Math.floor(seed / 9973 * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (a.length > 1 && a.join('|') === same) a.push(a.shift()); return a; };
const KINDS = {}; // more question types, see kinds.js
addKinds(KINDS, {mixed, norm: s => norm(s), picHTML: (q, c) => picHTML(q, c)});
const TYPES = {mc:'Multiple choice', gap:'Gap fill / short answer', order:'Put the words in order', listen:'Listen and write', write:'Writing (you mark it)', ...Object.fromEntries(Object.entries(KINDS).map(([k, x]) => [k, x.name]))};
const KEYED = ['gap','order','listen'];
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
/* Every other teacher has a separate part of the database, t/<their id>/…, with the same shape as the owner's.
   full() adds that part to a path, so the rest of the code is the same for all teachers. */
let tid = ''; try { tid = localStorage.getItem('cls') || ''; } catch(e){}
const setTid = t => { tid = t || ''; try { tid ? localStorage.setItem('cls', tid) : localStorage.removeItem('cls'); } catch(e){} };
const SHARED = /^(codes|teachers|invites|reviews|back|share)(\/|$)|^settings\/(site|teacher)$/;
const full = p => tid && !SHARED.test(p) ? `t/${tid}/${p}` : p;
/* Right answers are kept apart. tasks/<id> and homework/<id> are what students get (no key); keys/<id> and hwkeys/<id> hold the
   full questions, and the rules open them to a student only after the teacher has marked that student's work. */
const keyPath = p => { const m = /^(tasks|homework)\/(.+)$/.exec(p); return m ? (m[1] === 'tasks' ? 'keys/' : 'hwkeys/') + m[2] : null; };
function hideKey(q){
  const {k, ...o} = q, T = String(k ?? '');
  if (q.t === 'order') o.w = mixed(T.split('/')[0].trim().split(/\s+/));
  if (q.t === 'listen') o.say = T.split('/')[0].trim();
  if (KINDS[q.t]?.hide) return KINDS[q.t].hide(q, o);
  return o;
}
let keys = new Map(), hwKeys = new Map(); // full questions, by id
/* a lesson's notes are for the teacher only: they are kept in lnotes/<id>, which students can't open */
const cutNotes = d => { const n = {}; return [{...d, nn: 1, slides: d.slides.map((s, i) => { const {note, ...x} = s; if (note) n[i] = note; return x; })}, n]; };
const unhide = (t, m) => t?.h && m.has(t.id) ? {...t, qs: m.get(t.id), h: 0} : t; // h: 0, so saving it again hides the answers again
const db = {
  doc: p => ({
    set: d => { const k = keyPath(p);
      if (p.startsWith('lessons/') && d.slides && !d.nn) { const [x, n] = cutNotes(d), b = writeBatch(fs); b.set(doc(fs, full('lnotes/' + p.slice(8))), {n}); b.set(doc(fs, full(p)), x); return b.commit(); }
      if (k && d.qs && !d.h) { const b = writeBatch(fs); b.set(doc(fs, full(k)), {qs: d.qs}); b.set(doc(fs, full(p)), {...d, qs: d.qs.map(hideKey), h: 1}); return b.commit(); }
      return setDoc(doc(fs, full(p)), tid && /^(codes|back|share)\//.test(p) ? {...d, t: tid} : d); },
    merge: d => setDoc(doc(fs, full(p)), d, {merge: true}),
    delete: () => { const k = p.startsWith('lessons/') ? 'lnotes/' + p.slice(8) : keyPath(p); if (!k) return deleteDoc(doc(fs, full(p))); const b = writeBatch(fs); b.delete(doc(fs, full(p))); b.delete(doc(fs, full(k))); return b.commit(); },
    get: async () => wrapDoc(await getDoc(doc(fs, full(p)))),
    onSnapshot: (cb, err) => onSnapshot(doc(fs, full(p)), s => cb(wrapDoc(s)), err)
  }),
  collection: p => ({ onSnapshot: (cb, err) => onSnapshot(collection(fs, full(p)), s => cb({ docs: s.docs.map(wrapDoc), metadata: s.metadata }), err) }),
  query: (p, field, op, val) => ({ onSnapshot: (cb, err) => onSnapshot(query(collection(fs, full(p)), where(field, op, val)), s => cb({ docs: s.docs.map(wrapDoc), metadata: s.metadata }), err) })
};
/* Saving. patch() sends only the part that changed, so a second tab can never wipe the rest of the document. */
const writers = {}, isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const deep = (a, b) => { const o = {...a}; for (const k in b) o[k] = isObj(o[k]) && isObj(b[k]) ? deep(o[k], b[k]) : b[k]; return o; };
const saving = path => !!writers[path]?.busy, anySaving = () => Object.values(writers).some(w => w.busy);
const NONET = 'No internet. Keep this page open. Your work will be sent when the connection is back.', NONETS = 'No internet. Your answers are saved on this device. They will be sent when the connection is back.';
const nonet = () => teacher ? NONET : NONETS;
/* A student's unsent work also stays on the device, so closing or refreshing the page can't lose it. */
const outKey = () => 'out:' + me + ':' + tid, OUT = /^(answers|hwsubs)\//;
const outAll = () => { try { return JSON.parse(localStorage.getItem(outKey()) || '{}') || {}; } catch(e){ return {}; } };
const outSet = o => { try { Object.keys(o).length ? localStorage.setItem(outKey(), JSON.stringify(o)) : localStorage.removeItem(outKey()); } catch(e){} };
function outPut(path, d){ if (teacher || !OUT.test(path)) return; const x = path.startsWith('hw') ? d : {...(d.tasks ? {tasks: d.tasks} : {}), ...(d.pr ? {pr: d.pr} : {})}; if (!Object.keys(x).length) return; const o = outAll(); o[path] = deep(o[path] || {}, x); outSet(o); }
function outDel(path){ if (teacher || !OUT.test(path)) return; const o = outAll(); if (path in o) { delete o[path]; outSet(o); } }
/* Answers are saved one by one (aq: {number: answer}), so two devices can't replace each other's work. fillA() makes the usual list. */
const fillA = e => { if (!e?.aq) return e; const a = [...(e.a || [])]; for (const [i, v] of Object.entries(e.aq)) a[i] = v; for (let i = 0; i < a.length; i++) if (a[i] === undefined) a[i] = ''; return {...e, a}; };
const fillT = d => d?.tasks ? {...d, tasks: Object.fromEntries(Object.entries(d.tasks).map(([k, e]) => [k, fillA(e)]))} : d;
/* what changed in a form since the last save */
function changes(f, collect, qs, a){
  let last = (qs || []).map((q, i) => a[i] ?? (q.t === 'mc' ? null : ''));
  f._other = b => { const c = collect(); return last.some((v, i) => (b?.[i] ?? (qs[i].t === 'mc' ? null : '')) !== v && c[i] === v); };
  f._again = () => { last = last.map(() => undefined); };
  return () => { const c = collect(), aq = {}; c.forEach((v, i) => { if (v !== last[i]) aq[i] = v; }); last = c; return {c, aq}; };
}
const notSent = new Set(), cheer1 = new Map(); // refused saves; points to give when the work has really arrived
let slowT = null;
function write(path, data, merge){
  const w = writers[path] ||= {busy: false, next: null};
  w.next = merge && w.next ? {d: deep(w.next.d, data), merge: w.next.merge} : {d: data, merge: !!merge}; if (merge) outPut(path, data);
  if (w.busy) return;
  w.busy = true;
  slowT ||= setTimeout(function slow(){ slowT = null; if (anySaving()) { say(nonet()); slowT = setTimeout(slow, 5000); } }, 6000);
  (async () => {
    let bad = false;
    while (w.next) { const x = w.next; w.next = null;
      try { await db.doc(path)[x.merge ? 'merge' : 'set'](x.d); if (x.d.tasks || !path.startsWith('answers/')) bad = false; }
      catch(e){
        if (/permission-denied|invalid-argument/.test(e.code || '')) { bad = true;
          if (!teacher && path.startsWith('answers/') && x.d.tasks && Object.keys(x.d).length > 1) { const {tasks: _, ...rest} = x.d; w.next = {d: w.next ? deep(rest, w.next.d) : rest, merge: true}; } // the practice points can still be saved
          say(teacher ? 'Not allowed to save that.' : 'This could not be saved. Your class code may have changed, or your teacher has already marked it.', 9000); }
        else { say('Could not save. Trying again…'); w.next = w.next ? (w.next.merge ? {d: deep(x.d, w.next.d), merge: x.merge} : w.next) : x; await new Promise(r => setTimeout(r, 4000)); }
      }
    }
    w.busy = false;
    if (bad) { const o = outAll(); if (o[path]) { o[path]._f = (o[path]._f || 0) + 1; if (o[path]._f > 1) delete o[path]; outSet(o); } notSent.add(path); } else { outDel(path); notSent.delete(path); }
    if (!anySaving()) { clearTimeout(slowT); slowT = null; if ([NONET, NONETS].includes(banner.textContent) || /Trying again/.test(banner.textContent)) say('Saved.', 2500); }
    const give = cheer1.get(path); if (give) { cheer1.delete(path); if (!bad) give(); }
    document.dispatchEvent(new CustomEvent(bad ? 'notsent' : 'saved', {detail: path}));
  })();
}
const patch = (path, data) => write(path, data, true);
let flushFn = null; // the save that is still waiting for a pause in typing
const flushSave = () => { const f = flushFn; flushFn = null; if (f) f(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
addEventListener('beforeunload', e => { flushSave(); if (anySaving()) { e.preventDefault(); e.returnValue = ''; } });

/* --- state --- */
let me = null, teacher = false, teacherUid = undefined, myStudent = null;
let site = {}, klass = {}; try { site = JSON.parse(localStorage.getItem('site') || '{}') || {}; } catch(e){}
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
function setGroup(id){ curGroup = id; if (courseFor(id)) { courseSel = null; try { localStorage.removeItem('crs'); } catch(e){} } markTask = null; try { localStorage.setItem('group', id); } catch(e){} pickLive(); route(); }
let tasks = new Map(), live = {}, answers = new Map(), grades = new Map(), students = new Map();
let myAns = {tasks:{}}, myAnsLoaded = false, myGrade = {tasks:{}};
let editing = null, showKeyOn = false;
let subs = [];
const stopSubs = () => { subs.forEach(u => { try { u(); } catch(e){} }); subs = []; };
const nameOf = id => (students.get(id)?.name) || 'Student';

/* ================ marking helpers ================ */
function autoMark(q, a){
  if (q.t === 'mc') return a === undefined || a === null || a === '' ? false : Number(a) === Number(q.k);
  if (KEYED.includes(q.t)) { if (!a) return false; return String(q.k||'').split('/').map(soft).filter(Boolean).includes(soft(a)) || (q.t === 'listen' && String(q.k||'').split('/').map(loose).includes(loose(a))); }
  if (KINDS[q.t]) return !!a && KINDS[q.t].frac(q, a) === 1;
  return null;
}
const autoPts = (q, a) => KINDS[q.t] ? Math.round((a ? KINDS[q.t].frac(q, a) : 0) * pts(q) * 2) / 2 : autoMark(q, a) ? pts(q) : 0;
const pts = q => Number(q.pts) > 0 ? Number(q.pts) : 1;
const maxOf = t => (t.qs||[]).reduce((s,q) => s + pts(q), 0);
const ansText = (q, a) => (a === undefined || a === null || a === '') ? '' : q.t === 'mc' ? ((q.o||[])[a] ?? '') : nice(q, String(a));
// a short first line without a full stop is the title of the text
const passageHTML = t => { const x = t && t.text ? String(t.text).trim() : ''; if (!x) return ''; const m = x.match(/^([^\n]{2,60}[^\n.!?:,;])\n+([\s\S]+)$/);
  return `<div class="passage"><div class="ptag">Read</div>${m ? `<b class="pt">${esc(m[1])}</b>` : ''}<p>${esc(m ? m[2] : x)}</p></div>`; };
const keyText = q => q.t === 'mc' ? ((q.o||[])[q.k] ?? '') : KEYED.includes(q.t) ? String(q.k||'').split('/')[0].trim() : KINDS[q.t] ? KINDS[q.t].key(q) : '';
const showAns = q => nice(q, keyText(q)), nice = (q, v) => KINDS[q.t]?.nice ? KINDS[q.t].nice(v) : v;
let markTask = null; // the teacher is marking a task that is no longer live
/* a task that was left open does not stay on the students' class page for days; they can still open it to finish */
const OLD = 12 * 3600e3; let finishOld = null;
const isOld = l => !!l?.taskId && !!l.at && Date.now() - l.at > OLD;
const curTask = () => teacher && markTask && view() === 'live' ? tasks.get(markTask) : live.taskId && (teacher || !isOld(live) || finishOld === live.taskId) ? tasks.get(live.taskId) : null;
const oldHTML = () => { const t = !teacher && isOld(live) && tasks.get(live.taskId), e = t && myAns.tasks?.[t.id]; return t && myAnsLoaded && e?.status !== 'submitted' && !(myGrade.tasks || {})[t.id] ? `<div class="gopen oldt"><span class="grow"><b>From the last lesson:</b> ${esc(t.title)}</span><button class="ghost sm" id="oldB">${e ? 'Finish it' : 'Open it'}</button></div>` : ''; };
document.addEventListener('click', e => { if (e.target.closest?.('#oldB')) { finishOld = live.taskId; stuDrawn = null; renderStudent(true); } });

/* ================ routing ================ */
const TEACHER_VIEWS = ['today','lesson','calendar','live','tasks','homework','students','settings','preview','quiz'];
let lastV = null, booted = false, routed = null;
function route(){
  const v = location.hash.slice(1) || 'home';
  document.body.classList.remove('present'); document.body.dataset.v = v.split('-')[0]; document.body.classList.toggle('pub', !teacher); $('#dlg')?.close();
  if (v !== lastV) { lastV = v; scrollTo(0, 0); }
  if (v !== 'live') markTask = null; if (v !== routed) { routed = v; unpeek(); }
  callStudent();
  drawNav(v);
  if (!booted && !v.startsWith('parent-') && !['home','practice','level','privacy'].includes(v) && !v.startsWith('p-')) { root.innerHTML = skel(view()); return; }
  if (v.startsWith('p-') && (!booted || (myStudent && !teacher && !myAnsLoaded && !v.startsWith('p-abc')))) { root.innerHTML = skel(v, 'prLoad'); return; }
  if (v === 'privacy') return renderPrivacy();
  if (v === 'badges') { if (!teacher && myStudent && myAnsLoaded) return renderBadges(); if (!teacher && myStudent) { root.innerHTML = skel(v, 'prLoad'); return; } }
  if (v === 'practice' || v === 'level' || v.startsWith('p-')) return practice.render(v);
  if (teacher && v.startsWith('st-')) return renderReport(v.slice(3));
  if (v.startsWith('parent-')) return renderParent(v.slice(7));
  if (!teacher && myStudent && v === 'calendar') return renderCalendar();
  if (!teacher && myStudent && v.startsWith('les-')) return renderPastLesson(v.slice(4));
  if (v === 'join') return renderJoin();
  if (v === 'teacher') return renderTeacherLogin();
  if (v.startsWith('invite-')) return renderInvite(v.slice(7));
  if (v === 'class') return myStudent ? renderStudent(true) : (location.hash = 'join');
  if (!teacher && myStudent && v === 'homework') return renderStudentHomework();
  if (!teacher && myStudent && v.startsWith('hw-')) return renderStudentHw(v.slice(3));
  if (teacher && v.startsWith('hw-')) return renderHwMark(v.slice(3));
  if (TEACHER_VIEWS.includes(v)) {
    if (!teacher) return myStudent && v === 'homework' ? renderStudentHomework() : renderTeacherLogin();
    if (v === 'homework') return renderHomeworkT();
    if (v === 'quiz') return renderQuizHost();
    if (v === 'today') return renderToday();
    if (v === 'lesson') return renderLesson(true);
    if (v === 'calendar') return renderCalendar();
    if (v === 'tasks') return renderTasks();
    if (v === 'students') return renderStudents();
    if (v === 'settings') return renderSettings();
    if (v === 'preview') return renderPreview();
    return renderLive();
  }
  renderHome();
}
addEventListener('hashchange', route); addEventListener('hashchange', () => shrinkAsk());
const view = () => location.hash.slice(1) || 'home';
function drawNav(v){
  document.body.classList.toggle('pub', !teacher);
  let items; // [view, label, icon, goes under "More" on phones]
  if (teacher) items = [['today','Today','house'],['live','Live','radio'],['tasks','Course','book-open'],['homework','Homework','clipboard-list'],['students','Students','users',1],['calendar','Calendar','calendar-check',1],['settings','Settings','settings',1],['preview','Student view','eye',1],['practice','Practice','dumbbell',1],['out','Sign out','log-out',1]];
  else if (myStudent) { const todo = myHwList().filter(h => ['','w','n'].includes(hwStatus(h).k)).length; items = [['class','My class','house'],['homework','Homework','clipboard-list'],['practice','Practice','dumbbell'],['home','About','graduation-cap'],['leave','Leave','log-out',1]]; if (todo) items[1][4] = todo; }
  else items = [['home','Home','house'],['level','Level test','target'],['practice','Practice','dumbbell'],['join','Join class','log-in']];
  if (v.startsWith('parent-') && !teacher) items = []; // parents only need this page
  document.body.classList.toggle('par', v.startsWith('parent-') && !teacher);
  const cur = v.startsWith('hw-') ? 'homework' : v.startsWith('st-') ? 'students' : v.startsWith('p-') ? 'practice' : v === 'badges' || v.startsWith('les-') || (v === 'calendar' && !teacher) ? 'class' : v === 'lesson' ? 'live' : v === 'quiz' ? 'live' : v, more = items.some(i => i[3]);
  document.body.classList.toggle('teach', !!teacher && (TEACHER_VIEWS.includes(v) || v === 'practice' || v.startsWith('p-') || v.startsWith('st-') || v.startsWith('hw-')));
  navEl.classList.remove('open'); const was = navEl.querySelector('[aria-current]')?.dataset.v;
  navEl.innerHTML = items.map(([h,l,i,m,n]) => `<a href="#${h}" data-v="${h}" class="${m?'m':''}" ${h===cur?'aria-current="page"':''}>${ic(i, 22)}<span>${l}</span>${n?`<em aria-label="${n} to do">${n}</em>`:''}</a>`).join('') + (more ? `<button class="mo ${items.some(i => i[3] && i[0] === cur) ? 'on' : ''}" aria-expanded="false">${ic('menu', 22)}<span>More</span></button>` : ''); glide(navEl, was);
  const mo = navEl.querySelector('.mo'); if (mo) mo.onclick = () => mo.setAttribute('aria-expanded', navEl.classList.toggle('open'));
  const out = navEl.querySelector('[data-v=out]'), leave = navEl.querySelector('[data-v=leave]');
  if (out) out.onclick = e => { e.preventDefault(); signOut(auth).then(() => { location.hash = 'home'; location.reload(); }); };
  if (leave) leave.onclick = async e => { e.preventDefault(); navEl.classList.remove('open');
    const r = await ask('Leave this class?', (myStudent.bk ? `Write down your own code first: ${neat(myStudent.bk)}. It opens your marks and practice again. ` : 'Your marks and practice on this device will be lost. ') + 'If you only have a new class code, choose "Use another code".', ['Use another code', 'Leave', 'Stay']);
    if (r === 0) { moving = true; if (view() === 'join') route(); else location.hash = 'join'; }
    if (r === 1) { try { await db.doc('students/' + me).delete(); } catch(err){} await signOut(auth); location.hash = 'home'; location.reload(); } };
  $('#brandName').textContent = shortName();
  document.title = site.name || 'English class';
}

/* ================ HOME ================ */
const PLANE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><path d="M21.5 3.6 2.9 10.8c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.8.8.4 0 .6-.2.9-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.3-1.5ZM9 13.4l9.3-5.9c.4-.3.8-.1.5.2l-7.7 7-.3 3.3L9 13.4Z"/></svg>';
const tgUser = () => { const s = site; const raw = (s.telegram || (String(s.contact || '').match(/@([A-Za-z0-9_]{5,32})/) || [])[1] || '').replace(/^@/, '').trim(); return /^[A-Za-z0-9_]{5,32}$/.test(raw) ? raw : ''; };
const TRY = [['Yesterday I ___ to school.', 'went', ['go','went','goed']], ['She ___ pizza every Friday.', 'eats', ['eat','eats','eating']], ['If it rains, we ___ at home.', 'will stay', ['will stay','stayed','staying']]];
let tryI = 0, tryDone = [];
const tgLink = (label, cls, text) => { const u = tgUser(); return u ? `<a class="tg ${cls || ''}" href="https://t.me/${u}${text ? '?text=' + encodeURIComponent(text) : ''}" target="_blank" rel="noopener" aria-label="${esc(label)}">${PLANE}<span>${esc(label)}</span></a>` : ''; };
const TGHI = "Hello! I found your website and I'd like to ask about English lessons.";
const whoAmI = () => String(site.name || '').replace(/^English with\s+/i, '').trim();
const shortName = () => String(site.name || 'English class').replace(/\s*\([^)]*\)\s*$/, '');
function offersHTML(){
  const rows = String(site.offers || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(r => r[0]);
  return rows.length ? `<section class="offers sec" id="lessons"><div class="in"><h2>Lessons</h2><div class="ofg">${rows.map(([n, p, d]) => `<div class="of"><h3>${esc(n)}</h3>${p ? `<p class="ofp">${esc(p)}</p>` : ''}${d ? `<p>${esc(d)}</p>` : ''}</div>`).join('')}</div>${tgLink('Ask about lessons', '', "Hello! I'd like to ask about English lessons.")}</div></section>` : '';
}
const shrinkAsk = shrinkTitle();
const IDEA = {A1: 'It is raining. I am at home.', A2: "It's raining, so I'm staying at home.", B1: 'I was going to go out, but it started raining.', B2: "I would have gone out if it hadn't started raining.", C1: "Had it not been for the rain, I'd have been out for hours."};
/* word of the day: choose the meaning first, then see the meaning and the sentence */
let wodDone = '';
function wordGame(b, w){
  const day = Math.floor(Date.now() / 864e5), set = (SETS[w.level] || []).find(x => x.words.some(y => y.w === w.w))?.words || ALLWORDS, head = x => x.m.split(' ')[0];
  const wrong = set.filter(x => x.w !== w.w && x.m !== w.m).map((x, i) => [(head(x) === head(w) ? 0 : 1e3) + (i * 7 + day) % 97, x.m]).sort((x, y) => x[0] - y[0]).slice(0, 2).map(x => x[1]), o = [...wrong]; o.splice(day % 3, 0, w.m);
  const end = tap => { wodDone = w.w; const i = w.s.toLowerCase().indexOf(w.w.toLowerCase()), s = i < 0 ? esc(w.s) : esc(w.s.slice(0, i)) + `<mark>${esc(w.s.slice(i, i + w.w.length))}</mark>` + esc(w.s.slice(i + w.w.length));
    b.classList.add('ok'); b.classList.toggle('new', !!tap); b.innerHTML = `<p class="mean">${ic('check', 22)}${esc(w.m)}</p><blockquote>${s}</blockquote><div class="cta"><a class="btn line" href="#practice">Practise more words</a></div>`; if (tap) b.querySelector('a').focus({preventScroll: true}); };
  if (wodDone === w.w) return end();
  b.innerHTML = `<p class="wqh">What does it mean?</p>${o.map(x => `<button type="button">${esc(x)}</button>`).join('')}`;
  b.querySelectorAll('button').forEach((x, i) => x.onclick = () => { if (o[i] !== w.m) { x.disabled = true; x.classList.add('bad'); return; } b.style.minHeight = b.offsetHeight + 'px'; x.classList.add('yes'); setTimeout(() => b.isConnected && end(true), 420); });
}
function renderHome(){
  const s = site, wod = ALLWORDS.filter(w => /A2|B1|B2/.test(w.level)), w = wod[Math.floor(Date.now() / 864e5) * 7 % wod.length];
  const ps = String(s.about || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean), bye = ps.length > 1 && ps.at(-1).length < 80 ? ps.pop() : '';
  root.innerHTML = `
  <section class="hero"><div class="in">
    <div><p class="whoi">Online English lessons${whoAmI() && whoAmI() !== site.name ? ` with ${esc(whoAmI())}` : ''}</p><h1>${esc(s.headline || "Welcome! Let's learn English together.")}</h1>
      <p class="tag">${esc(s.tagline || 'Live lessons, fun exercises on your phone or laptop, and feedback straight away.')}</p>
      <div class="cta"><a class="btn red big" href="#level">Check your level</a><a class="btn line big" href="${myStudent ? '#class' : teacher ? '#today' : '#join'}">${myStudent || teacher ? 'Go to my class' : 'I have a class code'}</a></div>
      ${tgUser() ? `<p class="under">Questions? ${tgLink('Message me on Telegram', 'txt', TGHI)}</p>` : ''}</div>
    <div class="stage"><div class="devs" aria-hidden="true"><picture class="da"><source media="(max-width:700px)" srcset="top-am-back.webp"><img src="top-a-back.webp" alt=""></picture></div><div class="scene"><img src="teacher-cut.webp" width="677" height="1100" alt="${esc(shortName())}: your teacher, smiling"></div><picture class="da df" aria-hidden="true"><source media="(max-width:700px)" srcset="top-am-front.webp"><img src="top-a-front.webp" alt=""></picture><div class="note" id="try"></div></div>
  </div></section>
  <section class="levels sec"><div class="in"><div><h2>Where is your English now?</h2><p>Tap a step to see what you can do at each level. Then take the free test and find yours in about five minutes.</p><a class="btn pri big" href="#level">Take the level test</a></div>
    <div class="lv" id="lad" data-l="A1"><div class="lvs" aria-live="polite">${LEVELS.map((l, i) => `<div class="lvi${i ? '' : ' on'}" data-i="${l}"><p class="lvq" lang="en">${IDEA[l].split(' ').map((x, j) => `<span style="--d:${j}">${esc(x)}</span>`).join(' ')}</p><p class="lvd"><b>${LEVEL_INFO[l][0]}.</b> ${esc(LEVEL_INFO[l][1])}</p></div>`).join('')}</div>
      <div class="lvt" role="group" aria-label="Levels"><i aria-hidden="true"></i>${LEVELS.map((l, i) => `<button type="button" data-lv="${l}" aria-pressed="${!i}" aria-label="${l} ${LEVEL_INFO[l][0]}">${l}</button>`).join('')}</div><a class="btn lvb" href="#level">Is this my level?</a></div></div></section>
  <section class="how sec"><div class="in"><h2>How lessons work</h2><div class="hst" role="group" aria-label="Steps">${['Write to me', 'Meet online', 'Answer and get your mark', 'Practise at home'].map((x, i) => `<button type="button" data-st="${i}"${i ? '' : ' aria-current="step"'}><i>${i + 1}</i><span>${x}</span></button>`).join('')}</div><ol class="steps" tabindex="0" aria-label="How lessons work">
    <li><div class="scr" aria-hidden="true"><span class="bub me">Hello! I'd like to ask about English lessons.</span><span class="bub">Hello! What is your level now?</span><span class="bub me">I think A2.</span></div><h3><i>1</i>Write to me</h3><p>${tgUser() ? `${tgLink('Message me on Telegram', 'txt', TGHI)} and tell me what you need. ` : ''}Take the <a href="#level">level test</a> first if you like.</p></li>
    <li><div class="scr" aria-hidden="true"><span class="hint">Your first name</span><span class="f">Type your name</span><span class="hint">Class code</span><span class="f code">ABCDE</span><span class="b">Join</span></div><h3><i>2</i>Meet online</h3><p>We talk on a video call. You open this website next to it with a short class code. You don't need an account.</p></li>
    <li><div class="scr" aria-hidden="true"><span class="stamp">9/10</span><span class="y">speak ✓</span><span>He go to work.</span><span class="pen">goes! Remember the -es</span></div><h3><i>3</i>Answer and get your mark</h3><p>Exercises and games open on your phone during the lesson. You see your score and the corrections.</p></li>
    <li><div class="scr" aria-hidden="true"><svg class="e" viewBox="0 0 64 56" aria-hidden="true"><path fill="#c9772f" d="M10 48V26C5 23 3 19 4 15 7 7 16 4 32 4s25 3 28 11c1 4-1 8-6 11v22a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6Z"/><path fill="#ffe3ae" d="M15 47V23c-5-2-7-5-6-8 2-5 10-7 23-7s21 2 23 7c1 3-1 6-6 8v24a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3Z"/></svg><span class="w">bread</span><span class="o">something you wear</span><span class="o on">food made from flour</span></div><h3><i>4</i>Practise at home</h3><p>Words and sentences at your level. Your mistakes come back until you know them.</p></li>
  </ol></div></section>
  <section class="wod sec"><div class="in"><div><h2>Word of the day</h2><p class="wodw" style="--n:${Math.max(6, ...w.w.split(' ').map(x => x.length))}">${esc(w.w)}</p><button type="button" class="sayb" data-say="${esc(w.w + '|' + w.s)}" aria-label="Listen">${ic('volume-2', 24)}</button></div><div class="wq" id="wodq" aria-live="polite"></div></div></section>
  ${offersHTML()}
  ${reviewsHTML()}
  <section class="about sec" id="about"><div class="in"><div class="abt"><h2>${esc(s.aboutTitle || 'About your teacher')}</h2>
    <div class="letter">${ps.map(x => `<p>${esc(x)}</p>`).join('')}</div>
    <div class="bye">${bye ? `<p>${esc(bye)}</p>` : ''}<span class="sig" role="img" aria-label="Mansa"></span></div>
    <div class="abc">${s.contact && !(tgUser() && String(s.contact).replace(/telegram\s*:?\s*/i,'').trim() === '@' + tgUser()) ? `<p><b>Contact:</b> ${esc(s.contact)}</p>` : ''}${tgLink('Message me on Telegram', '', TGHI)}</div></div>
  </div></section>
  <footer><div class="in"><span class="sig" role="img" aria-label="Mansa"></span><span class="fl"><a href="#practice">Practice</a><a href="#level">Level test</a><a href="#join">Join class</a><a href="#privacy">Privacy</a><a href="#teacher">Teacher sign-in</a></span><span>© ${new Date().getFullYear()} ${esc(shortName())}</span></div></footer>`;
  drawTry();
  penLine(root.querySelector('.hero h1')); homeMoves(root); shrinkAsk();
  levelLine($('#lad')); wordGame($('#wodq'), w);
  if (!teacher) startPublicReviews();
  drawReviewList(); drawReviewForm();
}
function drawTry(){
  const b = $('#try'); if (!b) return; b.classList.remove('psx');
  if (tryI >= TRY.length) { const r = tryDone.filter(Boolean).length; b.innerHTML = `<p class="hand">${r === 3 ? 'Excellent! 3/3' : `Good work! ${r}/3`}</p><p>Now find out your real level.</p><a class="btn red" href="#level">Check your level</a>`; return; }
  const [q, k, o] = TRY[tryI];
  b.innerHTML = `<p class="q">${esc(q).replace(GAP, '<span class="gapw" id="tg">&nbsp;</span>')}<span class="m" id="tm"></span></p><div class="tro">${o.map(x => `<button type="button">${esc(x)}</button>`).join('')}</div>`;
  b.querySelectorAll('.tro button').forEach(x => x.onclick = () => { const ok = x.textContent === k; tryDone[tryI] = ok; $('#tg').textContent = x.textContent; $('#tm').textContent = ok ? '✓' : '✗ ' + k;
    if (!ok) { x.classList.add('bad'); b.classList.add('psx'); } b.querySelectorAll('.tro button').forEach(y => y.disabled = true); tryI++; setTimeout(drawTry, ok ? 1000 : 2000); });
}

/* ================ JOIN (students) ================ */
/* ================ PRIVACY ================ */
function renderPrivacy(){
  root.innerHTML = `<main class="priv"><h1>Your privacy</h1>
  <p class="lead">What this website saves about you, in simple English. If you are under 18, please read it with a parent.</p>
  <h2>If you only visit</h2>
  <p>You can use the level test and practice without giving your name. Your practice points stay in your own browser.</p>
  <h2>If you join a class</h2>
  <p>The website saves:</p>
  <ul><li>the name you type (a first name or nickname is enough)</li><li>your group and class code</li><li>your answers, writing, game scores, poll answers and reactions</li><li>your marks and your teacher's comments</li><li>your practice points, the words you practised, and when you were last here</li><li>your level test result and the questions you got wrong</li><li>your own code, which opens your work on another phone</li><li>a random ID, so the website knows your device next time</li></ul>
  <p>Answers that are not sent yet also stay on your own device until they arrive.</p>
  <p>It does not ask for your full name, address, phone number or email. Please don't write private things in your answers.</p>
  <h2>If you write a review</h2>
  <p>Everyone who visits the website can see your review and the name you give. You can delete it yourself on the home page, on the same device.</p>
  <h2>If you are a teacher here</h2>
  <p>The website saves your name, your username and everything you make for your class. Google keeps your password in a protected form, and nobody can read it. The owner of this website can delete your profile and your class data. Ask the owner if you want that.</p>
  <h2>Video calls</h2>
  <p>The "Join video call" button opens another website, for example Yandex Telemost. That website has its own privacy rules. This website does not record or save the call.</p>
  <h2>Why it is saved</h2>
  <p>So your teacher can give you exercises, mark your work and help you improve.</p>
  <h2>Who can see it</h2>
  <ul><li>Your teacher can see all of it.</li><li>Some classes here have another teacher. The owner of this website can also open and delete the data of those classes.</li><li>In games, your classmates can see your name, and sometimes your score or team.</li><li>Your teacher may share your progress with you or your parents. Parents can get a private page with a secret link. The teacher can close it at any time.</li><li>Other students can't open your answers or marks.</li></ul>
  <h2>Where it is saved</h2>
  <p>In a Google database (Firebase) in Europe. The website itself is on GitHub. Like most websites, Google and GitHub also receive technical information, such as your IP address. This website has no adverts and no tracking tools.</p>
  <h2>How long it is kept</h2>
  <p>Until your teacher deletes it. If you press "Leave", your old work stays saved until then.</p>
  <h2>See it, correct it or delete it</h2>
  <p>You or your parent can ask your teacher at any time to show you, correct or delete what is saved about you.${privContact()}</p>
  ${tgLink(tid ? 'Message the website owner' : 'Message your teacher', '', "Hello! I have a question about my data on the class website.")}
  <p class="hint">Last updated: 29 December 2026</p></main>`;
}
const privContact = () => tgUser() ? '' : site.contact ? ' Contact: ' + esc(site.contact) : '';
/* Own code: every student gets one. On another phone it opens the same marks, homework and practice. */
const neat = c => c ? c.slice(0, 4) + ' ' + c.slice(4) : '';
async function ownCode(){
  if (!myStudent || teacher) return; const s = myStudent, bk = s.bk || Array.from(crypto.getRandomValues(new Uint8Array(8)), n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
  const d = {uid: mid(), group: s.group, code: s.code, name: s.name};
  try { await db.doc('back/' + bk).set(d); if (!s.bk) { const n = {...s, bk}; await db.doc('students/' + me).set(n); if (myStudent === s) { myStudent = n; const el = $('#own'); if (el) el.outerHTML = ownHTML(); } } } catch(e){ console.warn('own code', e); }
}
const ownHTML = () => `<p class="own" id="own">${myStudent?.bk ? `<button class="ghost sm" id="ownB">${ic('qr-code', 18)} Use another phone</button><span class="hint">Your own code: <b>${neat(myStudent.bk)}</b></span>` : ''}</p>`;
document.addEventListener('click', e => { if (!e.target.closest('#ownB')) return; const c = myStudent.bk, u = `${siteURL()}?code=${c}#join`;
  const d = dialog(`<h2>Your work on another phone</h2><div class="qr">${qrSVG(u)}</div><p class="codebox">${neat(c)}</p><p>Scan this with the other phone, or type the code under Join class. Your marks, homework and practice open there too.</p><p class="hint">Take a photo of this code. Don't show it to other people, because they could open your work.</p><div class="bar mid"><button class="pri" id="ownC">Copy the link</button></div>`, 'inv');
  d.querySelector('#ownC').onclick = () => { d.close(); copyText(u, 'Link copied. Keep it for yourself.'); }; });
let moving = false, joining = false;
function renderJoin(){
  const urlCode = (new URLSearchParams(location.search).get('code') || '').toUpperCase();
  if (myStudent && !moving && (!urlCode || urlCode === myStudent.code)) { location.hash = 'class'; return; }
  root.innerHTML = `<main><form class="panel" id="jf">
    <h1>${myStudent ? 'Move to another class?' : 'Join your class'}</h1>
    ${myStudent ? '<p style="margin:0">You keep your practice. If the new class has the same teacher, you keep your marks too.</p>' : ''}
    <p class="hint" style="margin:0">Type the class code from your teacher. New phone? Type your own code (8 letters and numbers) and your work comes back.</p>
    <div><label for="jn">First name or nickname</label><input id="jn" maxlength="40" autocomplete="given-name" placeholder="e.g. Anna" aria-describedby="jnh"><p class="hint" id="jnh" style="margin:6px 0 0">Please don't use your full name.</p></div>
    <div><label for="jc">Code</label><input id="jc" class="code-in" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" required placeholder="ABCDE"></div>
    <p class="err" id="je" role="alert"></p>
    <button class="red big" type="submit" id="jb">Join</button>
    <p class="hint" style="margin:0">No code yet? ${tgLink('Message the teacher', 'txt', "Hello! I'd like to join your English class.") || 'Ask the teacher'}, or <a href="#level">check your level</a> first.</p>
    <p class="hint" style="margin:0">Your teacher will see your name, answers and marks. <a href="#privacy">What this website saves</a>. If you are under 18, ask a parent before you join.</p>
  </form></main>`;
  if (urlCode && urlCode !== myStudent?.code) { $('#jc').value = urlCode; if (!myStudent && urlCode.length < 8) $('#jn').focus(); }
  let link = null; const isOwn = () => $('#jc').value.replace(/[^a-z0-9]/gi, '').length === 8, nameOff = () => { $('#jn').closest('div').hidden = isOwn() || !!link; $('#jb').textContent = isOwn() ? 'Open my work' : link ? 'Continue' : myStudent ? 'Move' : 'Join'; }; $('#jc').addEventListener('input', nameOff);
  if (myStudent) { $('#jn').value = myStudent.name || ''; $('#jb').textContent = 'Move'; $('#jb').insertAdjacentHTML('afterend', '<button type="button" class="ghost" id="jno">Stay in my class</button>'); $('#jno').onclick = () => { moving = false; if (location.search) history.replaceState(null, '', location.pathname + '#join'); location.hash = 'class'; }; }
  nameOff();
  $('#jf').onsubmit = async e => {
    e.preventDefault();
    const name = $('#jn').value.trim().replace(/\s+/g,' ').slice(0,40), typed = $('#jc').value.replace(/[^a-z0-9]/gi, '').toUpperCase(); let code = typed;
    if (!code) { $('#jc').focus(); return; } if (!name && !isOwn() && !link) { $('#je').textContent = 'Type your first name or nickname.'; $('#jn').focus(); return; }
    $('#jb').disabled = true; $('#je').textContent = ''; joining = true;
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      me = auth.currentUser.uid;
      if (typed.length === 8) {
        const b = await db.doc('back/' + typed).get();
        if (b.exists) { link = {...b.data(), bk: typed}; code = link.code; }
      }
      const c = await db.doc('codes/' + code).get();
      if (link && (!c.exists || (typed.length === 8 && c.data().group !== link.group))) { // their class has a new code
        joining = false; $('#jb').disabled = false; $('#jc').value = ''; nameOff(); $('#jc').focus(); $('#je').textContent = `Hello, ${link.name}! We found your work, but your class has a new code. Ask your teacher for it and type it here.`; return; }
      if (!c.exists) { const e = new Error('bad code'); e.code = 'permission-denied'; throw e; }
      const group = c.data().group, pid = c.data().pid, was = tid, to = c.data().t || '';
      if (link && link.uid === me) link = null;
      if (link && (link.t || '') !== to) link = null; // own work stays with the teacher it belongs to
      const sd = { name: link?.name || name || myStudent?.name || 'Student', code, group, joined: Date.now(), ...(pid ? {pid} : {}), ...(link ? {as: link.uid, bk: link.bk} : myStudent && to === was ? {...(myStudent.as ? {as: myStudent.as} : {}), ...(myStudent.bk ? {bk: myStudent.bk} : {})} : {}) };
      const moved = !!myStudent;
      if (to !== was) { // a class of another teacher: practice comes along, marks stay with the old teacher
        flushSave(); for (let i = 0; i < 20 && anySaving(); i++) await wait(250);
        const old = doc(fs, full('students/' + me)), pr = myAns.pr;
        setTid(to);
        try { await db.doc('students/' + me).set(sd); } catch(e){ setTid(was); throw e; }
        if (moved) { if (pr) try { localStorage.setItem('pr', JSON.stringify(pr)); } catch(e){} deleteDoc(old).catch(() => {}); tasks = new Map(); hwSubs = new Map(); hwGrades = new Map(); myGrade = {tasks:{}}; }
      } else await db.doc('students/' + me).set(sd);
      if (sd.as) { const {as, ...first} = sd; try { await db.doc('students/' + as).set(first); } catch(e){ console.warn('first device', e); } } // the teacher sees one student
      myStudent = sd; moving = joining = false; booted = true;
      if (moved) { live = {}; myGame = null; stuHw = new Map(); stuDrawn = null; }
      startStudent();
      location.hash = 'class';
    } catch(err) {
      joining = false; booted = true; $('#jb').disabled = false; $('#jc').focus();
      $('#je').textContent = err.code === 'permission-denied' ? 'That code is not right. Check it with your teacher.' : 'Could not join: ' + (err.message || err);
    }
  };
}

/* ================ TEACHER LOGIN / CLAIM ================ */
async function renderTeacherLogin(){
  if (teacher) { location.hash = 'today'; return; }
  const u = auth.currentUser;
  const signedGoogle = u && !u.isAnonymous;
  let claimed = teacherUid;
  if (signedGoogle && claimed === undefined) {
    try { const s = await db.doc('settings/teacher').get(); claimed = teacherUid = s.exists ? s.data().uid : null; } catch(e){ claimed = null; }
  }
  root.innerHTML = `<main><div class="panel">
    <h1>Teacher sign-in</h1>
    ${!signedGoogle ? `<form id="tl"><div><label for="tu">Username</label><input id="tu" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></div><div><label for="tp">Password</label><input id="tp" type="password" autocomplete="current-password" required></div><button class="red big" type="submit" id="tb">Sign in</button></form><p class="hint" style="margin:0">Forgot your password? Ask the owner of this website for a new sign-in link.</p><hr><button class="ghost" id="gs">Owner: sign in with Google</button>`
      : u.email?.endsWith(TMAIL) ? `<p>This teacher account is not active. If you are still a teacher here, ask the owner of this website for a new sign-in link.</p><button class="ghost" id="so">Sign out</button>`
      : claimed === null ? `<p>Signed in as <b>${esc(u.email)}</b>. This website has no teacher yet.</p><button class="red" id="claim">Make me the teacher of this website</button>`
      : `<p>Signed in as <b>${esc(u.email)}</b>, but this website belongs to a different teacher account.</p><button class="ghost" id="so">Sign out</button>`}
    <p class="err" id="te" role="alert"></p></div></main>`;
  $('#gs')?.addEventListener('click', async () => {
    try { if (u && u.isAnonymous) { await signOut(auth); } await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch(e){ $('#te').textContent = e.code === 'auth/unauthorized-domain' ? 'This web address is not yet allowed in Firebase (Authentication → Settings → Authorized domains).' : 'Sign-in did not finish: ' + (e.message || e); }
  });
  $('#tl')?.addEventListener('submit', async e => {
    e.preventDefault(); const b = $('#tb'); b.disabled = true; $('#te').textContent = '';
    try { await signInWithEmailAndPassword(auth, tMail($('#tu').value), $('#tp').value); }
    catch(err){ b.disabled = false; $('#te').textContent = tErr(err); }
  });
  $('#so')?.addEventListener('click', () => signOut(auth).then(() => location.reload()));
  $('#claim')?.addEventListener('click', async () => {
    try {
      await db.doc('settings/teacher').set({ uid: u.uid });
      const gid = uid(), code = newCode();
      await db.doc('groups/' + gid).set({ name: 'My class', level: '', code });
      await db.doc('codes/' + code).set({ group: gid });
      teacherUid = u.uid; becomeTeacher(); location.hash = 'settings';
    } catch(e){ $('#te').textContent = 'Could not claim: ' + (e.message || e); }
  });
}

/* ================ OTHER TEACHERS: username and password ================
   Firebase signs people in with an email address, so a username becomes <username>@… (a made-up address; no email is ever sent). */
const TMAIL = '@teachers.oloyemansa.github.io', cleanUser = u => String(u || '').trim().toLowerCase(), tMail = u => cleanUser(u) + TMAIL;
const tErr = e => ({'auth/invalid-credential': 'That username or password is not right.', 'auth/wrong-password': 'That username or password is not right.', 'auth/user-not-found': 'That username or password is not right.', 'auth/invalid-email': 'That username or password is not right.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.', 'auth/network-request-failed': 'No internet. Check your connection and try again.', 'auth/weak-password': 'Choose a longer password.', 'auth/operation-not-allowed': 'Username sign-in is not switched on yet. Tell the owner of this website.'}[e.code] || 'It did not work: ' + (e.message || e));
async function renderInvite(code){
  const bad = m => { root.innerHTML = `<main><div class="panel"><h1>Teacher invitation</h1><p>${m}</p><a class="btn ghost" href="#home">Home page</a></div></main>`; };
  if (teacher) return bad('You are already signed in as a teacher. This link is for the new teacher, so send it to them.');
  root.innerHTML = skel(view());
  let iv = null; try { const x = await db.doc('invites/' + code).get(); iv = x.exists ? x.data() : null; } catch(e){ return bad('The invitation could not open. Check your internet, then open the link again.'); }
  if (view() !== 'invite-' + code) return;
  if (!iv || iv.exp < Date.now()) return bad('This link was already used, or it is too old. Ask for a new one. If you already made your account, <a href="#teacher">sign in here</a>.');
  root.innerHTML = `<main><form class="panel" id="nt"><h1>Welcome, ${esc(iv.name)}</h1>
    <p style="margin:0">Choose a username and a password for your teacher account. You will have your own groups, students and tasks.</p>
    <div><label for="nu">Username</label><input id="nu" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required aria-describedby="nuh"><p class="hint" id="nuh" style="margin:6px 0 0">3 to 20 letters or numbers, no spaces.</p></div>
    <div><label for="np">Password</label><input id="np" type="password" autocomplete="new-password" required aria-describedby="nph"><p class="hint" id="nph" style="margin:6px 0 0">At least 8 characters. Save it somewhere safe.</p></div>
    <label class="chk"><input type="checkbox" id="ns"> Show password</label>
    <p class="err" id="ne" role="alert"></p><button class="red big" type="submit" id="nb">Make my account</button>
    <p class="hint" style="margin:0"><a href="#privacy">What this website saves</a></p></form></main>`;
  $('#ns').onchange = e => { $('#np').type = e.target.checked ? 'text' : 'password'; };
  $('#nt').onsubmit = async e => {
    e.preventDefault(); const un = cleanUser($('#nu').value), pw = $('#np').value, err = m => { joining = false; $('#nb').disabled = false; $('#ne').textContent = m; };
    if (!/^[a-z0-9]{3,20}$/.test(un)) { $('#nu').focus(); return err('Use 3 to 20 letters or numbers for the username, with no spaces.'); }
    if (pw.length < 8) { $('#np').focus(); return err('Use at least 8 characters for the password.'); }
    $('#nb').disabled = true; $('#ne').textContent = ''; joining = true;
    let cred, fresh = true;
    try { cred = await createUserWithEmailAndPassword(auth, tMail(un), pw); }
    catch(x){ if (x.code !== 'auth/email-already-in-use') return err(tErr(x));
      fresh = false; try { cred = await signInWithEmailAndPassword(auth, tMail(un), pw); } catch(y){ return err('That username is taken. Choose another one.'); } }
    try { const b = writeBatch(fs); b.set(doc(fs, 'teachers/' + cred.user.uid), {tid: iv.tid, name: iv.name, username: un, created: Date.now(), inv: code}); b.delete(doc(fs, 'invites/' + code)); await b.commit(); }
    catch(x){ try { if (fresh) await cred.user.delete(); else await signOut(auth); } catch(y){} return err(x.code === 'permission-denied' ? 'This link does not work any more. Ask for a new one.' : tErr(x)); }
    location.hash = 'today'; location.reload();
  };
}
/* the owner's list of teachers, in Settings */
let teachers = new Map(), invites = new Map();
const inviteURL = c => location.origin + location.pathname + '#invite-' + c;
const secret = () => [...crypto.getRandomValues(new Uint8Array(24))].map(n => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');
function teacherRows(){
  const m = new Map(); for (const [id, x] of teachers) m.set(x.tid, {...x, uid: id});
  for (const [c, x] of invites) m.set(x.tid, {...(m.get(x.tid) || {}), ...x, inv: c});
  return [...m.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
const teachersHTML = () => tid ? '' : `<div class="ed" id="tch"><h2 style="font-size:22px">Other teachers</h2>
  <p class="hint" style="margin:0">Each teacher signs in with a username and password. They only see their own groups, students and tasks. They can't see yours or change your home page.</p>
  ${teacherRows().map(x => `<div class="trow" data-t="${esc(x.tid)}"><div class="grow"><b>${esc(x.name)}</b><div class="hint">${x.uid ? `Username: ${esc(x.username)}` : x.del ? 'Not fully deleted yet' : x.exp < Date.now() ? 'The link is too old. Make a new one.' : 'Has not opened the link yet'}</div></div>
    ${x.uid || x.del ? '' : x.exp < Date.now() ? '' : '<button class="ghost sm" data-a="show">Show link</button>'}${x.del ? '' : '<button class="ghost sm" data-a="new">New sign-in link</button>'}<button class="ghost sm" data-a="del">Delete</button></div>`).join('')}
  <form class="bar" id="tAdd"><div class="grow"><label for="tN">Teacher's name</label><input id="tN" maxlength="40" placeholder="e.g. Bisi"></div><button class="pri" type="submit" style="align-self:end">Invite teacher</button></form></div>`;
function inviteTeacherDialog(name, c){
  const u = inviteURL(c), d = dialog(`<h2>Invite ${esc(name)}</h2><p>Send this link only to ${esc(name)}. It works once, for 7 days.</p><p class="lnk">${esc(u)}</p><div class="bar"><button class="pri" id="tiM">Copy invitation</button><button class="ghost" id="tiL">Copy link only</button></div>`);
  d.querySelector('#tiL').onclick = () => { d.close(); copyText(u, 'Link copied.'); };
  d.querySelector('#tiM').onclick = () => { d.close(); copyText(`Hello ${name}! Here is your link to teach on my class website:\n${u}\n\nOpen it and choose a username and password. The link works once, for 7 days.`, 'Invitation copied. Paste it into your chat.'); };
}
async function makeInvite(name, t){ const c = secret(); await db.doc('invites/' + c).set({tid: t, name, exp: Date.now() + 7 * 864e5}); return c; }
function bindTeachers(){
  const f = $('#tAdd'); if (!f) return;
  f.onsubmit = async e => { e.preventDefault(); const n = $('#tN').value.trim().replace(/\s+/g, ' '); if (!n) { $('#tN').focus(); return; }
    try { document.activeElement?.blur(); const c = await makeInvite(n, secret().slice(0, 12)); inviteTeacherDialog(n, c); } catch(x){ say('Could not make the link: ' + x.message); } };
  root.querySelectorAll('.trow [data-a]').forEach(b => b.onclick = async () => {
    const x = teacherRows().find(r => r.tid === b.closest('.trow').dataset.t); if (!x) return;
    if (b.dataset.a === 'show') return inviteTeacherDialog(x.name, x.inv);
    if (b.dataset.a === 'new') {
      if (await ask(`New sign-in link for ${x.name}?`, 'Use this if they forgot their password. The old username and password stop working. They keep their groups, students and tasks.', ['Make new link', 'Cancel']) !== 0) return;
      try { const c = await makeInvite(x.name, x.tid); if (x.uid) await db.doc('teachers/' + x.uid).delete(); for (const [k, v] of [...invites]) if (v.tid === x.tid && k !== c) await db.doc('invites/' + k).delete(); inviteTeacherDialog(x.name, c); } catch(e){ say('Could not make the link: ' + e.message); }
      return;
    }
    if (await ask(`Delete ${x.name}'s profile?`, `This stops their sign-in and deletes their groups, students, tasks, homework and marks. You can't undo it.`, ['Delete everything', 'Keep']) !== 0) return;
    deleteTeacher(x);
  });
}
async function deleteTeacher(x){
  say(`Deleting ${x.name}'s profile…`);
  try {
    const mark = secret(); await db.doc('invites/' + mark).set({tid: x.tid, name: x.name, exp: 0, del: true}); // stays in the list if the internet stops half way
    if (x.uid) await db.doc('teachers/' + x.uid).delete();
    for (const [k, v] of [...invites]) if (v.tid === x.tid && k !== mark) await db.doc('invites/' + k).delete();
    const all = async q => { const r = await getDocs(q); await Promise.all(r.docs.map(d => deleteDoc(d.ref))); };
    await all(query(collection(fs, 'back'), where('t', '==', x.tid))); await all(query(collection(fs, 'share'), where('t', '==', x.tid)));
    await all(query(collection(fs, 'codes'), where('t', '==', x.tid))); // first, so nobody can join or write
    for (const c of ['groups','students','answers','grades','tasks','live','game','gameans','profiles','homework','hwsubs','hwgrades','settings','pics','keys','hwkeys','lessons','lnotes','courses']) await all(collection(fs, `t/${x.tid}/${c}`));
    await db.doc('invites/' + mark).delete();
    say(`${x.name}'s profile was deleted.`, 5000);
  } catch(e){ say('It is not finished: ' + (e.message || e) + '. Press Delete again.'); }
}

/* ================ TEACHER: LIVE ================ */
function boardHTML(t, showKey){
  if (!t) return `<div class="board">${face('hi', 96)}<h2>No task on the board</h2><p class="ins">Choose a task and send it. It opens here and on every student's screen at once.</p></div>`;
  return `<div class="board"><h2>${esc(t.title)}</h2>${t.ins?`<p class="ins">${esc(t.ins)}</p>`:''}${passageHTML(t)}<ol>${(t.qs||[]).map(q => {
    let p = esc(q.p);
    if (GAP.test(q.p)) p = esc(q.p).replace(GAP, '<span class="gap"></span>');
    if (!KINDS[q.t]?.ownPic) p += picHTML(q); let extra = '';
    if (KINDS[q.t]) extra = KINDS[q.t].board(q, showKey);
    if (q.t==='mc') extra = `<div class="opts">${(q.o||[]).map((o,i) => `<span class="${showKey && i===Number(q.k)?'k':''}">${esc(o)}</span>`).join('')}</div>`;
    if (q.t==='order' && !showKey) extra = `<div class="opts">${(tilesHTML(keyText(q)).match(/class="tok">[^<]*/g) || []).map(x => `<span>${x.slice(12)}</span>`).join('')}</div>`;
    if (q.t==='listen') extra = sayBtns(keyText(q));
    if (KEYED.includes(q.t) && showKey) extra += `<span class="key">${esc(keyText(q))}</span>`;
    return `<li>${p}${extra}${showKey && q.t !== 'write' ? '<div class="pc" data-pc hidden></div>' : ''}</li>`;
  }).join('')}</ol></div>`;
}
const mine = t => t.src !== 'lesson' && Date.now() - (t.created || 0) < 7 * 864e5 ? 1 : 0; // the teacher's own new tasks come first
const quickTasks = () => { const lv = groups.get(curGroup)?.level || ''; return [...tasks.values()].filter(t => !lv || !t.level || t.level.includes(lv) || lv.includes(t.level)).sort((a,b) => mine(b) - mine(a) || (b.lesson ?? -1) - (a.lesson ?? -1) || (b.created||0) - (a.created||0)).slice(0, 6); };
function classResults(t){
  const li = root.querySelectorAll('.board > ol > li'), subs = studentsFor(t).filter(s => s.st === 'submitted');
  (t.qs || []).forEach((q, i) => { const el = li[i]?.querySelector('[data-pc]'); if (!el) return; el.hidden = !subs.length; if (!subs.length) return;
    const r = subs.filter(s => autoMark(q, s.a[i])).length; el.className = 'pc' + (r / subs.length < .5 ? ' low' : ''); el.innerHTML = `<i style="width:${r / subs.length * 100}%"></i><span>${r} of ${subs.length} right</span>`; });
}
const nextUp = () => { const c = courseFor(curGroup), e = c ? entries(c) : []; let k = -1; e.forEach((x, i) => { if (entryDone(x, curGroup)) k = i; }); const l = e.slice(k + 1).flatMap(x => x.lessons)[0]; return l && !lesOn(live.les) ? `<h2 class="h3">Next lesson</h2><div class="quick"><button class="qk nxq" data-start="${esc(l.id)}"><b>${esc(l.title)}</b><span class="hint">Start the slides</span></button></div>` : ''; };
function renderLive(){
  if (view() !== 'live') return;
  const t = curTask(), old = !!markTask && !!t, open = games.get(curGroup), gameOpen = open && open.state && open.state !== 'off';
  const list = studentsFor(t);
  const done = list.filter(s => s.st === 'submitted').length;
  root.innerHTML = `<main>
  <div class="bar t"><div class="grow"><h1>${old ? 'Marking' : 'Live class'}</h1>
    <div class="bar" style="margin:6px 0 0">${groupSelect()}<details class="menu"><summary class="btn line sm">${ic('wrench', 18)} Class tools</summary><div><button id="bInv">Invite students (${esc(gcode() || '…')})</button><button id="bTools">Timer and random student</button><button id="bPoll">Quick poll</button><button id="bCloud">Word cloud</button><button id="bBingo">Bingo</button><button id="bCall">${callURL(live) ? 'Change the video call link' : 'Add a video call link'}</button>${t && !old ? `<button id="bLock">${live.locked?'Unlock answers':'Lock answers'}</button>` : ''}</div></details>${callURL(live) ? callBtn(callURL(live), 'Video call', 'line sm') : ''}${shareBtn()}</div></div>
    ${t ? `<button id="bKey" class="ghost">${showKeyOn?'Hide answers':'Show answers'}</button>
    ${old ? '<button id="bBack" class="ghost">Back to live class</button>' : ''}
    <button id="bPres" class="${old ? 'ghost' : 'pri'}">Present</button>
    ${!old && quizQs(t).length ? `<details class="menu"><summary class="btn line">${ic('gamepad-2', 18)} Game</summary><div><button id="bQuiz">Quiz race</button><button id="bTeam">Team battle</button></div></details>` : ''}
    ${old ? '' : '<button id="bClose" class="ghost">End task</button>'}` : ''}
  </div>
  ${lesOn(live.les) ? `<div class="gopen"><span class="grow"><b>Lesson open:</b> ${esc(live.les.title)}, slide ${live.les.i + 1} of ${live.les.n}</span><a class="btn red sm" href="#lesson">Back to the lesson</a></div>` : ''}<div id="gopen">${gameOpenHTML()}</div>
  <div class="live ${t ? 'has' : ''} ${old ? 'marking' : ''}">
    <section>${old ? `<details class="allm" ${showKeyOn ? 'open' : ''}><summary>Show the task</summary>${boardHTML(t, showKeyOn)}</details>` : boardHTML(t, showKeyOn)}</section>
    <aside class="side">
      ${t ? `<div class="bar"><div class="grow"><div class="stat" id="cnt">${done} / ${list.length}</div><div class="hint">handed in${live.locked && !old?' · answers locked':''}</div>
      <div class="prog"><b id="pb" style="width:${list.length?done/list.length*100:0}%"></b></div></div>
      <button id="bAuto" class="red">Return all marks</button></div>
      ${peekBtn('Show marking')}<div class="cards" id="cards"></div>` : `${unmarkedHTML(curGroup)}${nextUp()}<h2 class="h3">Send a task</h2><div class="quick">${quickTasks().map(x => `<button class="qk" data-push="${esc(x.id)}"><b>${esc(x.title)}</b><span class="hint">${(x.qs||[]).length} questions</span></button>`).join('') || '<p class="hint">No tasks yet.</p>'}</div><a class="btn line" href="#tasks">Open the course</a>`}
    </aside>
  </div><button class="xb exitp" id="exP" aria-label="Stop presenting">${ic('x')}</button></main>`;
  bindGroupSelect(); $('#exP').onclick = togglePresent;
  $('#bInv').onclick = () => inviteDialog(curGroup); $('#bTools').onclick = toolsDialog; $('#bCall').onclick = () => curGroup && callDialog(curGroup); $('#bPoll').onclick = () => quickDialog('poll'); $('#bCloud').onclick = () => quickDialog('cloud'); $('#bBingo').onclick = () => quickDialog('bingo');
  root.querySelectorAll('[data-start]').forEach(b => b.onclick = () => startLesson(b.dataset.start));
  root.querySelectorAll('[data-push]').forEach(b => b.onclick = () => sendTask(b.dataset.push));
  bindUnmarked(); bindGameOpen();
  $('#bBack')?.addEventListener('click', () => { markTask = null; renderLive(); });
  if (!t) return;
  $('#bKey').onclick = () => { showKeyOn = !showKeyOn; renderLive(); };
  if (!old) $('#bLock').onclick = () => patch(liveDoc(), {locked: !live.locked});
  if (!old) $('#bClose').onclick = async () => {
    const n = studentsFor(t).filter(s => s.st === 'submitted' && !(grades.get(s.id)?.tasks || {})[t.id]).length;
    if (n) { const r = await ask('End this task?', `${n} student${n === 1 ? ' has' : 's have'} handed in and ${n === 1 ? "doesn't" : "don't"} have a mark yet.`, ['Mark first', 'End, mark later']); if (r !== 1) return; say('You can mark it later. It is under "Not marked yet" here and on Today.', 6000); }
    patch(liveDoc(), {taskId: null, at: Date.now()}); };
  $('#bPres').onclick = togglePresent;
  $('#bQuiz')?.addEventListener('click', () => startQuiz(t.id));
  $('#bTeam')?.addEventListener('click', () => startQuiz(t.id, 20, 'teams'));
  const ba = $('#bAuto'); if (ba) ba.onclick = returnAll;
  const ck = cardKey(t); if (cardTask !== ck) { cardEls = new Map(); cardTask = ck; } // same task: keep the cards, with anything half typed
  updateCards();
}
const cardKey = t => curGroup + ':' + t.id + ':' + (t.updated || 0);
function gameOpenHTML(){ const g = games.get(curGroup); return g && g.state && g.state !== 'off' ? `<div class="gopen"><span class="grow"><b>A game is open:</b> ${esc(g.title)}</span><a class="btn line sm" href="#quiz">Go to the game</a><button class="ghost sm" id="goX">Close it</button></div>` : ''; }
function bindGameOpen(){ const b = $('#goX'); if (b) b.onclick = () => closeGame(); }
function closeGame(){ const g = games.get(curGroup); if (g && g.state && g.state !== 'off') { const n = {...g, state: 'off'}; games.set(curGroup, n); write('game/' + curGroup, n); } const el = $('#gopen'); if (el) el.innerHTML = ''; }
function unmarked(group){
  const n = new Map();
  for (const [id, d] of answers) { if (students.get(id)?.group !== group) continue; for (const [tid, e] of Object.entries(d.tasks || {})) if (e.status === 'submitted' && tasks.has(tid) && !(grades.get(id)?.tasks || {})[tid]) n.set(tid, (n.get(tid) || 0) + 1); }
  return [...n].map(([tid, c]) => ({tid, c, group, t: tasks.get(tid)}));
}
let lastUn = '';
const unmarkedHTML = group => { const l = unmarked(group); return l.length ? `<h2 class="h3">Not marked yet</h2><div class="quick">${l.map(x => `<button class="qk" data-mk="${esc(x.tid)}"><b>${esc(x.t.title)}</b><span class="hint">${x.c} to mark</span></button>`).join('')}</div>` : ''; };
const bindUnmarked = () => root.querySelectorAll('[data-mk]').forEach(b => b.onclick = () => { if (b.dataset.g && b.dataset.g !== curGroup) setGroup(b.dataset.g); markTask = b.dataset.mk; showKeyOn = false; if (view() === 'live') renderLive(); else { const m = markTask; location.hash = 'live'; markTask = m; } });
/* the one way to send a task: closes a game that is still open, and offers a fresh copy if it was already marked */
async function sendTask(id){
  if (!curGroup) { say('Make a group in Settings first.', 4000); return false; }
  const t = tasks.get(id); let use = id;
  if (t && live.taskId !== id && [...grades].some(([u, g]) => students.get(u)?.group === curGroup && g.tasks?.[id])) {
    const r = await ask('This group already has marks for it', 'A fresh copy lets them do it again. The old marks stay.', ['Send a fresh copy', 'Show their marked answers']);
    if (r === null) return false;
    if (r === 0) { use = uid(); const c = {...structuredClone(t), id: use, title: t.title.replace(/ \(again\)$/, '') + ' (again)', created: Date.now(), updated: Date.now()}; delete c.lesson; tasks.set(use, c); write('tasks/' + use, c); }
  }
  closeGame(); markTask = null; showKeyOn = false;
  { const go = {taskId: use, at: Date.now(), locked: false}; live = {...live, ...go}; lives.set(curGroup, live); patch(liveDoc(), go); }
  if (view() === 'live') renderLive(); else location.hash = 'live';
  return true;
}
/* a small question with buttons; gives the button's number, or null if closed */
function ask(title, text, btns){ return new Promise(res => { let v = null; const d = dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="bar askb">${btns.map((b, i) => `<button class="${i ? 'ghost' : 'pri'}" data-i="${i}">${esc(b)}</button>`).join('')}</div>`, 'ask'); d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { v = Number(b.dataset.i); d.close(); }); d.addEventListener('close', () => res(v)); }); }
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
    else if (!markTask && (d.seen || 0) > since) { out.push({id, st: 'joined', a: [], updated: d.seen}); seenIds.add(id); }
  }
  if (!markTask) for (const [id, s] of students) if (s.group === curGroup && !seenIds.has(id) && (s.joined || 0) > since) out.push({id, st: 'joined', a: []});
  out.sort((x,y) => nameOf(x.id).localeCompare(nameOf(y.id)));
  return out;
}
/* Marking: names across the top, one student's work below, and the next student after each mark.
   items: [{sid, name, st: 'sub' | 'done' | 'work' | 'none', txt}] ; key remembers who was open */
const deckSel = {};
let deckBusy = false; // "Return all" marks many at once and must not jump around
function deck(box, key, items, pick){
  if (!items.length) { box.parentElement.querySelector('.who')?.remove(); return; }
  let who = box.parentElement.querySelector('.who');
  if (!who) { who = document.createElement('div'); who.className = 'who'; who.setAttribute('role', 'group'); who.setAttribute('aria-label', 'Students'); box.before(who); }
  const el = sid => [...box.children].find(x => x.dataset.sid === sid), sel = deckSel[key];
  if (pick) deckSel[key] = {sid: pick, mine: true};
  else if (!sel || !items.some(x => x.sid === sel.sid) || (!sel.mine && items.find(x => x.sid === sel.sid).st !== 'sub')) deckSel[key] = {sid: (items.find(x => x.st === 'sub') || items.find(x => x.st === 'done') || items.find(x => x.st === 'work') || items[0]).sid};
  const cur = deckSel[key].sid, i = items.findIndex(x => x.sid === cur), left = items.filter(x => x.st === 'sub');
  const html = `<button class="xb" data-step="-1" aria-label="Previous student" ${items.length < 2 ? 'disabled' : ''}>${ic('chevron-down')}</button><div class="whol">${items.map(x => `<button class="wc ${x.st}" data-s="${esc(x.sid)}" aria-pressed="${x.sid === cur}"><b>${esc(x.name)}</b><span>${esc(x.txt)}</span></button>`).join('')}</div><button class="xb" data-step="1" aria-label="Next student" ${items.length < 2 ? 'disabled' : ''}>${ic('chevron-down')}</button>`;
  if (who._h !== html) { const l = who.querySelector('.whol'), x = l ? l.scrollLeft : 0, was = who._c; who._h = html; who._c = cur; who.innerHTML = html; const n = who.querySelector('.whol'); n.scrollLeft = x;
    if (was !== cur) { const c = n.querySelector('[aria-pressed=true]'); if (c) n.scrollLeft = c.offsetLeft - n.offsetLeft - (n.clientWidth - c.clientWidth) / 2; } }
  for (const c of box.children) { const on = c.dataset.sid === cur; c.classList.toggle('cur', on); }
  const r = el(cur)?.querySelector('.ret'), done = items[i]?.st === 'done', more = left.some(x => x.sid !== cur);
  if (r) r.textContent = done ? 'Update mark' : more ? 'Return and next' : 'Return mark';
  const go = sid => { deck(box, key, items, sid); const top = who.getBoundingClientRect().top; if (innerWidth <= 1080 || top < 0 || el(sid)?.getBoundingClientRect().top < 0) who.scrollIntoView({block: 'start'}); };
  who.querySelectorAll('[data-s]').forEach(b => b.onclick = () => go(b.dataset.s));
  who.querySelectorAll('[data-step]').forEach(b => b.onclick = () => go(items[(i + Number(b.dataset.step) + items.length) % items.length].sid));
}
/* after a mark: open the next student who is waiting */
function deckNext(box, key, items, from){
  if (deckBusy) return;
  const i = items.findIndex(x => x.sid === from), nx = [...items.slice(i + 1), ...items.slice(0, i)].find(x => x.st === 'sub');
  deck(box, key, items, nx ? nx.sid : from);
  if (nx) { const w = box.parentElement.querySelector('.who'); if (innerWidth <= 1080 || box.getBoundingClientRect().top < 60) w.scrollIntoView({block: 'start'}); say(`Mark returned. Next: ${nx.name}.`, 2500); }
  else say(items.some(x => x.st === 'work' || x.st === 'none') ? 'Everyone who handed in is marked.' : 'Everyone is marked.', 3500);
}
/* one row of a card: right answers fold away, writing gets big point buttons */
const qaRow = (q, i) => `<div class="qa ${q.t === 'write' ? 'wr' : ''}"><span class="hint">${i+1}.</span><span><small class="qx">${esc(['order','listen'].includes(q.t) || KINDS[q.t] ? TYPES[q.t] + (q.s ? ': ' + q.s : '') : q.p)}</small>${q.t === 'write' ? picHTML(q, 'sm') : ''}<span class="ans"></span></span><input type="number" inputmode="decimal" min="0" max="${pts(q)}" step="0.5" aria-label="Points for question ${i+1} (out of ${pts(q)})">${q.t === 'write' && pts(q) <= 10 ? `<div class="ptb" role="group" aria-label="Points for question ${i+1}">${Array.from({length: Math.floor(pts(q)) + 1}, (_, n) => `<button type="button" data-p="${n}">${n}</button>`).join('')}</div>` : ''}</div>`;
const cardFoot = `<button type="button" class="ghost sm fold"></button><div class="foot"><div class="tot"><span class="stamp"></span><span class="hint sum"></span></div>
  <div class="tot"><input class="cm" placeholder="Comment for the student (optional)" aria-label="Comment"><button class="red ret">Return mark</button></div></div>`;
function bindCard(el){
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const i = b.closest('.qa').querySelector('input'); i.value = b.dataset.p; i.dispatchEvent(new Event('input', {bubbles: true})); });
  el.querySelector('.fold').onclick = () => { el.classList.toggle('all'); foldCard(el); };
  el.querySelectorAll('.qa input').forEach((i, n, all) => i.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const nx = [...all].slice(n + 1).find(x => x.offsetParent && x.value === ''); (nx || el.querySelector('.ret')).focus(); }));
}
function foldCard(el){
  const n = el.querySelectorAll('.qa.right').length, b = el.querySelector('.fold'); if (!b) return;
  b.hidden = !n; b.textContent = el.classList.contains('all') ? 'Hide right answers' : `Show ${n} right answer${n === 1 ? '' : 's'}`;
  el.querySelectorAll('.ptb').forEach(p => { const v = p.parentElement.querySelector('input').value; p.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', v !== '' && Number(v) === Number(x.dataset.p))); });
}
const liveItems = t => studentsFor(t).map(s => { const g = (grades.get(s.id)?.tasks || {})[t.id], n = (s.a || []).filter(x => x !== null && x !== undefined && String(x).trim() !== '').length;
  return {sid: s.id, name: nameOf(s.id), st: g ? 'done' : s.st === 'submitted' ? 'sub' : s.st === 'working' ? 'work' : 'none', txt: g ? `${g.score}/${g.max}` : s.st === 'submitted' ? 'To mark' : s.st === 'working' ? `${n} of ${(t.qs||[]).length}` : 'Not started'}; });
let cardEls = new Map(), cardTask = null;
function updateCards(){
  const t = curTask(), box = $('#cards');
  if (!t || !box || cardTask !== cardKey(t)) return;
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
  deck(box, 'live:' + cardKey(t), liveItems(t));
  if (showKeyOn) classResults(t);
}
/* half-typed marks and comments, by task and student */
const mkAll = () => held('marks') || {}, mkSave = (k, el) => { const a = mkAll(); if (el) a[k] = [...el.querySelectorAll('input')].map(i => i.dataset.dirty ? i.value : null); else delete a[k]; hold('marks', a); };
function makeCard(t, sid){
  const el = document.createElement('div');
  el.className = 'sc'; el.dataset.sid = sid;
  el.innerHTML = `<header><b class="nm"></b><span class="pill st"></span></header>
  <div class="rows">${(t.qs||[]).map(qaRow).join('')}</div>${cardFoot}`;
  bindCard(el);
  for (const inp of el.querySelectorAll('input')) inp.addEventListener('input', () => { inp.dataset.dirty = '1'; sumCard(el, t); mkSave(t.id + '|' + sid, el); });
  { const d = mkAll()[t.id + '|' + sid], ins = el.querySelectorAll('input'); if (d?.length === ins.length) ins.forEach((i, j) => { if (d[j] !== null) { i.value = d[j]; i.dataset.dirty = '1'; } }); }
  el.querySelector('.ret').onclick = () => { if (returnMark(t, sid, el)) { updateCards(); deckNext($('#cards'), 'live:' + cardKey(t), liveItems(t), sid); } };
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
      if (!m && keyText(q)) { const kk = document.createElement('span'); kk.className = 'hint'; kk.textContent = ' (' + showAns(q) + ')'; span.append(kk); }
    }
    const inp = row.querySelector('input');
    if (document.activeElement !== inp && !inp.dataset.dirty) inp.value = g && g.m ? (g.m[i] ?? '') : (m === null ? (at || s.st !== 'submitted' ? '' : 0) : autoPts(q, s.a[i]));
    row.classList.toggle('right', m === true && Number(inp.value) === pts(q));
  });
  const cm = el.querySelector('.cm');
  if (document.activeElement !== cm && !cm.dataset.dirty) cm.value = g?.c || '';
  el.querySelector('.stamp').textContent = g ? `${g.score}/${g.max}` : '';
  sumCard(el, t);
}
function sumCard(el, t){
  let s = 0, blank = 0;
  el.querySelectorAll('.qa input').forEach(i => { if (i.value === '') blank++; else s += Number(i.value) || 0; });
  el.querySelector('.sum').textContent = `Total ${s} / ${maxOf(t)}` + (blank ? ` · ${blank} to mark` : '');
  foldCard(el);
}
function gradeDoc(sid, tid, g){
  const cur = grades.get(sid) || {tasks:{}};
  const next = {...cur, tasks: {...(cur.tasks || {}), [tid]: g}};
  grades.set(sid, next);
  patch('grades/' + sid, {uid: sid, tasks: {[tid]: g}});
}
const blankMark = el => [...el.querySelectorAll('.qa input')].find(i => i.value.trim() === '');
function returnMark(t, sid, el){
  const b = blankMark(el); if (b) { b.focus(); el.querySelector('.sum').textContent = 'Give points for the writing first (0 is fine).'; return false; }
  const m = [...el.querySelectorAll('.qa input')].map((i, ix) => Math.max(0, Math.min(pts(t.qs[ix]), Number(i.value) || 0)));
  const score = m.reduce((a,b) => a + b, 0);
  gradeDoc(sid, t.id, {m, score, max: maxOf(t), c: el.querySelector('.cm').value.trim(), at: Date.now()});
  el.querySelectorAll('input').forEach(i => delete i.dataset.dirty); mkSave(t.id + '|' + sid);
  const s = studentsFor(t).find(x => x.id === sid); if (s) fillCard(el, t, s);
  return true;
}
function returnAll(){
  const t = curTask(); if (!t) return;
  let n = 0, wait = 0;
  for (const s of studentsFor(t)) {
    if (s.st !== 'submitted' || (grades.get(s.id)?.tasks || {})[t.id]) continue;
    const el = cardEls.get(s.id); if (!el) continue;
    if (blankMark(el)) { wait++; continue; }
    returnMark(t, s.id, el); n++;
  }
  say((n ? `Returned marks to ${n} student${n > 1 ? 's' : ''}.` : wait ? '' : 'No new hand-ins to mark yet.') + (wait ? ` ${wait} student${wait === 1 ? '' : 's'} still need${wait === 1 ? 's' : ''} points for the writing.` : ''), 5000);
  updateCards();
}

/* ================ BACKUP ================
   One JSON file with everything of this teacher. Putting back only adds what is missing; it never changes what is there.
*/
const BK = ['groups','students','answers','grades','tasks','keys','live','profiles','homework','hwkeys','hwsubs','hwgrades','pics','lessons','lnotes','courses'], BKBACK = BK;
const bkKey = () => 'backup:' + me, bkLast = () => { try { return Number(localStorage.getItem(bkKey())) || 0; } catch(e){ return 0; } };
const bkText = () => { const t = bkLast(); return t ? `Last backup on this device: ${new Date(t).toLocaleDateString(undefined, {day: 'numeric', month: 'long'})}` : 'No backup from this device yet'; };
const readAll = async c => Object.fromEntries((await getDocs(collection(fs, full(c)))).docs.map(d => [d.id, d.data()]));
async function saveBackup(){
  const b = $('#bkS'), m = $('#bkM'); if (b) b.disabled = true; if (m) m.textContent = 'Making the file…';
  try {
    const out = {what: 'class-backup', v: 1, at: Date.now(), tid, data: {}};
    for (const c of BK) out.data[c] = await readAll(c);
    if (!tid) out.site = site;
    const d = new Date(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], {type: 'application/json'}));
    a.download = `class-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    try { localStorage.setItem(bkKey(), Date.now()); } catch(e){}
    say(`Backup saved: ${Object.keys(out.data.students).length} students, ${Object.keys(out.data.tasks).length} tasks. Look in your Downloads.`, 6000);
  } catch(e){ say('The backup was not made. Check your internet and try again.', 6000); }
  if ($('#bkS')) { $('#bkS').disabled = false; $('#bkM').textContent = bkText(); }
}
function pickBackup(){
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => {
    let b; try { b = JSON.parse(await f.files[0].text()); } catch(e){}
    if (b?.what !== 'class-backup' || !b.data) return say('This is not a backup file from this website.', 5000);
    if ((b.tid || '') !== tid) return say("This backup belongs to another teacher's classes.", 5000);
    try {
      say('Checking the file…'); const miss = [], n = {};
      for (const c of BKBACK) { const now = await readAll(c); for (const [id, d] of Object.entries(b.data[c] || {})) if (!now[id]) { miss.push([c + '/' + id, d]); n[c] = (n[c] || 0) + 1; } }
      const show = {students: 'students', answers: "students' answers", hwsubs: 'handed-in homework', lessons: 'lessons', courses: 'courses', groups: 'groups', tasks: 'tasks', homework: 'homework', grades: "students' class marks", hwgrades: 'homework marks', profiles: 'personal codes'};
      if (!miss.length) return say('Nothing is missing. Everything in this file is already here.', 5000);
      const list = Object.entries(show).filter(([c]) => n[c]).map(([c, l]) => `${n[c]} ${l}`).join(', ') || `${miss.length} pictures`;
      if (await ask('Put back missing things?', `Missing here, but in the file: ${list}. This also brings back things you deleted on purpose after the backup. Nothing that is here now will change.`, ['Put back', 'Cancel']) !== 0) return;
      const code = async (c, d) => { if (c && !(await db.doc('codes/' + c).get()).exists) await db.doc('codes/' + c).set(d); };
      for (const [p, d] of miss) { await db.doc(p).set(d); if (p.startsWith('students/') && d.bk && !d.as) await db.doc('back/' + d.bk).set({uid: p.slice(9), group: d.group, code: d.code, name: d.name}); if (p.startsWith('groups/')) await code(d.code, {group: p.slice(7)}); if (p.startsWith('profiles/')) await code(d.code, {group: d.group, pid: p.slice(9)}); }
      say(`Put back: ${list}.`, 6000);
    } catch(e){ say('It did not finish. Check your internet and choose the file again.', 6000); }
  };
  f.click();
}

/* ================ VIDEO CALL LINK ================
   One link for each group (Telemost, or any other call website), kept in live/<group>.call so students can read it. */
const callURL = l => /^https:\/\/\S+$/.test(l?.call || '') ? l.call : '';
function cleanCall(v){ v = String(v || '').trim(); if (!v) return ''; const m = v.match(/https?:\/\/\S+/); v = m ? m[0].replace(/^http:/, 'https:') : 'https://' + v; try { const u = new URL(v); return /\./.test(u.hostname) && !/\s/.test(v) ? u.href : null; } catch(e){ return null; } }
const callBtn = (u, label, cls) => `<a class="btn ${cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ic('video', 18)} ${label}</a>`;
const drawCall = () => { const b = $('#vc'); if (!b) return; const u = callURL(live), h = u ? callBtn(u, 'Join video call', 'line') : ''; if (b._h !== h) { b._h = h; b.innerHTML = h; } };
function callDialog(id){
  const d = dialog(`<h2>Video call for ${esc(gName(id))}</h2><ol class="stl"><li>Open Telemost and start a new video meeting.</li><li>Copy its link.</li><li>Paste it here.</li></ol>
    <form class="set" id="vcF"><div><label for="vcI">Meeting link</label><input id="vcI" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(callURL(lives.get(id)))}" placeholder="https://telemost.yandex.ru/j/…"></div><p class="err" id="vcE" role="alert"></p><button class="pri" type="submit">Save link</button></form>
    <p class="hint">Students in this group see a "Join video call" button. You can use the same link for every lesson.</p>`);
  d.querySelector('#vcF').onsubmit = e => { e.preventDefault(); const u = cleanCall($('#vcI').value); if (u === null) { $('#vcE').textContent = 'This is not a link. Copy the whole link from Telemost.'; return; } d.close(); saveCall(id, u); };
}
function saveCall(id, u){ lives.set(id, {...(lives.get(id) || {}), call: u}); patch('live/' + id, {call: u}); pickLive(); say(u ? 'Video call link saved.' : 'Video call link removed.', 3000); if (view() === 'live') renderLive(); }

/* ================ PICTURES IN QUESTIONS ================
   A question holds img: {id, w, h}; the picture itself is in pics/<id> and is loaded only when it is shown. */
const picHTML = (q, cls) => q?.img?.id ? `<img class="qimg ${cls || ''}" data-pic="${esc(q.img.id)}" width="${Number(q.img.w) || 4}" height="${Number(q.img.h) || 3}" alt="Picture for this question">` : '';
const picCache = new Map(), OKPIC = /^data:image\/(webp|jpeg|png);base64,/;
function loadPic(img){
  const id = img.dataset.pic, c = picCache.get(id); if (typeof c === 'string') { img.src = c; return; }
  const p = c || db.doc('pics/' + id).get().then(x => { const d = x.exists ? x.data().d : ''; if (!OKPIC.test(d)) throw new Error('no picture'); picCache.set(id, d); return d; });
  if (!c) { picCache.set(id, p); p.catch(e => { picCache.delete(id); if (!/no picture|denied/.test(e.message)) setTimeout(() => document.querySelectorAll(`img[data-pic="${id}"]:not([src])`).forEach(loadPic), 5000); }); }
  p.then(d => { img.src = d; }, () => {});
}
new MutationObserver(l => { if (l.some(m => m.addedNodes.length)) document.querySelectorAll('img[data-pic]:not([src])').forEach(loadPic); }).observe(document.body, {childList: true, subtree: true});
async function shrinkPic(file){
  const url = URL.createObjectURL(file), im = new Image();
  try { im.src = url; await im.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  for (let side = 1000, q = .82; ; ) {
    const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    let d = c.toDataURL('image/webp', q); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', q);
    if (d.length < 180000 || side < 400) return {d, w: c.width, h: c.height};
    if (q > .6) q -= .12; else side *= .8;
  }
}
const picBox = q => `<div class="qpic">${picHTML(q, 'sm')}<button type="button" class="ghost sm" data-pa>${ic('image', 18)} ${q.img ? 'Change picture' : 'Add picture'}</button>${q.img ? '<button type="button" class="ghost sm" data-pr>Remove picture</button>' : ''}</div>`;
function setPic(qe, img){ if (img) qe.dataset.img = JSON.stringify(img); else delete qe.dataset.img; qe.querySelector('.qpic').outerHTML = picBox({img}); KINDS.label.pic(qe); qe.dispatchEvent(new Event('input', {bubbles: true})); }
document.addEventListener('click', e => {
  const qe = e.target.closest('.qe'), a = e.target.closest('[data-pa]');
  if (e.target.closest('[data-pr]')) return setPic(qe, null);
  if (!a) { const im = e.target.closest('img.qimg[src]'); if (im && !im.closest('.qz-wrap,.pinned')) dialog(`<img class="full" src="${esc(im.src)}" alt="Picture for this question">`, 'picd'); return; }
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
  f.onchange = async () => {
    const file = f.files[0], box = qe.querySelector('.qpic'); if (!file) return;
    box.classList.add('busy'); a.disabled = true; a.textContent = 'Adding picture…';
    const fail = m => { box.classList.remove('busy'); if (qe.isConnected) { a.disabled = false; a.innerHTML = `${ic('image', 18)} Add picture`; } say(m, 5000); };
    let p; try { p = await shrinkPic(file); } catch(x){ return fail('This picture did not open. Try a JPG or PNG picture.'); }
    const id = secret().slice(0, 16);
    try { await Promise.race([db.doc('pics/' + id).set({d: p.d, at: Date.now()}), wait(25000).then(() => { throw new Error('slow'); })]); } catch(x){ return fail('The picture was not saved. Check your internet and try again.'); }
    picCache.set(id, p.d); if (!qe.isConnected) return say('The question changed while the picture was loading. Add the picture again.', 5000);
    setPic(qe, {id, w: p.w, h: p.h});
  };
  f.click();
});
/* delete pictures that no task or homework uses any more */
function gcPics(qs){ for (const q of qs || []) { const id = q.img?.id; if (id && ![...tasks.values(), ...homework.values(), ...[...lessons.values(), lesEd].map(l => l && {qs: l.slides}), editing, hwEditing].some(t => t?.qs?.some(x => x.img?.id === id))) db.doc('pics/' + id).delete().catch(() => {}); } }

/* ================ COURSES: tasks and slide lessons in order ================
   A course is made from the tasks and lessons that belong to it (course, lesson number, unit). groups/<id>.course says which course a group follows;
   .done and .pos remember finished lessons and where a lesson stopped. */
let lessons = new Map();
const CNAMES = {beginner: 'Beginner course', think1: 'Think 1', think2: 'Think 2', think3: 'Think 3', think4: 'Think 4', think5: 'Think 5'};
const courseOpts = c => `<option value="">No course</option>${[...new Set([...Object.keys(CNAMES), ...courseIds()])].map(x => `<option value="${esc(x)}" ${x === c ? 'selected' : ''}>${esc(cName(x))}</option>`).join('')}`;
const cName = c => CNAMES[c] || c;
const courseOf = x => x.course || (/^A1/.test(x.level || '') && x.lesson != null ? 'beginner' : (/think(\d)/.exec(x.id || '') || [''])[0]);
const cleanUnit = u => { u = String(u ?? '').trim(); return /^[\d–-]+$/.test(u) ? 'Unit ' + u : u; };
const unitOf = (x, c) => cleanUnit(x.unit) || (c === 'beginner' ? (k => `Lessons ${k * 12 + 1} to ${k * 12 + 12}`)(Math.floor(((x.lesson || 1) - 1) / 12)) : (/Units? [\d–-]+(?: and \d+)?/.exec(x.title || '') || [''])[0]);
const cutTitle = t => String(t || '').replace(/^(Lessons? [\d–-]+|Think \d|Units? [\d–-]+(?: and \d+)?)( · |: )/, '').replace(/^Units? [\d–-]+(?: and \d+)? · /, '');
const courseIds = () => [...new Set([...tasks.values(), ...lessons.values()].map(courseOf).filter(Boolean))].sort((a, b) => cName(a).localeCompare(cName(b)));
const courseFor = gid => { const g = groups.get(gid); return g ? g.course ?? (/^A1/.test(g.level || '') ? 'beginner' : '') : ''; };
function entries(c){
  const m = new Map(); const add = (x, k) => { const n = x.lesson ?? null, u = unitOf(x, c), key = c === 'beginner' && n != null ? 'n' + n : (u ? 'u' + u : 'u') + (n != null ? '|' + n : ''); const e = m.get(key) || {key, n, unit: u, lessons: [], tasks: []}; e[k].push(x); m.set(key, e); };
  for (const x of lessons.values()) if (courseOf(x) === c) add(x, 'lessons'); for (const x of tasks.values()) if (courseOf(x) === c) add(x, 'tasks');
  const out = [...m.values()].sort((a, b) => c === 'beginner' ? (a.n ?? 999) - (b.n ?? 999) || a.unit.localeCompare(b.unit, undefined, {numeric: true}) : !a.unit - !b.unit || a.unit.localeCompare(b.unit, undefined, {numeric: true}) || (a.n ?? 999) - (b.n ?? 999));
  for (const e of out) { e.tasks.sort((a, b) => /homework/i.test(a.title) - /homework/i.test(b.title) || (a.created || 0) - (b.created || 0)); const x = e.lessons[0] || e.tasks.find(t => !/homework|more practice|again\)/i.test(t.title)) || e.tasks[0]; e.title = cutTitle(x.title) || x.title; }
  return out;
}
const worked = (gid, id) => [...students].some(([u, x]) => x.group === gid && ((grades.get(u)?.tasks || {})[id] || answers.get(u)?.tasks?.[id]?.status === 'submitted'));
const dkey = e => 'e_' + e.key.replace(/[^\wа-яё|]+/gi, '_'); // the teacher's own "done" for a unit or lesson: a date, or 0 for "not done"
const entryDone = (e, gid) => { const d = groups.get(gid)?.done || {}, own = d[dkey(e)]; if (own !== undefined) return !!own; if (e.lessons.some(l => d[l.id])) return true;
  const w = e.tasks.filter(t => !/homework/i.test(t.title)); return e.n != null ? e.tasks.some(t => worked(gid, t.id)) : !!w.length && w.every(t => worked(gid, t.id)); }; // a whole unit is done when all its exercises are
function pathOf(gid){ const c = courseFor(gid); if (!c) return null; const l = entries(c).map(e => ({t: e.title, ...(e.n != null ? {n: e.n} : {}), d: entryDone(e, gid) ? 1 : 0, ...(e.lessons[0] ? {id: e.lessons[0].id} : {})})); let last = -1; l.forEach((x, i) => { if (x.d) last = i; }); l.forEach((x, i) => { if (!x.d && i < last) x.d = 2; }); return {c: cName(c), i: l}; }
/* the class page gets a small copy of the path and the timetable */
let pathT = null; function sharePath(){ if (!teacher) return; clearTimeout(pathT); pathT = setTimeout(() => {
  if (!got.students || !rawTasks || !keysIn) return;
  for (const [id, g] of groups) { const p = pathOf(id), l = lives.get(id) || {}, sch = g.sch || null, d = {}; const flat = z => JSON.stringify((z || []).map(x => [x.t, x.n ?? null, x.d, x.id ?? null])), sk = z => z ? JSON.stringify([z.d, z.h, z.z, z.x]) : ''; if (flat(p?.i) !== flat(l.path?.i) || (p?.c || '') !== (l.path?.c || '')) d.path = {c: p?.c || '', i: p?.i || []}; if (sk(sch) !== sk(l.sch)) d.sch = sch ? {...sch} : null; if (Object.keys(d).length) { lives.set(id, {...l, ...d}); patch('live/' + id, d); } }
}, 2500); }
const pathHTML = p => { if (!p?.i?.length) return ''; const nx = p.i.findIndex((x, k) => !x.d && !p.i.slice(k).some(y => y.d)), done = p.i.filter(x => x.d).length;
  return `<section class="path"><div class="bar"><h2 class="grow">${esc(p.c)}</h2><span class="hint">${done} of ${p.i.length} lessons</span></div><div class="pth" tabindex="0" role="list" aria-label="Lessons">${p.i.map((x, k) => { const c = x.d ? 'd' : k === nx ? 'x' : '', b = `<i>${x.d ? ic('check', 22) : x.n ?? k + 1}</i><b>${esc(x.t)}</b>${k === nx ? '<small>Next</small>' : ''}`; return x.d && x.id ? `<a role="listitem" class="${c}" href="#les-${esc(x.id)}">${b}</a>` : `<div role="listitem" class="${c}">${b}</div>`; }).join('')}</div></section>`; };

/* ================ TEACHER: COURSE PAGE ================ */
let levelFilter = 'all', taskFind = '', courseSel = null, openL = new Set(); try { courseSel = localStorage.getItem('crs'); } catch(e){}
const taskRow = t => `<div class="tr ${live.taskId===t.id?'on':''}"><span class="lv">${esc(t.level || '–')}</span>
    <h3>${esc(t.title || 'Untitled')}${live.taskId===t.id ? '<span class="pill g">On the board now</span>' : ''}</h3>
    <div class="hint">${(t.qs||[]).length} question${(t.qs||[]).length===1?'':'s'}, ${maxOf(t)} point${maxOf(t)===1?'':'s'}</div>
    <div class="row"><button class="send" data-push="${esc(t.id)}">${live.taskId===t.id?'Send again':'Send'}</button>${quizQs(t).length ? `<details class="menu"><summary class="btn line sm" aria-label="Play as a game">${ic('gamepad-2', 18)} Game</summary><div><button data-quiz="${esc(t.id)}">Quiz race</button><button data-team="${esc(t.id)}">Team battle</button></div></details>` : ''}<details class="menu"><summary class="btn line sm">More</summary><div><button data-hw="${esc(t.id)}">Set as homework</button><button data-edit="${esc(t.id)}">Edit</button><button data-dup="${esc(t.id)}">Make a copy</button><button class="dan" data-del="${esc(t.id)}">Delete</button></div></details></div>
  </div>`;
const lesRow = l => { const p = groups.get(curGroup)?.pos?.[l.id], on = lesOn(live.les) && live.les.id === l.id; return `<div class="tr les ${on ? 'on' : ''}"><span class="lv">${ic('play', 16)}</span><h3>${esc(l.title)}${on ? '<span class="pill g">Open now</span>' : ''}</h3><div class="hint">${(l.slides || []).length} slides${p ? `, stopped at slide ${p + 1}` : ''}</div>
    <div class="row"><button class="red" data-start="${esc(l.id)}">${on ? 'Go to the lesson' : 'Start lesson'}</button><details class="menu"><summary class="btn line sm">More</summary><div><button data-look="${esc(l.id)}">Look through</button><button data-led="${esc(l.id)}">Edit</button><button data-ldup="${esc(l.id)}">Make a copy</button><button class="dan" data-ldel="${esc(l.id)}">Delete</button></div></details></div></div>`; };
function renderTasks(){
  if (view() !== 'tasks') return;
  const g = groups.get(curGroup), ids = courseIds();
  let sel = courseSel; if (sel !== 'all' && sel !== 'other' && !ids.includes(sel)) sel = courseFor(curGroup) || 'all';
  const flat = !!taskFind || sel === 'all' || sel === 'other', pool = [...tasks.values()].filter(t => sel !== 'other' || taskFind || !courseOf(t));
  const levels = [...new Set(pool.map(t => (t.level || '').trim()).filter(Boolean))].sort();
  if (levelFilter !== 'all' && !levels.includes(levelFilter)) levelFilter = 'all';
  const list = pool.filter(t => (levelFilter === 'all' || (t.level || '') === levelFilter) && (!taskFind || norm(t.title + ' ' + (t.qs||[]).map(q => q.p).join(' ')).includes(norm(taskFind))))
    .sort((a,b) => (b.lesson ?? -1) - (a.lesson ?? -1) || (b.created||0) - (a.created||0));
  const lflat = [...lessons.values()].filter(l => (sel === 'all' || !courseOf(l) || taskFind) && (!taskFind || norm(l.title).includes(norm(taskFind))));
  let body;
  if (flat) body = list.length || lflat.length ? `<p class="hint">Send opens a task on every screen in <b>${esc(gName(curGroup))}</b>.</p><div class="tl">${lflat.map(lesRow).join('')}${list.map(taskRow).join('')}</div>` : `<div class="empty">${taskFind ? 'Nothing found.' : 'Nothing here yet. Press <b>New task</b> or <b>New lesson</b>, or ask Claude for your next lesson. Its exercises appear here by themselves.'}</div>`;
  else {
    const e = entries(sel), units = [...new Set(e.map(x => x.unit))]; let last = -1; e.forEach((x, k) => { x.done = entryDone(x, curGroup); if (x.done) last = k; }); e.forEach((x, k) => { if (k < last && groups.get(curGroup)?.done?.[dkey(x)] === undefined) x.done = true; }); // lessons before the last one count as done, like on the class page
    const nx = courseFor(curGroup) === sel ? e[last + 1] : null;
    body = `<div class="chead"><p class="grow">${courseFor(curGroup) === sel ? `<b>${esc(gName(curGroup))}</b> follows this course. ${e.filter(x => x.done).length} of ${e.length} lessons done.` : `<b>${esc(gName(curGroup))}</b> doesn't follow this course.`}</p><button class="ghost sm" id="cUse">${courseFor(curGroup) === sel ? 'Stop following' : 'Use this course for the group'}</button></div>
      ${units.map(u => `<section class="cunit">${u || units.length > 1 ? `<h2>${esc(u || 'Other exercises')}</h2>` : ''}${e.filter(x => x.unit === u).map(x => `<details class="cl ${x.done ? 'dn' : ''} ${x === nx ? 'nx' : ''}" data-k="${esc(x.key)}" ${openL.has(sel + x.key) || (x === nx && !openL.has('-' + sel + x.key)) ? 'open' : ''}><summary><i>${x.done ? ic('check', 20) : x.n ?? '•'}</i><span class="grow"><b>${x.n != null ? `Lesson ${x.n}. ` : ''}${esc(x.title)}</b><small>${[x.lessons.length ? 'slides' : '', x.tasks.length ? `${x.tasks.length} exercise${x.tasks.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}</small></span>${x === nx ? '<span class="pill s">Next</span>' : x.done ? '<span class="pill g">Done</span>' : ''}</summary><div class="tl">${courseFor(curGroup) === sel ? `<label class="chk edn"><input type="checkbox" data-edone="${esc(x.key)}" ${x.done ? 'checked' : ''}> ${esc(gName(curGroup))} has finished this</label>` : ''}${x.lessons.map(lesRow).join('')}${x.tasks.map(taskRow).join('')}</div></details>`).join('')}</section>`).join('')}`;
  }
  root.innerHTML = `<main><div class="bar"><h1 class="grow">Course</h1>${groupSelect()}<button class="ghost" id="bNewL">New lesson</button><button class="pri" id="bNew">New task</button></div>
  <div id="edWrap"></div>
  <div class="filters"><div class="findb"><label class="sr" for="tF">Find a task</label>${ic('search', 18)}<input id="tF" type="search" placeholder="Find a task or a word in it" value="${esc(taskFind)}"></div>
  <div class="bar chips" role="group" aria-label="Courses">${[...ids.map(c => [c, cName(c)]), ['other', 'Other tasks'], ['all', 'Everything']].map(([c, n]) => `<button class="${c === sel ? 'pri' : 'ghost'}" data-crs="${esc(c)}" aria-pressed="${c === sel}">${esc(n)}</button>`).join('')}</div></div>
  ${flat && levels.length > 1 ? `<div class="bar chips" role="group" aria-label="Filter by level"><span class="hint">Level:</span>${['all', ...levels].map(l => `<button class="${l===levelFilter?'pri':'ghost'} sm" data-lv="${esc(l)}">${l==='all'?'All':esc(l)}</button>`).join('')}</div>` : ''}
  ${body}</main>`;
  bindGroupSelect();
  $('#tF').oninput = e => { taskFind = e.target.value; const at = e.target.selectionStart; renderTasks(); const f = $('#tF'); f.focus(); try { f.setSelectionRange(at, at); } catch(_){} };
  root.querySelectorAll('[data-crs]').forEach(b => b.onclick = () => { courseSel = b.dataset.crs; taskFind = ''; levelFilter = 'all'; openL.clear(); try { localStorage.setItem('crs', courseSel); } catch(e){} renderTasks(); });
  root.querySelectorAll('.cl').forEach(d => d.querySelector('summary').addEventListener('click', () => { const k = sel + d.dataset.k; if (d.open) { openL.delete(k); openL.add('-' + k); } else { openL.delete('-' + k); openL.add(k); } }));
  root.querySelectorAll('[data-edone]').forEach(b => b.onchange = () => { const g = groups.get(curGroup), e = entries(sel).find(x => x.key === b.dataset.edone); if (!g || !e) return; const n = {...g, done: {...g.done, [dkey(e)]: b.checked ? todayStr() : 0}}; groups.set(curGroup, n); write('groups/' + curGroup, n); sharePath(); renderTasks(); });
  $('#cUse')?.addEventListener('click', () => { const g = groups.get(curGroup); if (!g) return; const n = {...g, course: courseFor(curGroup) === sel ? '' : sel}; groups.set(curGroup, n); write('groups/' + curGroup, n); sharePath(); renderTasks(); });
  root.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { levelFilter = b.dataset.lv; renderTasks(); });
  const inCourse = !flat ? {course: sel} : {};
  $('#bNew').onclick = () => openEditor({id: uid(), title:'', ins:'', level: g?.level || '', ...inCourse, qs:[{t:'mc', p:'', o:['','',''], k:0, pts:1}]});
  $('#bNewL').onclick = () => openLesEd({id: uid(), title: '', level: g?.level || '', ...inCourse, slides: [{k: 'title', h: ''}, {k: 'text', h: '', t: ''}]});
  bindTaskRows(root);
  root.querySelectorAll('[data-start]').forEach(b => b.onclick = () => startLesson(b.dataset.start));
  root.querySelectorAll('[data-look]').forEach(b => b.onclick = () => { b.closest('details').open = false; lookThrough(lessons.get(b.dataset.look)); });
  root.querySelectorAll('[data-led]').forEach(b => b.onclick = () => openLesEd(structuredClone(lessons.get(b.dataset.led))));
  root.querySelectorAll('[data-ldup]').forEach(b => b.onclick = () => { const c = structuredClone(lessons.get(b.dataset.ldup)); c.id = uid(); c.title += ' (copy)'; c.created = Date.now(); write('lessons/' + c.id, c); });
  root.querySelectorAll('[data-ldel]').forEach(b => b.onclick = () => { if (b.dataset.sure) { const o = lessons.get(b.dataset.ldel); lessons.delete(b.dataset.ldel); gcPics(o?.slides); db.doc('lessons/' + b.dataset.ldel).delete().catch(e => say('Could not delete: ' + e.message)); } else { b.dataset.sure = 1; b.textContent = 'Sure? Delete'; } });
  if (editing) drawEditor(); else if (lesEd) drawLesEd();
}
function bindTaskRows(root){
  root.querySelectorAll('[data-push]').forEach(b => b.onclick = () => sendTask(b.dataset.push));
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openEditor(structuredClone(tasks.get(b.dataset.edit))));
  root.querySelectorAll('[data-quiz]').forEach(b => b.onclick = () => startQuiz(b.dataset.quiz));
  root.querySelectorAll('[data-team]').forEach(b => b.onclick = () => startQuiz(b.dataset.team, 20, 'teams'));
  root.querySelectorAll('[data-hw]').forEach(b => b.onclick = () => { const t = tasks.get(b.dataset.hw); openHwEditor({id: uid(), title: t.title, ins: t.ins || '', text: t.text || '', due: nextDue(), ready: 1, groups: curGroup ? [curGroup] : [], pids: [], qs: structuredClone(t.qs || [])}); });
  root.querySelectorAll('[data-dup]').forEach(b => b.onclick = () => { const c = structuredClone(tasks.get(b.dataset.dup)); c.id = uid(); c.title = (c.title || '') + ' (copy)'; c.created = Date.now(); delete c.src; write('tasks/' + c.id, c); });
  root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (b.dataset.sure) { const oldQs = tasks.get(b.dataset.del)?.qs; db.doc('tasks/' + b.dataset.del).delete().catch(e => say('Could not delete: ' + e.message)); for (const [gid, l] of lives) if (l.taskId === b.dataset.del) patch('live/' + gid, {taskId: null, at: Date.now()}); tasks.delete(b.dataset.del); gcPics(oldQs); }
    else { b.dataset.sure = 1; b.textContent = 'Sure? Delete'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete'; } }, 3500); }
  });
}

/* ================ TEACHER: SLIDE EDITOR ================ */
let lesEd = null, lesOpen = -1;
/* the teacher looks at the slides alone; nothing is sent to the class */
function lookThrough(L){
  let i = 0, st = 0; const d = dialog(`<div class="look"><div class="bar"><p class="hint grow" id="lkP"></p><span class="pill">Only you see this</span></div><div id="lkS"></div><p class="hint" id="lkN"></p><div class="bar"><button class="ghost" id="lkB">Back</button><button class="pri grow" id="lkX">Next</button></div></div>`, 'lookd');
  const draw = () => { const s = L.slides[i]; if (!s) return d.close(); const res = ['poll','check'].includes(s.k) ? (s.o || []).map(() => 0) : [];
    d.querySelector('#lkS').innerHTML = slideProblem(s) || SLIDES[s.k].task ? slidePrev(s) : slideHTML(s, {st, host: true, pic: picHTML, res}); d.querySelector('#lkP').textContent = `${L.title}. Slide ${i + 1} of ${L.slides.length}`; d.querySelector('#lkN').textContent = s.note ? 'Your note: ' + s.note : '';
    d.querySelector('#lkB').disabled = !i && !st; d.querySelector('#lkX').textContent = st < steps(s) ? 'Show more' : i + 1 < L.slides.length ? 'Next' : 'Close'; };
  const go = n => { const s = L.slides[i]; if (n > 0) { if (st < steps(s)) st++; else if (i + 1 < L.slides.length) { i++; st = 0; } else return d.close(); } else if (st) st = 0; else if (i) { i--; st = 0; } draw(); };
  d.querySelector('#lkB').onclick = () => go(-1); d.querySelector('#lkX').onclick = () => go(1); d.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } }); draw();
}
function openLesEd(l){ editing = null; hold('draft'); lesEd = l; lesOpen = lessons.has(l.id) ? -1 : 0; if (view() !== 'tasks') location.hash = 'tasks'; else drawLesEd(); $('#edWrap')?.scrollIntoView({block: 'start'}); }
const readSlide = el => { let img; try { img = JSON.parse(el.dataset.img || 'null') || undefined; } catch(e){} const k = el.querySelector('.sk').value, q = c => el.querySelector(c)?.value || '';
  return fromText(k, q('.sh'), q('.stx'), {...(img && k === 'pic' ? {img} : {}), ...(q('.sid') && SLIDES[k].task ? {id: q('.sid')} : {}), ...(k === 'game' ? {m: q('.sgm') || 'race'} : {}), ...(q('.sem') && k === 'title' ? {e: q('.sem').trim()} : {}), ...(k === 'check' && q('.swy').trim() ? {t: q('.swy').trim()} : {}), ...(q('.sno').trim() ? {note: q('.sno').trim()} : {})}); };
function readLesEd(){ const f = $('#led'); if (!f || !lesEd) return; Object.assign(lesEd, {title: $('#lT').value, level: $('#lL').value, course: $('#lC').value.trim(), unit: cleanUnit($('#lU').value), lesson: $('#lN').value === '' ? null : Number($('#lN').value), slides: [...f.querySelectorAll('.sld')].map(readSlide)}); hold('draftL', lesEd); }
const slidePrev = s => SLIDES[s.k].task ? `<div class="slide s-task"><h2>${s.k === 'game' ? 'Game' : 'Exercise'}</h2><p>${esc(tasks.get(s.id)?.title || 'Choose an exercise')}</p></div>` : slideHTML(s, {host: true, pic: picHTML, res: s.k === 'cloud' ? [] : null});
const taskOpts = id => `<option value="">Choose an exercise</option>${[...tasks.values()].sort((a, b) => courseOf(a).localeCompare(courseOf(b)) || (a.lesson ?? 999) - (b.lesson ?? 999) || a.title.localeCompare(b.title)).map(t => `<option value="${esc(t.id)}" ${t.id === id ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}`;
function drawLesEd(){
  const w = $('#edWrap'); if (!w || !lesEd) return; const l = lesEd, C = courseIds();
  w.innerHTML = `<form class="ed" id="led"><h2 style="font-size:26px">${lessons.has(l.id) ? 'Edit lesson' : 'New lesson'}</h2>
    <div><label for="lT">Title</label><input id="lT" value="${esc(l.title)}" placeholder="e.g. Lesson 16 · In the city"></div>
    <div class="meta m4"><div><label for="lC">Course</label><input id="lC" list="lCs" value="${esc(l.course || courseOf(l))}" placeholder="beginner"><datalist id="lCs">${C.map(c => `<option value="${esc(c)}">${esc(cName(c))}</option>`).join('')}</datalist></div><div><label for="lU">Unit</label><input id="lU" value="${esc(l.unit || '')}" placeholder="3"></div><div><label for="lN">Lesson number</label><input id="lN" type="number" min="1" value="${esc(l.lesson ?? '')}"></div><div><label for="lL">Level</label><input id="lL" value="${esc(l.level || '')}" placeholder="A1"></div></div>
    <details class="paste" id="lpD"><summary>${ic('wand-sparkles', 18)} Paste a whole lesson</summary><p class="hint">Ask Claude: "Write my lesson in the website's paste format." Then paste it here. Start every slide with ##, like in the example.</p><textarea id="lpT" rows="9" placeholder="${esc(LESSON_EXAMPLE)}"></textarea><div class="bar"><button type="button" class="pri" id="lpB">Add these slides</button><button type="button" class="ghost" id="lpE">Copy the example</button><span class="hint" id="lpM" role="status"></span></div></details>
    <div class="slds">${l.slides.map((s, i) => { const K = SLIDES[s.k], more = `<details class="menu"><summary class="btn line sm">Add below</summary><div>${Object.entries(SLIDES).map(([k, x]) => `<button type="button" data-sadd="${k}" data-at="${i}">${x.n}</button>`).join('')}</div></details>`; return `<details class="qe sld" ${s.img ? `data-img="${esc(JSON.stringify(s.img))}"` : ''} ${lesOpen === i ? 'open' : ''}><summary><i>${i + 1}</i><span class="grow"><b>${esc(s.h || tasks.get(s.id)?.title || K.n)}</b><small>${K.n}${slideProblem(s) ? ' · not finished' : ''}</small></span></summary><div class="sldb"><div class="sldf"><div class="top"><select class="sk" aria-label="Kind of slide">${Object.entries(SLIDES).map(([k, x]) => `<option value="${k}" ${k === s.k ? 'selected' : ''}>${x.n}</option>`).join('')}</select><label class="mvl">Place <select data-smv="${i}" aria-label="Place in the lesson">${l.slides.map((_, j) => `<option ${j === i ? 'selected' : ''}>${j + 1}</option>`).join('')}</select></label><button type="button" class="ghost sm" data-scp="${i}">Copy</button>${more}<button type="button" class="ghost sm" data-srm="${i}">Remove</button></div>
      ${K.task ? `<div><label>Which exercise?</label><select class="sid">${taskOpts(s.id)}</select></div>${s.k === 'game' ? `<div><label>Game</label><select class="sgm"><option value="race">Quiz race</option><option value="teams" ${s.m === 'teams' ? 'selected' : ''}>Team battle</option></select></div>` : ''}` : `<div class="${s.k === 'title' ? 'two' : ''}"><div><label>${ASK.includes(s.k) && s.k !== 'bingo' ? 'Question' : 'Heading'}</label><input class="sh" value="${esc(s.h || '')}"></div>${s.k === 'title' ? `<div><label>Emoji</label><input class="sem" value="${esc(s.e || '')}" maxlength="8"></div>` : ''}</div>`}
      ${K.f?.t ? `<div><label>${esc(K.f.t)}</label><textarea class="stx" rows="${s.k === 'title' ? 2 : 5}">${esc(toText(s))}</textarea></div>` : ''}${s.k === 'check' ? `<div><label>Why is it right? Shown with the answer</label><input class="swy" value="${esc(s.t || '')}"></div>` : ''}${K.pic ? picBox(s) : ''}
      <div><label>Note only for you</label><input class="sno" value="${esc(s.note || '')}"></div></div><div class="sldp" aria-hidden="true">${slidePrev(s)}</div></div></details>`; }).join('')}</div>
    <div class="bar addq"><span class="hint">Add a slide at the end:</span>${Object.entries(SLIDES).map(([k, x]) => `<button type="button" class="ghost sm" data-sadd="${k}">+ ${x.n}</button>`).join('')}</div>
    <div class="bar lsave"><button class="pri" type="submit">Save lesson</button><button class="ghost" type="button" id="lLT">Look through</button><button class="red" type="button" id="lSP">Save and start</button><button class="ghost" type="button" id="lX">Cancel</button><span class="hint" id="lMsg" role="status"></span></div></form>`;
  const f = $('#led'), again = open => { if (open !== undefined) lesOpen = open; hold('draftL', lesEd); const y = scrollY; drawLesEd(); scrollTo(0, y); if (open !== undefined) { const e = document.querySelectorAll('#led .sld')[open]; e?.scrollIntoView({block: 'nearest'}); return e; } };
  f.addEventListener('input', e => { if (e.target.closest('#lpD')) return; readLesEd(); const x = e.target.closest('.sld'); if (x) { const s = readSlide(x); x.querySelector('.sldp').innerHTML = slidePrev(s); x.querySelector('summary b').textContent = s.h || tasks.get(s.id)?.title || SLIDES[s.k].n; } });
  f.querySelectorAll('.sld>summary').forEach((s, i) => s.addEventListener('click', () => { const d = s.parentElement; if (d.open) { if (lesOpen === i) lesOpen = -1; } else { lesOpen = i; f.querySelectorAll('.sld[open]').forEach(x => { if (x !== d) x.open = false; }); } }));
  f.querySelectorAll('.sk').forEach((x, i) => x.onchange = () => { readLesEd(); again(i); });
  f.querySelectorAll('[data-sadd]').forEach(b => b.onclick = () => { readLesEd(); const at = b.dataset.at === undefined ? lesEd.slides.length : Number(b.dataset.at) + 1; lesEd.slides.splice(at, 0, {k: b.dataset.sadd, h: ''}); again(at)?.querySelector('.sh,.sid')?.focus(); });
  f.querySelectorAll('[data-srm]').forEach(b => b.onclick = () => { readLesEd(); lesEd.slides.splice(Number(b.dataset.srm), 1); lesOpen = -1; again(); });
  f.querySelectorAll('[data-scp]').forEach(b => b.onclick = () => { readLesEd(); const i = Number(b.dataset.scp); lesEd.slides.splice(i + 1, 0, structuredClone(lesEd.slides[i])); again(i + 1); });
  f.querySelectorAll('[data-smv]').forEach(b => b.onchange = e => { e.stopPropagation(); readLesEd(); const i = Number(b.dataset.smv), to = Number(b.value) - 1, [s] = lesEd.slides.splice(i, 1); lesEd.slides.splice(to, 0, s); again(to); });
  $('#lpE').onclick = () => copyText(LESSON_EXAMPLE, 'Example copied.');
  $('#lpB').onclick = () => { const x = parseLesson($('#lpT').value); if (x.err) { $('#lpM').textContent = x.err; return; } readLesEd(); const blank = s => !s.h && !s.t && !s.note && !(s.w || s.o || []).length && !s.id && !s.img; lesEd.slides = [...lesEd.slides.filter(s => !blank(s)), ...x.slides]; for (const k of ['title', 'level', 'course', 'unit', 'lesson']) if (x[k] && !lesEd[k]) lesEd[k] = x[k]; lesOpen = -1; again(); say(`${x.slides.length} slides added. Check them, then save.`, 4000); };
  $('#lLT').onclick = () => { readLesEd(); lookThrough({title: lesEd.title || 'New lesson', slides: lesEd.slides}); };
  const save = start => { readLesEd(); const l = lesEd, m = $('#lMsg'); if (!l.title.trim()) { m.textContent = 'Give the lesson a title.'; $('#lT').focus(); return; } if ($('.qpic.busy')) { m.textContent = 'Wait a moment. A picture is still being added.'; return; }
    if (!l.slides.length) { m.textContent = 'Add at least one slide.'; return; } const bad = l.slides.findIndex(slideProblem); if (bad >= 0) { again(bad); $('#lMsg').textContent = `Slide ${bad + 1} ${slideProblem(l.slides[bad])}.`; return; }
    const was = lessons.get(l.id)?.slides, d = {id: l.id, title: l.title.trim(), level: (l.level || '').trim(), course: l.course || '', lesson: l.lesson, ...(l.unit ? {unit: l.unit} : {}), slides: l.slides, created: l.created || Date.now(), updated: Date.now()};
    write('lessons/' + d.id, d); lessons.set(d.id, d); lesEd = null; lesOpen = -1; hold('draftL'); gcPics(was); sharePath(); renderTasks(); if (start) startLesson(d.id); else say('Lesson saved.', 2500); };
  f.onsubmit = e => { e.preventDefault(); save(false); }; $('#lSP').onclick = () => save(true); $('#lX').onclick = () => { const o = lesEd.slides; lesEd = null; hold('draftL'); gcPics(o); w.innerHTML = ''; };
}

/* ================ LIVE LESSON: teacher ================
   live/<group>.les = {id, title, i, n, st, t, at, sl: [slide]}. sl is a list so that each new slide replaces the old one completely. */
const lesOn = l => !!l?.id && Date.now() - (l.at || 0) < 6 * 3600e3;
const askKey = l => `${l.id}~${l.i}~${l.t}`;
/* "Private things hidden": for sharing the screen. Notes, names and marking stay closed until the teacher opens them. */
let sharing = true; try { sharing = localStorage.getItem('share') !== '0'; } catch(e){}
const paintShare = () => document.body.classList.toggle('sharing', sharing); paintShare();
const unpeek = () => document.body.classList.remove('peek');
const shareBtn = () => `<button class="ghost sm shb" aria-pressed="${sharing}">${ic(sharing ? 'eye-off' : 'eye', 18)} <span>${sharing ? 'Private things hidden' : 'Private things shown'}</span></button>`;
const peekBtn = t => `<button class="btn line pkb" type="button">${ic('eye', 18)} <span class="p1">${t}</span><span class="p2">Hide again</span></button>`;
document.addEventListener('click', e => {
  if (e.target.closest?.('.pkb')) return void document.body.classList.toggle('peek');
  if (!e.target.closest?.('.shb')) return; sharing = !sharing; try { localStorage.setItem('share', sharing ? '1' : '0'); } catch(x){} paintShare(); unpeek();
  document.querySelectorAll('.shb').forEach(b => { b.outerHTML = shareBtn(); }); say(sharing ? 'Good for sharing your screen: notes, names and marking stay closed until you open them.' : 'Notes, names and marking are always open now.', 5000); });
let quick = null;
function hostLesson(){ const l = live.les; if (!l) return null; if (l.id !== 'quick') return lessons.get(l.id) || null; if (!quick) try { quick = JSON.parse(localStorage.getItem('quick') || 'null'); } catch(e){} return quick ? {id: 'quick', title: l.title, slides: [quick]} : null; }
function putLive(d){ live = {...live, ...d}; lives.set(curGroup, live); patch(liveDoc(), d); }
async function startLesson(id, slide){
  if (!curGroup) { say('Make a group in Settings first.', 4000); return; }
  if (id !== 'quick' && lesOn(live.les) && live.les.id === id) { location.hash = 'lesson'; return; }
  if (id === 'quick') { quick = slide; try { localStorage.setItem('quick', JSON.stringify(slide)); } catch(e){} }
  const L = id === 'quick' ? {title: SLIDES[slide.k].n, slides: [slide]} : lessons.get(id); if (!L) return;
  closeGame(); markTask = null; let i = groups.get(curGroup)?.pos?.[id] || 0; if (i >= L.slides.length) i = 0;
  if (i) { const r = await ask('Continue this lesson?', `Last time you stopped at slide ${i + 1} of ${L.slides.length}.`, [`Continue from slide ${i + 1}`, 'Start again']); if (r === null) return; if (r === 1) i = 0; }
  live = {...live, les: {id, title: L.title, t: Date.now()}}; showSlide(i, 0, L); if (view() === 'lesson') renderLesson(true); else location.hash = 'lesson';
}
function showSlide(i, st, L = hostLesson()){
  if (!L || !live.les) return; const s = L.slides[i]; if (!s) return;
  const les = {id: live.les.id, title: L.title, i, n: L.slides.length, st, t: live.les.t || Date.now(), at: Date.now(), sl: [forStudents(s, st)]}, task = s.k === 'task' && tasks.has(s.id) ? s.id : null;
  unpeek(); putLive({les, res: null, ...(task !== (live.taskId || null) ? {taskId: task, at: Date.now(), locked: false} : {})}); lastRes = ''; shareRes();
}
function lesStep(d){
  const L = hostLesson(), l = live.les; if (!L || !l) return; const s = L.slides[l.i];
  if (d > 0) { if (l.st < steps(s)) showSlide(l.i, l.st + 1); else if (l.i + 1 < L.slides.length) showSlide(l.i + 1, 0); else return endLesson(); }
  else if (l.st > 0 && s.k !== 'check') showSlide(l.i, l.st - 1); else if (l.i > 0) showSlide(l.i - 1, steps(L.slides[l.i - 1]));
  sfx('pop'); renderLesson();
}
async function endLesson(){
  const l = live.les, L = hostLesson(); if (!l) return; const g = groups.get(curGroup), quickly = l.id === 'quick', atEnd = !L || l.i + 1 >= L.slides.length; let r = 0;
  if (!quickly) { r = await ask(atEnd ? 'End the lesson?' : 'Stop here?', atEnd ? 'Students go back to their class page.' : `You are at slide ${l.i + 1} of ${l.n}.`, atEnd ? ['End lesson', 'Go back'] : ['Continue next time', 'Lesson finished', 'Go back']); if (r === null || r === (atEnd ? 1 : 2)) return; }
  if (g && !quickly) { const fin = atEnd || r === 1, pos = {...g.pos}; if (fin) delete pos[l.id]; else pos[l.id] = l.i; const n = {...g, pos, done: fin ? {...g.done, [l.id]: todayStr()} : g.done || {}}; groups.set(curGroup, n); write('groups/' + curGroup, n); }
  putLive({les: null, res: null, taskId: null, at: Date.now()}); sharePath(); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); location.hash = quickly ? 'live' : 'tasks'; if (!quickly) say('Lesson ended.', 2500);
}
/* what the class answered on this slide */
function tally(){
  const l = live.les, L = hostLesson(), s = L?.slides[l?.i]; if (!s || !ASK.includes(s.k)) return null; const k = askKey(l), who = [...students].filter(([, x]) => x.group === curGroup).map(([u]) => ({u, v: answers.get(u)?.pl?.k === k ? answers.get(u).pl.v : undefined})).filter(x => x.v !== undefined && x.v !== '');
  if (s.k === 'cloud') { const m = new Map(); for (const x of who) for (const w of String(x.v).split('|').filter(Boolean)) { const c = w.toLowerCase(), o = m.get(c) || {w, n: 0}; o.n++; m.set(c, o); } return {n: who.length, who, c: [...m.values()].sort((a, b) => b.n - a.n).slice(0, 40)}; }
  if (s.k === 'bingo') return {n: who.length, who, c: who.map(x => nameOf(x.u))};
  return {n: who.length, who, c: s.o.map((_, i) => who.filter(x => Number(x.v) === i).length)};
}
let lastRes = '', resT = null;
function shareRes(){ clearTimeout(resT); resT = setTimeout(() => { const l = live.les; if (!teacher || !lesOn(l)) return; const s = hostLesson()?.slides[l.i]; if (!s || !ASK.includes(s.k) || (s.k === 'check' && l.st < 1)) return; const r = {k: askKey(l), c: tally().c}, j = JSON.stringify(r); if (j === lastRes) return; lastRes = j; putLive({res: r}); }, 500); }
let stageK = '';
function stageHTML(L, l){
  const s = L.slides[l.i], T = tally(); if (!s) return '';
  if (s.k === 'task') { const t = tasks.get(s.id), x = studentsFor(t); return `<div class="slide s-task"><h2>${esc(t?.title || 'This exercise was deleted')}</h2><p>${esc(t?.ins || 'Do the exercise on your phone.')}</p><p class="big3">${x.filter(y => y.st === 'submitted').length} of ${x.length} handed in</p><a class="btn red big" href="#live">See and mark answers</a></div>`; }
  if (s.k === 'game') return `<div class="slide s-task"><h2>${s.m === 'teams' ? 'Team battle' : 'Quiz race'}</h2><p>${esc(tasks.get(s.id)?.title || 'This exercise was deleted')}</p><button class="red big" id="lG">Open the game</button></div>`;
  const win = s.k === 'bingo' && T.c.length ? `<div class="bwin">${face('proud', 74)}<b>Bingo! ${T.c.map(esc).join(', ')}</b></div>` : '';
  return slideHTML(s, {st: l.st, host: true, res: s.k === 'cloud' || s.k === 'poll' ? T.c : l.st >= 1 && T ? T.c : null, pic: picHTML}) + win;
}
function renderLesson(force){
  if (view() !== 'lesson') return; const l = live.les, L = hostLesson();
  if (!lesOn(l) || !L) { root.innerHTML = `<main><h1>No lesson is open</h1><p class="lead">Open the course and press <b>Start lesson</b>. Every student in the group sees your slides.</p><div class="bar"><a class="btn red" href="#tasks">Open the course</a>${l?.id ? '<button class="ghost" id="lOff">Close the old lesson</button>' : ''}</div></main>`; $('#lOff')?.addEventListener('click', () => { putLive({les: null, res: null}); renderLesson(); }); return; }
  const s = L.slides[l.i] || {}, T = tally(), here = [...students].filter(([u, x]) => x.group === curGroup && Date.now() - Math.max(answers.get(u)?.seen || 0, x.joined || 0) < 3 * 3600e3), key = `${l.i}|${l.st}`;
  const nxt = s.k === 'check' && l.st < 1 ? 'Show the answer' : s.k === 'bingo' && l.st < steps(s) ? 'Next word' : l.st < steps(s) ? 'Show more' : l.i + 1 < L.slides.length ? 'Next slide' : 'End lesson';
  if (force || !$('#stage')) { root.innerHTML = `<main class="lsn"><div class="lsm"><div id="stage"></div><div class="bar lsc"><button class="ghost" id="lP">Back</button><button class="red big grow" id="lNx"></button><button class="ghost" id="lT" aria-label="Timer and random student">${ic('timer', 20)}</button><button class="ghost" id="lF">Full screen</button><button class="ghost" id="lE">End lesson</button></div><div class="lst" id="strip" role="group" aria-label="Slides"></div></div><aside class="lss" id="lside"></aside></main>`;
    $('#lP').onclick = () => lesStep(-1); $('#lNx').onclick = () => lesStep(1); $('#lE').onclick = endLesson; $('#lT').onclick = toolsDialog; stageK = '';
    $('#lF').onclick = () => { document.body.classList.toggle('lfull'); try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch(e){} }; }
  const h = stageHTML(L, l), st = $('#stage'); if (st._h !== h) { st.classList.toggle('still', stageK === key); st._h = h; st.innerHTML = h; stageK = key; }
  $('#lNx').textContent = nxt; $('#lP').disabled = l.i === 0 && l.st === 0;
  const sh = L.slides.map((x, i) => `<button class="${i === l.i ? 'pri' : 'ghost'} sm" data-go="${i}" title="${esc(x.h || SLIDES[x.k].n)}">${i + 1}</button>`).join(''), sp = $('#strip'); if (sp._h !== sh) { sp._h = sh; sp.innerHTML = sh; sp.hidden = L.slides.length < 2; sp.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { showSlide(Number(b.dataset.go), 0); renderLesson(); }); const c = sp.querySelector('.pri'); sp.scrollLeft = c.offsetLeft - sp.clientWidth / 2; }
  const ans = T && !['cloud','bingo'].includes(s.k) ? new Map(T.who.map(x => [x.u, x.v])) : T ? new Map(T.who.map(x => [x.u, 1])) : null;
  const sd = `<p class="hint">${esc(L.title)}<br>Slide ${l.i + 1} of ${L.slides.length}</p>${here.length || s.note ? peekBtn(s.note ? 'Show my note and names' : 'Show names') : ''}${s.note ? `<div class="lnote"><b>Your note</b><p>${esc(s.note)}</p></div>` : ''}${T ? `<p class="big3">${s.k === 'bingo' ? (T.n ? `${T.n} with Bingo` : 'No Bingo yet') : `${T.n} answered`}</p>` : ''}<ul class="lwho">${here.length ? here.map(([u, x]) => `<li class="${ans?.has(u) ? 'yes' : ''}"><span>${esc(x.name)}</span>${ans?.has(u) ? s.k === 'check' && l.st >= 1 ? face(Number(ans.get(u)) === s.a ? 'happy' : 'oops', 26) : ic('check', 18) : ''}</li>`).join('') : '<li class="hint">No students yet. Send them the join link.</li>'}</ul>${callURL(live) ? callBtn(callURL(live), 'Video call', 'line sm') : ''}<button class="ghost sm" id="lInv">${ic('qr-code', 18)} Invite</button>${shareBtn()}`, sde = $('#lside'); if (sde._h !== sd) { sde._h = sd; sde.innerHTML = sd; $('#lInv').onclick = () => inviteDialog(curGroup); }
  $('#lG')?.addEventListener('click', () => startQuiz(s.id, 20, s.m === 'teams' ? 'teams' : 'race'));
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('lfull'); });
document.addEventListener('keydown', e => { if (!teacher || view() !== 'lesson' || $('#dlg') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || !lesOn(live.les)) return;
  if (['ArrowRight','PageDown'].includes(e.key) || (e.key === ' ' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); lesStep(1); } else if (['ArrowLeft','PageUp'].includes(e.key)) { e.preventDefault(); lesStep(-1); } });
/* reactions from students float over the teacher's page */
const reSeen = new Map(), t00 = Date.now(), REACT = ['👍','❤️','😂','😮','✋'];
function showReactions(){ for (const [u, a] of answers) { const r = a.re; if (!r?.at || students.get(u)?.group !== curGroup || r.at <= (reSeen.get(u) || t00)) continue; reSeen.set(u, r.at); if (!['lesson','live','quiz'].includes(view())) continue;
  const b = document.createElement('span'); b.className = 'flo'; b.textContent = r.e; b.style.left = 12 + Math.random() * 70 + '%'; document.body.append(b); setTimeout(() => b.remove(), 3500); if (r.e === '✋') toast(`<span style="font-size:34px">✋</span><div><b>${esc(nameOf(u))}</b><br>has a question</div>`, 'ok'); } }
/* poll, word cloud or bingo without a lesson */
function quickDialog(k){
  const X = {poll: ['Quick poll', 'Question', 'Options, one on each line', 'Yes\nNo\nI\'m not sure'], cloud: ['Word cloud', 'Question', '', ''], bingo: ['Bingo', 'Title', 'At least 9 words: word = clue, one on each line', '']}[k], lv = (groups.get(curGroup)?.level || 'A1').slice(0, 2), sets = SETS[lv] || SETS.A1;
  const d = dialog(`<h2>${X[0]}</h2><form class="set" id="qkF"><div><label for="qkH">${X[1]}</label><input id="qkH" maxlength="120" value="${k === 'bingo' ? 'Bingo' : ''}" placeholder="${k === 'cloud' ? 'What do you do at the weekend?' : ''}"></div>${k === 'bingo' ? `<div><label for="qkS">Take words from Practice</label><select id="qkS">${sets.map((s, i) => `<option value="${i}">${esc(s.title)}</option>`).join('')}</select></div>` : ''}${X[2] ? `<div><label for="qkT">${X[2]}</label><textarea id="qkT" rows="6">${esc(X[3])}</textarea></div>` : ''}<p class="err" id="qkE" role="alert"></p><button class="red" type="submit">Open for the class</button></form>`);
  const fill = () => { d.querySelector('#qkT').value = sets[d.querySelector('#qkS').value].words.map(w => `${w.e ? w.e + ' ' : ''}${w.w} = ${w.m}`).join('\n'); }; if (k === 'bingo') { fill(); d.querySelector('#qkS').onchange = fill; }
  d.querySelector('#qkF').onsubmit = e => { e.preventDefault(); const s = fromText(k, $('#qkH').value, $('#qkT')?.value || ''); if (k === 'cloud' && !s.h) { $('#qkE').textContent = 'Write a question first.'; return; } const p = slideProblem(s); if (p) { $('#qkE').textContent = `It ${p}.`; return; } if (k === 'bingo') s.w = shuffled(s.w); d.close(); startLesson('quick', s); };
}

/* ================ LIVE LESSON: student ================ */
const bMarks = new Map();
const lesHere = () => !teacher && lesOn(live.les) && !!live.les.sl?.[0] && !curTask();
function sendPl(v){ const pl = {k: askKey(live.les), v, at: Date.now()}; myAns = {...myAns, pl}; whenLoaded(() => patch('answers/' + mid(), {pl})); }
function renderStudentLesson(){
  const l = live.les, s = l.sl[0], k = askKey(l), mine = myAns.pl?.k === k ? myAns.pl.v : undefined, res = live.res?.k === k ? live.res.c : null;
  const key = ['les', k, l.st, s.k === 'cloud' ? '' : mine, JSON.stringify(res)].join('|'); if (stuDrawn === key && $('#sles')) return; const same = String(stuDrawn).startsWith(`les|${k}|${l.st}|`); stuDrawn = key;
  const typed = $('#wci')?.value || '', foc = document.activeElement?.id === 'wci'; let cardH = '';
  if (s.k === 'bingo') { const c = card(s.w, mid() + l.t), on = bMarks.get(k) || new Set(); bMarks.set(k, on); cardH = `<div class="bcard">${c.map(w => `<button type="button" class="bc ${on.has(w) ? 'on' : ''}" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>${mine === 'BINGO' ? `<div class="bwin">${face('proud', 84)}<b>Bingo!</b></div>` : ''}`; }
  const inner = s.k === 'game' ? `<div class="slide s-task">${face('wow', 100)}<h2>Get ready to play!</h2><p>The game opens here in a moment.</p></div>` : s.k === 'task' ? `<div class="slide s-task"><h2>Exercise</h2><p>Wait for your teacher.</p></div>` : slideHTML(s, {st: l.st, mine: s.k === 'cloud' || s.k === 'bingo' ? mine : mine === undefined ? undefined : Number(mine), res, pic: picHTML, card: cardH});
  root.innerHTML = `<main><div id="vc"></div><div id="sles" class="${same ? 'still' : ''}"><div class="tprog"><span class="prog"><b style="width:${(l.i + 1) / l.n * 100}%"></b></span><span class="tpn">${l.i + 1} of ${l.n}</span></div>${inner}${['check','poll'].includes(s.k) && mine !== undefined && !(s.k === 'check' && l.st >= 1) ? '<p class="hint mid1">Answer sent. You can still change it.</p>' : ''}</div><div class="rbar" role="group" aria-label="React">${REACT.map(e => `<button type="button" data-re="${e}" aria-label="${e === '✋' ? 'I have a question' : e}">${e}</button>`).join('')}</div></main>`; drawCall();
  root.querySelectorAll('#sles .pob').forEach(b => b.onclick = () => { sfx('pop'); sendPl(Number(b.dataset.v)); renderStudentLesson(); });
  const wf = $('#wcf'); if (wf) { const i = $('#wci'); i.value = typed; if (foc) i.focus(); wf.onsubmit = e => { e.preventDefault(); const w = i.value.replace(/\|/g, '').trim().slice(0, 24); if (!w) return; i.value = ''; const all = [...new Set([...(mine ? String(myAns.pl.v).split('|') : []), w])].slice(-5); sendPl(all.join('|')); sfx('pop'); i.placeholder = 'Send another word'; }; }
  root.querySelectorAll('[data-re]').forEach(b => b.onclick = () => { b.classList.remove('hopb'); void b.offsetWidth; b.classList.add('hopb'); whenLoaded(() => patch('answers/' + mid(), {re: {e: b.dataset.re, at: Date.now()}})); });
  root.querySelectorAll('.bc').forEach(b => b.onclick = () => { const on = bMarks.get(k), w = b.dataset.w; if (on.has(w)) return; if (!s.w.slice(0, l.st + 1).some(x => x.w === w)) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); sfx('no'); return; }
    on.add(w); b.classList.add('on'); sfx('ok'); const c = card(s.w, mid() + l.t); if (mine !== 'BINGO' && LINES3.some(t => t.every(i => on.has(c[i])))) { sendPl('BINGO'); practice.award(10); confetti(90); sfx('win'); renderStudentLesson(); } });
  if (s.k === 'check' && l.st >= 1 && !same && mine !== undefined) { const ok = Number(mine) === s.a; sfx(ok ? 'ok' : 'no'); if (ok) practice.award(3); }
}
/* slides of a finished lesson, to look at again */
async function renderPastLesson(id){
  root.innerHTML = skel(view()); let L = null; try { const x = await db.doc('lessons/' + id).get(); L = x.exists ? x.data() : null; } catch(e){} if (view() !== 'les-' + id) return;
  if (!L) { root.innerHTML = '<main><p>This lesson is not here any more.</p><a href="#class">← My class</a></main>'; return; }
  const sl = (L.slides || []).filter(s => !['task','game','poll','cloud','bingo'].includes(s.k)); let i = 0;
  const draw = () => { root.innerHTML = `<main class="plv"><p><a href="#class">← My class</a></p><h1>${esc(cutTitle(L.title))}</h1><div class="still">${slideHTML(sl[i], {st: 99, host: true, res: sl[i].k === 'check' ? sl[i].o.map(() => 0) : null, pic: picHTML})}</div><div class="bar"><button class="ghost" id="pB" ${i ? '' : 'disabled'}>Back</button><span class="hint grow mid1">${i + 1} of ${sl.length}</span>${i + 1 < sl.length ? '<button class="pri" id="pN">Next</button>' : '<a class="btn red" href="#practice">Practise</a>'}</div></main>`; $('#pB').onclick = () => { i--; draw(); }; $('#pN')?.addEventListener('click', () => { i++; draw(); }); }; if (sl.length) draw();
}

/* ================ TIMETABLE AND CALENDAR ================
   groups/<id>.sch = {d: week days (0 = Sunday), h: "18:00", z: the teacher's time zone, x: ["2026-12-30=" cancelled, "2026-12-31=19:00" extra or moved]} */
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function atMs(day, h, z){ const g = Date.parse(`${day}T${h}:00Z`); if (isNaN(g)) return NaN; try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(g).map(x => [x.type, x.value])); return g - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - g); } catch(e){ return Date.parse(`${day}T${h}:00`); } }
const xOf = c => Object.fromEntries((c?.x || []).map(v => v.split('=')));
/* lessons in the next n days, shown in the time zone of the person who looks */
function lessonsOf(c, n = 28, back = 0){ if (!c) return []; const x = xOf(c), out = []; for (let i = -back - 1; i <= n + 1; i++) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); const k = ymd(d), h = k in x ? x[k] : (c.d || []).includes(d.getDay()) ? c.h : ''; if (h) { const at = atMs(k, h, c.z || ZONE); if (!isNaN(at)) out.push({k, h, at}); } } return out; }
const hhmm = at => new Date(at).toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'}), dayName = at => { const d = Math.round((new Date(at).setHours(0,0,0,0) - new Date().setHours(0,0,0,0)) / 864e5); return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(at).toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long'}); };
const nextLesson = c => lessonsOf(c).find(x => x.at + 3600e3 > Date.now());
const nextHTML = () => { const n = nextLesson(live.sch); return n ? `<a class="nxl" href="#calendar">${ic('calendar-check', 26)}<span><b>Next lesson: ${esc(dayName(n.at))}, ${esc(hhmm(n.at))}</b><small>See the calendar</small></span></a>` : ''; };
function saveSch(gid, f){ const g = groups.get(gid); if (!g) return; const n = {...g, sch: f({d: [], h: '18:00', x: [], ...g.sch, z: g.sch?.z || ZONE})}; if (!n.sch.d.length && !n.sch.x.length) delete n.sch; else n.sch.x = n.sch.x.filter(v => v.slice(0, 10) >= ymd(new Date(Date.now() - 7 * 864e5))); groups.set(gid, n); write('groups/' + gid, n); sharePath(); renderCalendar(); }
const setX = (c, day, h) => ({...c, x: [...(c.x || []).filter(v => !v.startsWith(day + '=')), ...(h === null ? [] : [day + '=' + h])]});
function renderCalendar(){
  if (view() !== 'calendar') return; const ev = new Map(), add = (k, x) => ev.set(k, [...(ev.get(k) || []), x]);
  if (teacher) { for (const [id, g] of groups) for (const l of lessonsOf(g.sch, 34, 7)) add(ymd(new Date(l.at)), {at: l.at, g: id, k: l.k, t: g.name}); for (const h of homework.values()) if (h.due) add(h.due, {hw: h.id, t: h.title}); }
  else { for (const l of lessonsOf(live.sch, 34, 7)) add(ymd(new Date(l.at)), {at: l.at, t: 'Lesson'}); for (const h of stuHw.values()) if (h.due) add(h.due, {hw: h.id, t: h.title}); }
  const st = new Date(); st.setHours(12, 0, 0, 0); st.setDate(st.getDate() - (st.getDay() + 6) % 7); const today = ymd(new Date()); let cells = '';
  for (let i = 0; i < 28; i++) { const d = new Date(st); d.setDate(d.getDate() + i); const k = ymd(d), l = (ev.get(k) || []).sort((a, b) => (a.at || 9e15) - (b.at || 9e15));
    cells += `<div class="cday ${k === today ? 'now' : k < today ? 'past' : ''} ${l.length ? '' : 'empty'}" ${teacher && k >= today ? `data-day="${k}"` : ''}><span class="cdn"><b>${d.getDate()}</b><small>${d.toLocaleDateString(undefined, {weekday: 'short'})}${d.getDate() === 1 || !i ? ' · ' + d.toLocaleDateString(undefined, {month: 'short'}) : ''}</small></span>${l.map(e => e.hw ? `<a class="cev h" href="#hw-${esc(e.hw)}">${ic('clipboard-list', 15)} <span>${esc(e.t)}</span></a>` : `<${teacher && k >= today ? `button type="button" data-ev="${esc(e.g)}|${e.k}|${e.at}"` : 'span'} class="cev"><b>${hhmm(e.at)}</b> <span>${esc(e.t)}</span></${teacher && k >= today ? 'button' : 'span'}>`).join('')}${teacher && k >= today ? `<button type="button" class="cadd" data-add-day="${k}" aria-label="Add a lesson on ${k}">+</button>` : ''}</div>`; }
  root.innerHTML = `<main class="calp">${teacher ? '' : '<p><a href="#class">← My class</a></p>'}<div class="bar"><h1 class="grow">Calendar</h1>${teacher ? '<button class="pri" id="cAdd">Add a lesson</button>' : ''}</div>
    ${teacher ? `<section class="wk"><h2>Weekly lessons</h2><p class="hint">Choose the days and the time. Students see their next lesson on their class page, in their own time zone.</p>${groupList().map(([id, g]) => `<div class="wkr" data-wk="${esc(id)}"><b>${esc(g.name)}</b><span>${DAYS.map((n, i) => { const v = (i + 1) % 7, on = (g.sch?.d || []).includes(v); return `<button type="button" class="wd" data-d="${v}" aria-pressed="${on}">${n}</button>`; }).join('')}</span><input type="time" value="${esc(g.sch?.h || '18:00')}" aria-label="Time for ${esc(g.name)}"></div>`).join('')}</section>` : ''}
    ${[...ev.keys()].length ? '' : `<p class="hint">${teacher ? '' : 'No lessons or homework dates yet.'}</p>`}<div class="cal">${cells}</div></main>`;
  if (!teacher) return;
  root.querySelectorAll('.wkr').forEach(r => { const id = r.dataset.wk; r.querySelectorAll('.wd').forEach(b => b.onclick = () => { const v = Number(b.dataset.d); saveSch(id, c => ({...c, d: c.d.includes(v) ? c.d.filter(x => x !== v) : [...c.d, v].sort()})); }); r.querySelector('input').onchange = e => { if (e.target.value) saveSch(id, c => ({...c, h: e.target.value})); }; });
  const addDlg = day => { const d = dialog(`<h2>Add a lesson</h2><form class="set" id="caF"><div><label for="caG">Group</label><select id="caG">${groupList().map(([id, g]) => `<option value="${esc(id)}" ${id === curGroup ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div><div class="two e"><div><label for="caD">Day</label><input id="caD" type="date" value="${day || today}" min="${today}" required></div><div><label for="caH">Time</label><input id="caH" type="time" value="18:00" required></div></div><button class="pri" type="submit">Add</button></form>`); d.querySelector('#caF').onsubmit = e => { e.preventDefault(); const g = $('#caG').value, k = $('#caD').value, h = $('#caH').value; d.close(); saveSch(g, c => setX(c, k, h)); }; };
  $('#cAdd').onclick = () => addDlg(); root.querySelectorAll('[data-add-day]').forEach(b => b.onclick = () => addDlg(b.dataset.addDay));
  root.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => { const [g, k, at] = b.dataset.ev.split('|'), d = dialog(`<h2>${esc(gName(g))}</h2><p>${esc(dayName(Number(at)))}, ${hhmm(Number(at))}</p><form class="set" id="cmF"><div><label for="cmH">New time</label><input id="cmH" type="time" value="${esc(xOf(groups.get(g)?.sch)[k] || groups.get(g)?.sch?.h || '18:00')}"></div><div class="bar"><button class="pri" type="submit">Change the time</button><button class="ghost" type="button" id="cmX">Cancel this lesson</button></div></form>`);
    d.querySelector('#cmF').onsubmit = e => { e.preventDefault(); const h = $('#cmH').value; d.close(); saveSch(g, c => setX(c, k, h)); }; d.querySelector('#cmX').onclick = () => { d.close(); saveSch(g, c => setX(c, k, (c.d || []).includes(new Date(k + 'T12:00').getDay()) ? '' : null)); say('Lesson cancelled.', 2500); }; });
}

/* ================ QUESTIONS MOST STUDENTS GOT WRONG ================ */
function classMistakes(gid){
  const m = new Map(); for (const [id, s] of students) if (s.group === gid) for (const r of stuStats(id).rows) (r.t?.qs || []).forEach((q, i) => { if (q.t === 'write' || r.g.m?.[i] === undefined) return; const k = r.t.id + ':' + i, x = m.get(k) || {q, title: r.title, w: 0, n: 0, at: 0}; x.n++; if (r.g.m[i] < pts(q)) x.w++; x.at = Math.max(x.at, r.at || 0); m.set(k, x); });
  return [...m.values()].filter(x => x.w).sort((a, b) => b.w - a.w || b.w / b.n - a.w / a.n || b.at - a.at).slice(0, 12);
}
const qLine = q => q.t === 'listen' ? 'Listening: ' + showAns(q) : q.t === 'order' ? 'Word order: ' + showAns(q) : q.t === 'fix' ? 'Find the mistake: ' + q.s : KINDS[q.t] ? `${q.p} (${showAns(q)})` : q.p;
const mistakesHTML = gid => { const l = classMistakes(gid); return l.length ? `<section class="cmis"><h2>Go over these with the class</h2><p class="hint">The questions most students got wrong. Choose some and make a review task.</p><ul>${l.map((x, i) => `<li><label class="chk"><input type="checkbox" value="${i}" ${i < 8 ? 'checked' : ''}><span class="grow">${esc(qLine(x.q))} <b>${esc(KINDS[x.q.t] || ['listen','order'].includes(x.q.t) ? '' : showAns(x.q))}</b><small>${esc(x.title)}</small></span><span class="wrn">${x.w} of ${x.n} wrong</span></label></li>`).join('')}</ul><button class="pri" id="cmGo">Make a review task</button></section>` : ''; };
function reviewTask(list, who){ openEditor({id: uid(), title: `Review · ${who ? who + ' · ' : ''}${new Date().toLocaleDateString(undefined, {day: 'numeric', month: 'short'})}`, ins: 'Try these questions again.', level: groups.get(curGroup)?.level || '', qs: structuredClone(list)}); }

/* ================ PROGRESS PAGE FOR PARENTS ================
   share/<code> is a small copy of the report; only someone with the link can open it. settings/shares remembers the codes. */
let shares = {}, shHash = {}, shT = null;
function parentData(id){
  const x = stuStats(id), g = groups.get(x.s.group) || {}, last = [...x.rows].reverse().find(r => r.g.c);
  return {name: x.name, group: g.name || '', lv: g.level || '', avg: x.avg, hwIn: x.hwIn, hwAll: x.hwAll, week: x.week, streak: x.streak, xp: x.p.xp || 0, bd: Object.keys(x.p.bd || {}), rows: x.rows.slice(-12).map(r => ({t: r.title, s: r.g.score || 0, m: r.g.max || 0, at: r.at || 0, k: r.kind})), work: wrongList(x).slice(0, 5).map(m => ({q: (KINDS[m.q.t]?.rows ? m.q.p : qLine(m.q)).slice(0, 160), k: String(m.k).slice(0, 80)})), c: last ? last.g.c : '', sch: g.sch || null, path: (p => p ? {c: p.c, d: p.i.filter(y => y.d).length, n: p.i.length} : null)(pathOf(x.s.group))};
}
function refreshShares(){ if (!teacher) return; clearTimeout(shT); shT = setTimeout(() => { if (!rawTasks || !keysIn) return; for (const [id, c] of Object.entries(shares)) { if (!c || !students.has(id)) continue; const d = parentData(id), j = JSON.stringify(d); if (shHash[id] === j) continue; shHash[id] = j; db.doc('share/' + c).set({...d, upd: Date.now()}).catch(e => console.warn('share', e)); } }, 4000); }
const parentURL = c => siteURL() + '#parent-' + c;
async function parentDialog(id){
  let c = shares[id]; const nm = students.get(id)?.name || 'this student';
  if (!c) { if (await ask(`Make a page for ${nm}'s parents?`, 'It shows marks, homework, practice, badges and what to work on. Only someone with the link can open it. Ask the family first. You can stop sharing at any time.', ['Make the page', 'Cancel']) !== 0) return; c = secret(); shares = {...shares, [id]: c}; try { await db.doc('share/' + c).set({...parentData(id), upd: Date.now()}); await db.doc('settings/shares').set(shares); } catch(e){ delete shares[id]; say('The page was not made: ' + e.message, 5000); return; } }
  const d = dialog(`<h2>Page for ${esc(nm)}'s parents</h2><p>It updates by itself when you return marks and your website is open.</p><p class="lnk">${esc(parentURL(c))}</p><div class="bar"><button class="pri" id="pdC">Copy the link</button><a class="btn line" target="_blank" href="${esc(parentURL(c))}">Look at it</a><button class="ghost" id="pdX">Stop sharing</button></div>`);
  d.querySelector('#pdC').onclick = () => { d.close(); copyText(parentURL(c), 'Link copied.'); }; d.querySelector('#pdX').onclick = async () => { d.close(); await stopShare(id); say('The link does not work any more.', 4000); };
}
async function stopShare(id){ const c = shares[id]; if (!c) return; shares = Object.fromEntries(Object.entries(shares).filter(([k]) => k !== id)); delete shHash[id]; try { await db.doc('share/' + c).delete(); await db.doc('settings/shares').set(shares); } catch(e){ say('Could not stop sharing: ' + e.message, 5000); } }
async function renderParent(c){
  if (!$('#parp')) root.innerHTML = skel(view()); let d = null; try { const x = await db.doc('share/' + c).get(); d = x.exists ? x.data() : null; } catch(e){ root.innerHTML = '<main><h1>The page did not open</h1><p>Check your internet and open the link again.</p></main>'; return; } if (view() !== 'parent-' + c) return;
  if (!d) { root.innerHTML = '<main><h1>This page is closed</h1><p class="lead">The teacher stopped sharing it, or the link is not complete. Ask the teacher for a new link.</p></main>'; return; }
  const n = nextLesson(d.sch), m = d.avg === null || d.avg === undefined ? 'hi' : moodFor(d.avg / 100);
  const two = (e, ru) => `${e}<small lang="ru">${ru}</small>`, day = (t, o) => new Date(t).toLocaleDateString(undefined, o);
  root.innerHTML = `<main class="rep" id="parp"><div class="bhead">${face(m, 104)}<div class="grow"><h1>${esc(d.name)}'s progress</h1><p class="lead">${esc(d.group)}${d.lv ? ` · English level ${esc(d.lv)}` : ''} · updated ${esc(day(d.upd, {day: 'numeric', month: 'long'}))}</p><p class="hint" lang="ru">Успехи ученика: оценки, домашние задания и что повторить.</p></div></div>
    <div class="nums two2"><div><b>${d.avg ?? '–'}${d.avg === null || d.avg === undefined ? '' : '%'}</b><span>${two('average mark', 'средняя оценка')}</span></div><div><b>${d.hwAll ? `${d.hwIn}/${d.hwAll}` : '–'}</b><span>${two('homework handed in', 'сдано домашних заданий')}</span></div><div><b>${d.week}</b><span>${two('practice points this week', 'баллы за практику на этой неделе')}</span></div><div><b>${d.path ? `${d.path.d}/${d.path.n}` : d.streak}</b><span>${d.path ? two('lessons done', 'пройдено уроков') : two('days in a row', 'дней подряд')}</span></div></div>
    ${n ? `<p class="nxl">${ic('calendar-check', 26)}<span><b>Next lesson: ${esc(dayName(n.at))}, ${esc(hhmm(n.at))}</b><br><small lang="ru">Следующий урок: ${esc(new Date(n.at).toLocaleDateString('ru', {weekday: 'long', day: 'numeric', month: 'long'}))}, ${esc(hhmm(n.at))}</small></span></p>` : ''}
    ${d.c ? `<h2>${two('From the teacher', 'Комментарий учителя')}</h2><p class="tcm">${esc(d.c)}</p>` : ''}
    <h2>${two('Latest marks', 'Последние оценки')}</h2>${d.rows.length ? `<div class="mrows">${[...d.rows].reverse().map(r => `<div class="mr"><span class="mt1">${esc(r.t)}<small>${esc(r.k)}${r.at ? ' · ' + day(r.at, {day: 'numeric', month: 'short'}) : ''}</small></span><span class="prog"><b style="width:${pct(r.s, r.m) || 0}%"></b></span><b>${esc(r.s)}/${esc(r.m)}</b></div>`).join('')}</div>` : `<p class="hint">No marks yet. <span lang="ru">Оценок пока нет.</span></p>`}
    ${d.work.length ? `<h2>${two('To practise at home', 'Что повторить дома')}</h2><ul class="wrongs">${d.work.map(w => `<li><span>${esc(w.q)}</span><span><b>${esc(w.k)}</b></span></li>`).join('')}</ul>` : ''}
    ${d.bd.length ? `<h2>${two('Badges', 'Награды')}</h2><p class="bds">${BADGES.filter(b => d.bd.includes(b.id)).map(b => `<span class="med" title="${esc(b.name)}">${b.e}</span>`).join('')}</p>` : ''}
    ${!d.t && tgUser() ? `<p class="ptg">${tgLink('Message the teacher', '', `Hello! I'm writing about ${d.name}'s English lessons.`)}<small lang="ru">Написать учителю в Telegram</small></p>` : ''}
    <p class="hint">This page is private. Please don't share the link. <a href="#privacy">What this website saves</a><br><span lang="ru">Это личная страница. Пожалуйста, никому не отправляйте ссылку.</span></p></main>`;
}

const blankQ = q => !q.p.trim() && !(q.o||[]).some(Boolean) && !q.k || (['order','listen'].includes(q.t) && !q.k) || (KINDS[q.t] && !(q.o || []).length && !q.s);
/* answers are stored by question number, so adding, removing or moving questions after students answered would mix them up */
function moved(a, b){
  if (!a) return false; if (a.length !== b.length) return true; const rows = q => ['match','sort','label'].includes(q.t) ? JSON.stringify((q.o || []).map(x => x.l ?? x.w ?? x.x)) : '';
  if (a.some((q, i) => rows(q) !== rows(b[i]))) return true;
  return a.some((q, i) => q.t !== b[i].t || (q.p !== b[i].p && b.some((x, j) => j !== i && x.p === q.p)) || (q.t === 'mc' && ((q.o || []).length !== (b[i].o || []).length || (q.o || []).some((o, j) => o !== b[i].o[j] && b[i].o.includes(o)))));
}
const askMoved = n => ask('Students have already answered', `${n} student${n === 1 ? ' has' : 's have'} answers here. You moved, added or removed something, so their answers would sit next to the wrong questions.`, ['Save as a new copy', 'Change it anyway']);
const hold = (k, v) => { try { v ? sessionStorage.setItem(k, JSON.stringify(v)) : sessionStorage.removeItem(k); } catch(e){} }, held = k => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch(e){ return null; } };
/* unfinished work of the teacher comes back after a refresh */
function drafts(){ editing = held('draft'); lesEd = editing ? null : held('draftL'); hwEditing = held('draftH'); const l = [editing && 'task', lesEd && 'lesson', hwEditing && 'homework'].filter(Boolean); if (l.length) say(`Your unfinished ${l.join(' and ')} is still here. Open ${editing || lesEd ? 'Course' : 'Homework'} to go on.`, 7000); }
function openEditor(t){ lesEd = null; hold('draftL'); if (view() !== 'tasks') { editing = t; location.hash = 'tasks'; return; } editing = t; drawEditor(); $('#edWrap')?.scrollIntoView({behavior:'smooth', block:'start'}); }
function snapshotEditor(){
  const ed = $('#ed'); if (!ed || !editing) return;
  editing.title = $('#eT').value; editing.ins = $('#eI').value; editing.level = $('#eL').value; editing.course = $('#eC').value.trim(); editing.unit = cleanUnit($('#eU').value); editing.lesson = $('#eN').value === '' ? null : Number($('#eN').value); editing.text = $('#eTx').value;
  editing.qs = parseQs($('#qs'));
  try { sessionStorage.setItem('draft', JSON.stringify(editing)); } catch(e){}
}
function drawEditor(){
  const w = $('#edWrap'); if (!w || !editing) return;
  const t = editing;
  w.innerHTML = `<form class="ed" id="ed">
    <h2 style="font-size:26px">${tasks.has(t.id) ? 'Edit task' : 'New task'}</h2>
    <div><label for="eT">Title</label><input id="eT" value="${esc(t.title)}" placeholder="e.g. Past simple: irregular verbs"></div>
    <div class="meta"><div><label for="eI">Instructions for students</label><input id="eI" value="${esc(t.ins)}" placeholder="e.g. Choose the correct form."></div>
    <div><label for="eL">Level (optional)</label><input id="eL" value="${esc(t.level)}" placeholder="A2"></div></div>
    <div class="meta"><div><label for="eC">Course (optional)</label><input id="eC" list="eCs" value="${esc(t.course ?? courseOf(t))}" placeholder="e.g. think4"><datalist id="eCs">${courseIds().map(c => `<option value="${esc(c)}">${esc(cName(c))}</option>`).join('')}</datalist></div><div class="two e2"><div><label for="eU">Unit (optional)</label><input id="eU" value="${esc(t.unit || '')}" placeholder="3"></div><div><label for="eN">Lesson number</label><input id="eN" type="number" min="1" value="${esc(t.lesson ?? '')}"></div></div></div>
    <div><label for="eTx">Reading text (optional, shown in its own box above the questions)</label><textarea id="eTx" rows="5" placeholder="Paste a story or text here, if the questions are about a reading.">${esc(t.text||'')}</textarea></div>
    ${pasteHTML(t.level)}
    <div id="qs" style="display:grid;gap:12px">${(t.qs||[]).map((q,i) => qEditor(q,i)).join('')}</div>
    ${ADDQ}
    <div class="bar"><button class="pri" type="submit">Save task</button><button class="red" type="button" id="eSP">Save and send to class</button><button class="ghost" type="button" id="eX">Cancel</button><span class="hint" id="eMsg"></span></div>
  </form>`;
  const ed = $('#ed');
  ed.addEventListener('input', snapshotEditor);
  bindPaste(ed, r => { snapshotEditor(); if (r.title && !editing.title.trim()) editing.title = r.title; if ($('#psL').value && !editing.level) editing.level = $('#psL').value; editing.qs = [...editing.qs.filter(q => !blankQ(q)), ...r.qs]; drawEditor(); snapshotEditor(); });
  ed.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { snapshotEditor(); const ty = b.dataset.add; editing.qs.push(NEWQ[ty]()); drawEditor(); $('#qs').lastElementChild?.querySelector('.qp')?.focus(); });
  ed.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { snapshotEditor(); editing.qs.splice(Number(b.dataset.rm), 1); drawEditor(); });
  ed.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { snapshotEditor(); const i = Number(b.dataset.up); if (i > 0) { [editing.qs[i-1], editing.qs[i]] = [editing.qs[i], editing.qs[i-1]]; drawEditor(); } });
  ed.querySelectorAll('.qt').forEach(s => s.onchange = () => { snapshotEditor(); const q = editing.qs[Number(s.dataset.i)]; if (q.t === 'mc' && !(q.o || []).length) { q.o = ['','','']; q.k = 0; } drawEditor(); });
  const save = async push => {
    snapshotEditor();
    const t = editing;
    if (!t.title.trim()) { $('#eMsg').textContent = 'Give the task a title.'; $('#eT').focus(); return; }
    if (!t.qs.length) { $('#eMsg').textContent = 'Add at least one question.'; return; }
    const bad = qProblem(t.qs); if (bad) { $('#eMsg').textContent = bad; return; }
    const d = {...(t.lesson != null ? {lesson: t.lesson} : {}), ...(t.src ? {src: t.src} : {}), course: t.course || '', ...(t.unit ? {unit: t.unit} : {}), id: t.id, title: t.title.trim(), ins: t.ins.trim(), text: (t.text||'').trim(), level: t.level.trim(), qs: t.qs, created: t.created || Date.now(), updated: Date.now()};
    const n = [...answers.values()].filter(a => a.tasks?.[t.id]?.a?.length).length;
    if (n && moved(tasks.get(t.id)?.qs, d.qs)) { const r = await askMoved(n); if (r === null) return; if (r === 0) { d.id = uid(); d.title += ' (new)'; d.created = Date.now(); delete d.lesson; } }
    const oldQs = tasks.get(d.id)?.qs; write('tasks/' + d.id, d); tasks.set(d.id, d);
    editing = null; gcPics(oldQs); try { sessionStorage.removeItem('draft'); } catch(e){}
    renderTasks(); if (push) sendTask(d.id);
  };
  ed.onsubmit = e => { e.preventDefault(); save(false); };
  $('#eSP').onclick = () => save(true);
  $('#eX').onclick = () => { const q = editing.qs; editing = null; gcPics(q); try { sessionStorage.removeItem('draft'); } catch(e){} w.innerHTML = ''; };
}
function qEditor(q, i){
  const body = KINDS[q.t] ? KINDS[q.t].editor(q, i) : q.t === 'mc'
    ? `<div><label for="o${i}">Options, one on each line. Put * before the right one</label><textarea class="qo" id="o${i}" rows="4" placeholder="*went&#10;goed&#10;gone">${esc((q.o||[]).map((o,j) => (j===Number(q.k)?'*':'') + o).join('\n'))}</textarea></div>`
    : q.t === 'gap'
    ? `<div><label for="k${i}">Correct answer. Separate other accepted answers with /</label><input class="qk" id="k${i}" value="${esc(q.k)}" placeholder="went / had gone"></div>`
    : q.t === 'order' || q.t === 'listen'
    ? `<div><label for="k${i}">${q.t === 'order' ? 'The correct sentence. Students get its words mixed up' : 'The sentence the website reads aloud. Students write it'}</label><input class="qk" id="k${i}" value="${esc(q.k)}" placeholder="I usually get up at seven."></div>`
    : `<p class="hint" style="margin:0">Students write freely; you give the points when marking.</p>`;
  return `<div class="qe" ${q.img ? `data-img="${esc(JSON.stringify(q.img))}"` : ''}><div class="top"><b>Q${i+1}</b><select class="qt" data-i="${i}" aria-label="Question type">${Object.entries(TYPES).map(([k,v]) => `<option value="${k}" ${q.t===k?'selected':''}>${v}</option>`).join('')}</select>
    <span style="margin-left:auto"></span><button type="button" class="ghost" data-up="${i}" aria-label="Move question up" ${i?'':'disabled'}>↑</button><button type="button" class="ghost" data-rm="${i}">Remove</button></div>
    <div class="two"><div><label for="p${i}">${q.t==='gap' ? 'Sentence. Type ___ where the gap goes' : 'Question'}</label><textarea class="qp" id="p${i}" rows="2">${esc(q.p)}</textarea></div>
    <div><label for="pt${i}">Points</label><input class="qpts" id="pt${i}" type="number" min="0.5" step="0.5" value="${esc(pts(q))}"></div></div>
    ${picBox(q)}
    ${body}</div>`;
}

/* ================ TEACHER: DELETE A STUDENT'S DATA ================ */
let aliases = new Map(); // second devices: their sign-up points to the student's first one
const got = {}; // which lists have really arrived from the server
/* every document about one person: ids = their device ids, pid = their personal code id */
function recordsOf(ids, pid){
  const own = new Set(ids), docs = [], who = pid ? new Set([...own, pid]) : own;
  own.forEach(u => { if (students.has(u)) docs.push('students/' + u); if (students.get(u)?.bk) docs.push('back/' + students.get(u).bk); });
  for (const [u, x] of aliases) if (own.has(x.as)) docs.push('students/' + u);
  own.forEach(u => { if (answers.has(u)) docs.push('answers/' + u); if (grades.has(u)) docs.push('grades/' + u); if (reviews.has(u)) docs.push('reviews/' + u); });
  for (const [k, d] of gameAns) if (own.has(d.owner)) docs.push('gameans/' + k);
  for (const [k, d] of hwSubs) if (who.has(d.owner)) docs.push('hwsubs/' + k);
  for (const k of hwGrades.keys()) if (who.has(k.slice(k.lastIndexOf('__') + 2))) docs.push('hwgrades/' + k);
  if (pid && profiles.has(pid)) { const p = profiles.get(pid); if (p.code) docs.push('codes/' + p.code); docs.push('profiles/' + pid);
    const g = groups.get(p.group); if (g?.solo && ![...students].some(([u, x]) => x.group === p.group && !own.has(u)) && ![...profiles].some(([k, x]) => k !== pid && x.group === p.group)) { if (g.code) docs.push('codes/' + g.code); docs.push('live/' + p.group, 'game/' + p.group, 'groups/' + p.group); } }
  return docs;
}
async function erase(ids, pid, name){
  let bad = 0; const del = async p => { try { await db.doc(p).delete(); } catch(e){ bad++; } };
  const docs = recordsOf(ids, pid), own = new Set(ids);
  // the sign-up record goes first, so nothing new can be saved while the rest is deleted
  for (const p of docs.filter(p => p.startsWith('students/'))) await del(p);
  await Promise.all(docs.filter(p => !p.startsWith('students/')).map(del));
  // names left in saved games and homework lists
  for (const [k, g] of games) {
    if (docs.includes('game/' + k) || !ids.some(u => g.roster?.[u] || g.scores?.[u] || (g.teams && u in g.teams)) && !(name && (g.top || []).some(t => t.name === name))) continue;
    if (!g.state || ['off','final'].includes(g.state)) { await del('game/' + k); continue; }
    const drop = o => Object.fromEntries(Object.entries(o || {}).filter(([u]) => !own.has(u)));
    try { await db.doc('game/' + k).set({...g, roster: drop(g.roster), scores: drop(g.scores), teams: drop(g.teams), top: (g.top || []).filter(t => t.name !== name)}); } catch(e){ bad++; }
  }
  if (pid) for (const [k, h] of homework) if ((h.pids || []).includes(pid)) { try { await db.doc('homework/' + k).set({...h, pids: h.pids.filter(x => x !== pid)}); } catch(e){ bad++; } }
  if (name) try { for (const k of Object.keys(localStorage)) if (k.startsWith('names:')) localStorage.setItem(k, localStorage.getItem(k).split('\n').filter(n => n.trim() !== name).join('\n')); } catch(e){}
  return bad;
}
async function deleteStudent(id){
  const s = students.get(id); if (!s) return;
  if (!got.students || !got.profiles) { say('Still loading. Try again in a moment.', 4000); return; }
  const r = await ask(`Remove ${s.name}?`, 'You can take them out of the class and keep their work, or delete everything saved about them: name, answers, marks, homework, practice, game scores, personal code and review. Deleting cannot be undone.', ['Remove, keep their work', 'Delete everything', 'Cancel']);
  if (r === 0) { try { for (const [u, x] of aliases) if (x.as === id) await db.doc('students/' + u).delete(); if (s.bk) await db.doc('back/' + s.bk).delete(); await stopShare(id); await db.doc('students/' + id).delete(); say(`${s.name} was removed. Their old work is under "Students who left".`, 6000); if (view().startsWith('st-')) location.hash = 'students'; else renderStudents(); } catch(e){ say('Could not remove: ' + e.message); } return; }
  if (r !== 1) return;
  const ids = s.pid ? [...students].filter(([, x]) => x.pid === s.pid).map(([u]) => u) : [id];
  const twins = [...students].filter(([u, x]) => !ids.includes(u) && x.group === s.group && norm(x.name) === norm(s.name)).length;
  const y = await ask(`Delete everything about ${s.name}?`, 'This cannot be undone.' + (twins ? ` Another entry with the same name stays in the class. If it is the same student on a second device, delete that one too.` : ''), ['Keep', 'Delete for ever']);
  if (y !== 1) return;
  say('Deleting…'); for (const u of ids) await stopShare(u); const bad = await erase(ids, s.pid, s.name);
  say(bad ? `${bad} item${bad === 1 ? '' : 's'} could not be deleted. Check your internet, then look under "Students who left".` : `Everything saved about ${s.name} was deleted.`, 7000);
  if (view().startsWith('st-')) location.hash = 'students'; else renderStudents();
}
/* work that belongs to nobody in the class any more */
function leftovers(){
  if (!got.students || !got.profiles) return [];
  const pids = new Set([...profiles.keys(), ...[...students.values()].map(s => s.pid).filter(Boolean)]), m = new Map();
  const add = (o, name, t) => { if (!o || students.has(o) || pids.has(o)) return; const x = m.get(o) || {name: '', t: 0}; m.set(o, {name: x.name || name || '', t: Math.max(x.t, t || 0)}); };
  for (const [u, d] of answers) add(u, '', d.seen);
  for (const u of grades.keys()) add(u);
  for (const d of hwSubs.values()) add(d.owner, d.name, d.updated);
  for (const k of hwGrades.keys()) add(k.slice(k.lastIndexOf('__') + 2));
  for (const d of gameAns.values()) add(d.owner, d.name);
  return [...m].map(([id, x]) => ({id, ...x, name: x.name || reviews.get(id)?.name || ''})).sort((a, b) => b.t - a.t);
}
const leftHTML = () => { const l = leftovers(); return l.length ? `<details class="allm" id="left"><summary>Students who left (${l.length})</summary><p class="hint">These people are no longer in a class, but their answers or marks are still saved. Delete them when you don't need them.</p><ul class="leftl">${l.map(x => `<li><span><b>${esc(x.name || 'Name not saved')}</b>${x.t ? `<br><span class="hint">Last here ${ago(x.t)}</span>` : ''}</span><button class="ghost sm" data-left="${esc(x.id)}">Delete</button></li>`).join('')}</ul>${l.length > 1 ? '<button class="ghost" id="leftAll">Delete all of these</button>' : ''}</details>` : ''; };
function bindLeft(){
  const go = async (list, title) => {
    if (await ask(title, 'Their answers, marks, homework, game scores and any review they wrote will be deleted. This cannot be undone.', ['Keep', 'Delete for ever']) !== 1) return;
    const now = new Set(leftovers().map(x => x.id)); let bad = 0; say('Deleting…'); // checked again: someone may have come back
    for (const x of list) if (now.has(x.id)) bad += await erase([x.id], null, x.name);
    say(bad ? `${bad} item${bad === 1 ? '' : 's'} could not be deleted. Check your internet and try again.` : 'Deleted.', 5000); renderStudents();
  };
  root.querySelectorAll('[data-left]').forEach(b => b.onclick = () => { const x = leftovers().find(x => x.id === b.dataset.left); if (x) go([x], `Delete everything about ${x.name || 'this student'}?`); });
  $('#leftAll')?.addEventListener('click', () => { const l = leftovers(); go(l, `Delete the data of ${l.length} students who left?`); });
}
/* ================ TEACHER: STUDENTS & MARKS ================ */
function renderStudents(){
  if (view() !== 'students') return;
  const studs = [...students.entries()].filter(([,s]) => s.group === curGroup).sort((a,b) => (a[1].name||'').localeCompare(b[1].name||''));
  const graded = [...tasks.values()].filter(t => studs.some(([id]) => (grades.get(id)?.tasks || {})[t.id])).sort((a,b) => (a.created||0) - (b.created||0));
  const hwCols = [...homework.values()].filter(h => studs.some(([id, st]) => hwGrades.has(subId(h.id, st.pid || id)))).sort((a,b) => (a.due||'').localeCompare(b.due||''));
  const st = studs.map(([id]) => stuStats(id)), allT = studs.length && (graded.length || hwCols.length);
  root.innerHTML = `<main><div class="bar"><h1 class="grow">Students</h1>${groupSelect()}<button class="ghost" id="stInv">${ic('qr-code', 18)} Invite</button></div>
  ${studs.length ? `<div class="scroll"><table class="gb"><thead><tr><th>Student</th><th>Average</th><th>Homework</th><th>Practice this week</th><th>Last here</th><th></th></tr></thead><tbody>
  ${st.map(x => `<tr><td><a href="#st-${esc(x.id)}"><b>${esc(x.name)}</b></a></td><td>${x.avg === null ? '–' : `<b class="${x.avg < 60 ? 'lowt' : ''}">${x.avg}%</b>`}</td><td>${x.hwAll ? `${x.hwIn} of ${x.hwAll}` : '–'}</td><td>${x.week ? `${x.week} points` : '–'}</td><td>${ago(x.last)}</td><td><div class="bar" style="margin:0;flex-wrap:nowrap"><a class="btn line sm" href="#st-${esc(x.id)}">Report</a><button class="ghost sm" data-rm="${esc(x.id)}">Remove</button></div></td></tr>`).join('')}
  </tbody></table></div><p class="hint">Press Remove to take a student out of the class or delete everything saved about them.</p>
  ${allT ? `<details class="allm"><summary>All marks, task by task</summary><div class="scroll"><table class="gb"><thead><tr><th>Student</th>${graded.map(t => `<th>${esc(t.title)}</th>`).join('')}${hwCols.map(h => `<th>HW: ${esc(h.title)}</th>`).join('')}</tr></thead><tbody>
  ${studs.map(([id, s]) => `<tr><td><b>${esc(s.name)}</b></td>${graded.map(t => { const g = (grades.get(id)?.tasks || {})[t.id]; return `<td class="s">${g ? esc(g.score) + '/' + esc(g.max) : ''}</td>`; }).join('')}${hwCols.map(h => { const g = hwGrades.get(subId(h.id, s.pid || id)); return `<td class="s">${g ? esc(g.score) + '/' + esc(g.max) : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><button class="ghost" id="csv">${ic('download', 18)} Download for Excel</button></details>` : ''}`
  : `<div class="empty">No students in this group yet. Press <b>Invite</b> and send them the link.</div>`}
  ${mistakesHTML(curGroup)}
  ${leftHTML()}
  ${profilesHTML()}</main>`;
  bindGroupSelect(); bindProfiles(); bindLeft(); $('#stInv').onclick = () => curGroup && inviteDialog(curGroup);
  $('#cmGo')?.addEventListener('click', () => { const l = classMistakes(curGroup), on = [...root.querySelectorAll('.cmis input:checked')].map(i => l[i.value]?.q).filter(Boolean); if (on.length) reviewTask(on, gName(curGroup)); else say('Choose at least one question.', 3000); });
  $('#csv')?.addEventListener('click', () => { const c = v => { let x = String(v ?? ''); if (/^[=+\-@]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
    const rows = [['Student', 'Average %', ...graded.map(t => t.title), ...hwCols.map(h => 'HW: ' + h.title)], ...studs.map(([id, s], i) => [s.name, st[i].avg ?? '', ...graded.map(t => { const g = (grades.get(id)?.tasks || {})[t.id]; return g ? `${g.score} of ${g.max}` : ''; }), ...hwCols.map(h => { const g = hwGrades.get(subId(h.id, s.pid || id)); return g ? `${g.score} of ${g.max}` : ''; })])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(c).join(',')).join('\r\n')], {type: 'text/csv'})); a.download = `Marks ${gName(curGroup).replace(/[^\w -]/g, '')} ${todayStr()}.csv`; a.click(); });
  root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => deleteStudent(b.dataset.rm));
}


/* ================ TEACHER: SETTINGS ================ */
let setTab = 'groups'; try { setTab = sessionStorage.getItem('stab') || setTab; } catch(e){} document.addEventListener('click', e => { const t = e.target.closest?.('[data-tabgo]'); if (t) setTab = t.dataset.tabgo; }, true);
function renderSettings(){
  if (view() !== 'settings') return;
  const act = document.activeElement;
  if (act && act.closest && act.closest('#setf, #grps, #pcodes, #tAdd') && /INPUT|TEXTAREA|SELECT/.test(act.tagName)) return;
  const s = site;
  const link = location.origin + location.pathname;
  root.innerHTML = `<main><h1>Settings</h1>
  <div class="ed" style="margin-top:0" id="grps">
    <h2 style="font-size:22px">Groups and class codes</h2>
    <p class="hint" style="margin:0">Make one group for each level or class. Each group has its own code, so a task you send only reaches that group. Students go to <b>${esc(link)}</b>, press <b>Join class</b> and type their group's code.</p>
    ${groupList().map(([id, g]) => `<div class="grow-row qe" data-g="${esc(id)}">
      <div class="meta"><div><label>Group name</label><input class="gN" maxlength="40" value="${esc(g.name)}"></div><div><label>Level</label><input class="gL" maxlength="12" value="${esc(g.level)}" placeholder="A1"></div></div>
      <div><label>Course this group follows</label><select class="gC">${courseOpts(courseFor(id))}</select></div>
      <div><label>Video call link (Telemost)</label><input class="gV" inputmode="url" autocapitalize="none" spellcheck="false" value="${esc(callURL(lives.get(id)))}" placeholder="https://telemost.yandex.ru/j/…"></div>
      <div class="bar"><span class="codebox" style="font-size:34px">${esc(g.code)}</span><span class="grow"></span>
        <button class="ghost gSave">Save</button><button class="ghost gQR">${ic('qr-code', 18)} Invite</button><button class="ghost gCopy">Copy join link</button><button class="ghost gNew">New code</button><button class="ghost gDel">Delete</button></div>
      <p class="hint" style="margin:0">Join link: ${esc(link)}?code=${esc(g.code)}#join</p>
    </div>`).join('')}
    <form class="bar" id="gAdd"><div class="grow"><label for="nN">New group name</label><input id="nN" maxlength="40" placeholder="e.g. Teens A2"></div><div style="width:110px"><label for="nL">Level</label><input id="nL" maxlength="12" placeholder="A2"></div><div style="width:190px"><label for="nC">Course</label><select id="nC">${courseOpts('')}</select></div><button class="pri" type="submit" style="align-self:end">Add group</button></form>
  </div>
  <div class="ed" id="bk"><h2 style="font-size:22px">Backup</h2>
    <p class="hint" style="margin:0">Saves your groups, students, tasks, homework, answers and marks in one file. Keep it private, because it has your students' names and work.${tid ? '' : " Other teachers' classes are not in it."}</p>
    <div class="bar"><button class="pri" id="bkS">${ic('download', 18)} Save a backup</button><button class="ghost" id="bkR">Put back missing things</button><span class="hint" id="bkM" role="status">${bkText()}</span></div></div>
  ${teachersHTML()}
  ${tid ? '' : `<form class="ed set" id="setf">
    <h2 style="font-size:22px">Your home page</h2>
    <div><label for="sN">Site name (shown at the top)</label><input id="sN" maxlength="60" value="${esc(s.name)}" placeholder="e.g. English with Ms Lee"></div>
    <div><label for="sH">Big headline</label><input id="sH" maxlength="100" value="${esc(s.headline)}" placeholder="Learn English with me, live and together."></div>
    <div><label for="sT">Short line under the headline</label><textarea id="sT" rows="2" maxlength="240">${esc(s.tagline)}</textarea></div>
    <div><label for="sAT">About section title</label><input id="sAT" maxlength="80" value="${esc(s.aboutTitle)}" placeholder="About your teacher"></div>
    <div><label for="sA">About you and your classes</label><textarea id="sA" rows="6" maxlength="2000">${esc(s.about)}</textarea></div>
    <div><label for="sOf">Lessons and prices (optional). One on each line: name | price | details</label><textarea id="sOf" rows="4" maxlength="1200" placeholder="One-to-one lesson | your price | 45 minutes online&#10;Small group | your price | up to 6 students, twice a week">${esc(s.offers)}</textarea></div>
    <div><label for="sTg">Telegram username (adds a "Message me on Telegram" button)</label><input id="sTg" maxlength="33" value="${esc(s.telegram || tgUser())}" placeholder="@yourname" autocapitalize="off" spellcheck="false"></div>
    <div><label for="sC">Other contact (optional, shown publicly)</label><input id="sC" maxlength="120" value="${esc(s.contact)}"></div>
    <div class="bar"><button class="pri" type="submit">Save home page</button><a href="#home" class="hint">See the home page</a><span class="hint" id="sMsg"></span></div>
  </form>`}
  ${tid ? `<p class="hint">Signed in as <b>${esc(myT?.name)}</b>, username ${esc(myT?.username)}.</p>` : `<div id="trv">${teacherReviewsHTML()}</div>`}</main>`;
  const T = [['groups','Groups','#grps'],['home','Home page','#setf'],['reviews','Reviews','#trv'],['teachers','Teachers','#tch'],['backup','Backup','#bk']].filter(x => $(x[2])); if (!T.some(x => x[0] === setTab)) setTab = 'groups';
  root.querySelector('h1').insertAdjacentHTML('afterend', `<div class="bar chips stabs" role="tablist">${T.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === setTab}" class="${k === setTab ? 'pri' : 'ghost'}">${n}</button>`).join('')}</div>`); T.forEach(([k,, q]) => { $(q).hidden = k !== setTab; $(q).style.marginTop = 0; });
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { setTab = b.dataset.tab; try { sessionStorage.setItem('stab', setTab); } catch(e){} renderSettings(); });
  bindTeacherReviews(); bindTeachers(); $('#bkS').onclick = saveBackup; $('#bkR').onclick = pickBackup;
  root.querySelectorAll('[data-g]').forEach(row => {
    const id = row.dataset.g, g = () => groups.get(id) || {};
    row.querySelector('.gSave').onclick = () => { const v = row.querySelector('.gV'), u = cleanCall(v.value); if (u === null) { v.focus(); say('The video call link is not a link. Copy the whole link from Telemost.', 5000); return; } if (v.value !== v.defaultValue) saveCall(id, u);
      write('groups/' + id, {...g(), name: row.querySelector('.gN').value.trim() || 'Group', level: row.querySelector('.gL').value.trim(), course: row.querySelector('.gC').value}); sharePath(); say('Group saved.', 2000); };
    row.querySelector('.gQR').onclick = () => inviteDialog(id);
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
    try { await db.doc('codes/' + code).set({group: gid}); await db.doc('groups/' + gid).set({name, level, code, course: $('#nC').value}); if (!curGroup) setGroup(gid); }
    catch(err){ say('Could not add group: ' + err.message); }
  };
  if ($('#setf')) $('#setf').onsubmit = e => {
    e.preventDefault();
    const d = {name: $('#sN').value.trim(), headline: $('#sH').value.trim(), tagline: $('#sT').value.trim(), aboutTitle: $('#sAT').value.trim(), about: $('#sA').value.trim(), offers: $('#sOf').value.trim(), contact: $('#sC').value.trim(), telegram: $('#sTg').value.trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '')};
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
  drawCall();
  if (gameActive() && !myGAReady) { stuDrawn = null; root.innerHTML = '<main><p class="hint">Loading the game…</p></main>'; return; }
  if (gameActive()) { ensureGameJoin(); if (force) stuDrawn = null; renderStudentGame(); return; }
  if (String(stuDrawn || '').startsWith('les|') && !lesHere()) stuDrawn = null;
  if (String(stuDrawn || '').split(':').length > 2 && !String(stuDrawn).startsWith('les|')) { stuDrawn = null; clearInterval(quizTimer); quizTimer = null; }
  if (lesHere()) { if (force) stuDrawn = null; return renderStudentLesson(); }
  const t = curTask();
  const key = t ? t.id + ':' + (t.updated || 0) : 'none' + JSON.stringify([live.path, live.sch, live.goal]).replace(/:/g, '');
  if (!force && stuDrawn === key && $('#stu')) { updateStudentStatus(); return; }
  stuDrawn = key;
  root.innerHTML = `<main><div id="vc"></div><div id="stu"></div></main>`; drawCall();
  drawStudentTask($('#stu'), t, {});
}
function drawStudentHome(box){
  const list = Object.keys(myGrade.tasks || {}), x = practice.summary(), todo = myHwList().filter(h => ['','w','n'].includes(hwStatus(h).k)), st = myStats(), bd = BADGES.filter(b => (myAns.pr?.bd || {})[b.id]);
  const days = myAns.pr?.days || {}, mon = new Date(); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7); const wk = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((n, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); return {n, on: (days[k] || 0) > 0, now: d.toDateString() === new Date().toDateString()}; });
  const marks = marksHTML(), many = bd.length ? bd.slice(-6).map(b => `<span class="med" title="${esc(b.name)}">${b.e}</span>`).join('') : '<span class="med off">🌱</span><span class="med off">🎯</span><span class="med off">🔥</span>';
  box.innerHTML = `<div class="shome"><div class="sb">
    <section class="ti t-hi"><button type="button" class="fbtn" id="faceB" aria-label="Say hello">${face(todo.length ? 'hi' : 'happy', 104)}</button><div class="grow"><h1>Hello, ${esc((myStudent?.name || '').split(' ')[0])}</h1>${xpHTML(st.xp)}</div></section>
    <section class="ti t-wait"><span class="dot"></span><div><b>Waiting for your teacher</b><p>When the lesson starts, your task opens here by itself.</p></div></section>
    ${oldHTML()}${nextHTML()}${pathHTML(live.path)}
    <section class="ti t-hw${todo.length ? ' has' : ''}"><div class="bar"><h2 class="grow">Homework</h2><a href="#homework">All homework</a></div>${todo.length ? `<div class="hwlist">${todo.slice(0, 4).map(hwRow).join('')}</div>` : `<p class="t-none">${face('proud', 64)}<span>Nothing to do right now.</span></p>`}</section>
    <section class="ti t-pr"><div class="pin"><div class="ring" style="--p:${Math.min(100, x.today / x.goal * 100)}"><b>${x.today}</b><small>${x.today >= x.goal ? 'points today' : `of ${x.goal} today`}</small></div><div class="grow"><h2>Practice</h2><p>${x.mistakes ? `<a href="#p-fix">Fix ${x.mistakes} mistake${x.mistakes === 1 ? '' : 's'}</a>` : 'Words and sentences at your level'}</p></div></div>
      <div class="wkd"><ul aria-label="Days you practised this week">${wk.map(d => `<li class="${d.on ? 'on' : ''}${d.now ? ' now' : ''}"><i>${d.on ? ic('check', 15) : ''}</i>${d.n[0]}<span class="sr">${d.n.slice(1)}${d.on ? ', done' : ''}</span></li>`).join('')}</ul><p>${ic('flame', 18)} <b>${x.streak}</b> day${x.streak === 1 ? '' : 's'} in a row</p></div>
      <a class="btn red" href="#p-daily">${ic('play', 18)} Start today's mix</a></section>
    <section class="ti t-bd${list.length ? '' : ' full'}"><div class="bar"><h2 class="grow">My badges</h2><span class="hint">${bd.length} of ${BADGES.length}</span></div><a href="#badges" class="bds" aria-label="All badges">${many}</a>${goalHTML()}</section>
    ${list.length ? `<section class="ti t-mk">${marks}</section>` : marks}
    </div>${ownHTML()}<p class="hint"><a href="#privacy">What this website saves about you</a></p></div>`;
  const moods = ['happy', 'proud', 'hi']; let fm = 0; $('#faceB').onclick = e => { const b = e.currentTarget; b.innerHTML = face(moods[fm++ % 3], 104); b.classList.remove('hop'); b.offsetWidth; b.classList.add('hop'); };
}
const goalHTML = () => { const g = live.goal; if (!g?.t || g.w !== weekId()) return ''; const p = Math.min(100, g.s / g.t * 100); return `<div class="cgoal">${face(p >= 100 ? 'proud' : p >= 50 ? 'happy' : 'hi', 54)}<div class="grow"><b>${p >= 100 ? 'Your class reached the goal!' : 'Class goal this week'}</b><span class="prog"><b style="width:${p}%"></b></span><span class="hint">${esc(g.s)} of ${esc(g.t)} points together</span></div></div>`; };
const weekId = () => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/* the teacher's page adds up the week for each group and shares one number */
let goalT = 0; function shareGoals(){
  if (!teacher || Date.now() - goalT < 60000 || !got.students) return; goalT = Date.now(); const w = weekId();
  for (const id of groups.keys()) { const ids = [...students].filter(([, x]) => x.group === id).map(([u]) => u); if (ids.length < 2) continue;
    const sum = ids.reduce((a, u) => a + Object.entries(answers.get(u)?.pr?.days || {}).filter(([d]) => d >= w).reduce((x, [, v]) => x + v, 0), 0), t = ids.length * 100, o = lives.get(id)?.goal;
    if (!o || o.s !== sum || o.t !== t || o.w !== w) patch('live/' + id, {goal: {s: sum, t, w}}); }
}
const showPath = () => { const p = $('.pth'), x = p?.querySelector('.x') || p?.querySelector('.d:last-of-type'); if (x) p.scrollLeft = x.offsetLeft - (p.clientWidth - x.clientWidth) / 2; };
function drawStudentTask(box, t, {preview}){
  if (!t) {
    if (!preview) { drawStudentHome(box); return showPath(); }
    box.innerHTML = `<div class="st"><div class="wait"><div class="dot"></div><h2 style="font-size:32px">Waiting for your teacher</h2><p class="hint">Your next task will appear here by itself. Keep this page open.</p></div>${preview ? '' : marksHTML()}</div>`;
    return;
  }
  flushSave();
  const mine = preview ? {} : (myAns.tasks[t.id] || {});
  const a = mine.a ? [...mine.a] : [];
  box.innerHTML = `<div class="st">
    <div class="sth"><h2>${esc(t.title)}</h2>${t.ins ? `<p style="font-size:18px;margin:10px 0 0">${esc(t.ins)}</p>` : ''}<span class="sthf" aria-hidden="true">${face('hi', 92)}</span></div>
    ${passageHTML(t)}
    <div id="res"></div>
    ${progHTML(t)}
    <form id="sf">${(t.qs||[]).map((q,i) => sqHTML(q, i, a[i])).join('')}
    <div class="bar"><button class="pri" type="submit" id="sSub">Hand in</button><span class="save" id="sSave" role="status"></span></div></form>
    ${preview ? '' : marksHTML()}</div>`;
  const f = box.querySelector('#sf'), path = () => 'answers/' + mid();
  const collect = () => (t.qs||[]).map((q,i) => {
    if (q.t === 'mc') { const c = f.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : null; }
    return f.querySelector(`#a${i}`)?.value ?? '';
  });
  const diff = changes(f, collect, t.qs, a);
  const save = status => { const {c, aq} = diff(), now = Date.now(); saveMine(t.id, c, {aq, status, updated: now, ...(status === 'submitted' ? {at: now} : {})}); };
  bindProg(box, f, collect); stepper(f, collect);
  f.addEventListener('input', () => {
    if (preview) return;
    $('#sSave').textContent = 'Saving…';
    clearTimeout(saveT); flushFn = () => { clearTimeout(saveT); save('working'); };
    saveT = setTimeout(flushSave, 700);
  });
  formKeys(f);
  f.onsubmit = async e => {
    e.preventDefault();
    if (preview) { $('#sSave').textContent = 'This is a preview, so nothing is handed in.'; return; }
    flushSave();
    const cur = myAns.tasks[t.id] || {};
    if (cur.status !== 'submitted' && !(await blanksOk(f, t.qs, collect()))) return;
    if (cur.status === 'submitted') return save('working');
    cheer1.set(path(), () => handedIn(t.id)); handTick($('#sSub')); save('submitted');
  };
  if (!preview) updateStudentStatus();
}
const progHTML = t => (t.qs||[]).length > 2 ? '<div class="tprog"><span class="prog"><b style="width:0"></b></span><span class="tpn"></span></div>' : '';
function bindProg(box, f, collect){
  const el = box.querySelector('.tprog'); if (!el) return;
  const up = () => { const a = collect(), n = a.filter(x => x !== null && x !== undefined && String(x).trim() !== '').length; el.querySelector('b').style.width = n / a.length * 100 + '%'; el.querySelector('.tpn').textContent = `${n} of ${a.length} answered`;
    const fb = box.querySelector('.sthf'), m = n === a.length ? 'proud' : n >= a.length / 2 ? 'happy' : 'hi'; if (fb && fb.dataset.m !== m) { const first = !fb.dataset.m; fb.dataset.m = m; fb.innerHTML = face(m, 92); fb.classList.toggle('hop', !first); } };
  up(); f.addEventListener('input', up); f.addEventListener('change', up);
}
/* Phones show one question at a time. "See all" is remembered. */
const oneByOne = () => { try { return innerWidth <= 700 && localStorage.getItem('allq') !== '1'; } catch(e){ return innerWidth <= 700; } };
function stepper(f, collect){
  const q = [...f.querySelectorAll('.sq')]; if (q.length < 3) return;
  const end = f.lastElementChild, nav = document.createElement('div'); nav.className = 'stepn';
  nav.innerHTML = `<div class="dqs" role="group" aria-label="Questions">${q.map((_, i) => `<button type="button" class="dq" data-q="${i}" aria-label="Question ${i + 1}">${i + 1}</button>`).join('')}</div><div class="bar"><button type="button" class="ghost" data-st="-1">Back</button><button type="button" class="pri grow" data-st="1">Next</button></div>`;
  const tog = document.createElement('button'); tog.type = 'button'; tog.className = 'lnk stept'; end.before(nav); end.after(tog);
  const pas = f.parentElement.querySelector(':scope > .passage'); let det = null;
  let i = Math.max(0, collect().findIndex(x => x === null || x === undefined || String(x).trim() === ''));
  const show = () => {
    const on = oneByOne() && !f.classList.contains('done'), a = collect();
    if (on && pas && !det) { det = document.createElement('details'); det.className = 'pas'; det.open = i === 0; det.innerHTML = '<summary>Read the text</summary>'; pas.before(det); det.append(pas); } else if (!on && det) { det.before(pas); det.remove(); det = null; }
    f.classList.toggle('step', on); q.forEach((x, n) => x.classList.toggle('now', n === i));
    nav.querySelectorAll('.dq').forEach((x, n) => { x.classList.toggle('full', a[n] !== null && a[n] !== undefined && String(a[n]).trim() !== ''); x.setAttribute('aria-current', n === i); });
    nav.querySelector('[data-st="-1"]').disabled = i === 0; nav.querySelector('[data-st="1"]').hidden = i === q.length - 1; end.hidden = on && i !== q.length - 1;
    tog.hidden = innerWidth > 700 || f.classList.contains('done'); tog.textContent = on ? 'See all questions' : 'One question at a time';
  };
  const go = n => { i = Math.max(0, Math.min(q.length - 1, n)); if (det && i > 0) det.open = false; show(); if (!f.classList.contains('step')) return;
    const c = nav.querySelector('[aria-current=true]'), l = nav.querySelector('.dqs'); l.scrollLeft = c.offsetLeft - l.clientWidth / 2 + 20; const bar = f.parentElement.querySelector('.tprog')?.offsetHeight || 0, y = f.getBoundingClientRect().top; if (y < bar || y > innerHeight * .45) scrollTo(0, scrollY + y - bar - 10); };
  nav.addEventListener('click', e => { const d = e.target.closest('[data-q]'), b = e.target.closest('[data-st]'); if (d) go(Number(d.dataset.q)); else if (b) go(i + Number(b.dataset.st)); });
  f.addEventListener('change', e => { if (e.target.type === 'radio' && f.classList.contains('step') && i < q.length - 1) { const at = i; setTimeout(() => { if (i === at) go(i + 1); }, 420); } });
  f.addEventListener('input', show); tog.onclick = () => { try { localStorage.setItem('allq', oneByOne() ? '1' : '0'); } catch(e){} show(); };
  f._step = show; f._go = n => { if (oneByOne()) go(n); }; show();
}
/* Enter goes to the next question instead of handing everything in */
function formKeys(f){ f.addEventListener('keydown', e => { if (e.key !== 'Enter' || !e.target.matches('input')) return; e.preventDefault(); if (f.classList.contains('step')) { const b = f.querySelector('[data-st="1"]'); if (b && !b.hidden) b.click(); else e.target.blur(); return; } const l = [...f.querySelectorAll('input:not([type=hidden]),textarea')], i = l.findIndex((x, j) => j > l.indexOf(e.target) && x.name !== e.target.name || (j > l.indexOf(e.target) && !x.name)); if (i >= 0) l[i].focus(); else { e.target.blur(); f.querySelector('[type=submit]')?.scrollIntoView({block: 'center'}); } }); }
async function blanksOk(f, qs, a){
  const e = (qs || []).map((q, i) => a[i] === null || a[i] === undefined || String(a[i]).trim() === '' ? i : -1).filter(i => i >= 0); if (!e.length) return true;
  const r = await ask(e.length === 1 ? 'One question is empty' : `${e.length} questions are empty`, `Question ${e.slice(0, 6).map(i => i + 1).join(', ')}${e.length > 6 ? '…' : ''}`, ['Go back', 'Hand in anyway']);
  if (r !== 1) { const q = f.querySelector(`.sq[data-i="${e[0]}"]`); q?.scrollIntoView({block: 'center'}); f._go?.(e[0]); q?.querySelector('input:not([type=hidden]),textarea,.tok,.kb')?.focus({preventScroll: true}); }
  return r === 1;
}
const NOVOICE = '<p class="nv">No sound? Open this page in Chrome or Safari, or ask your teacher to read it.</p>';
setTimeout(function v(){ document.body.classList.toggle('novoice', !canSpeak()); }, 1500);
window.speechSynthesis?.addEventListener?.('voiceschanged', () => document.body.classList.toggle('novoice', !canSpeak()));
function sqHTML(q, i, a){
  let inner;
  if (q.t === 'mc') {
    inner = `<div class="p" id="qp${i}">${i+1}. ${esc(q.p)}</div><div class="ch" role="radiogroup" aria-labelledby="qp${i}">${(q.o||[]).map((o,j) => `<label><input type="radio" name="q${i}" value="${j}" ${a !== null && a !== undefined && a !== '' && Number(a) === j ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div>`;
  } else if (q.t === 'gap') {
    const field = `<input id="a${i}" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(a || '')}" aria-label="Answer for question ${i+1}">`;
    inner = GAP.test(q.p) ? `<div class="p">${i+1}. ${esc(q.p).replace(GAP, field)}</div>` : `<div class="p">${i+1}. ${esc(q.p)}</div>${field}`;
  } else if (q.t === 'order') {
    inner = `<div class="p">${i+1}. ${esc(q.p)}</div>${tilesHTML(q.w || keyText(q), a, 'a' + i)}`;
  } else if (q.t === 'listen') {
    inner = `<div class="p">${i+1}. ${esc(q.p)}</div>${sayBtns(q.say || keyText(q))}${NOVOICE}<input id="a${i}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(a || '')}" aria-label="Answer for question ${i+1}">`;
  } else if (KINDS[q.t]) {
    inner = `<div class="p">${i+1}. ${esc(q.p)}</div>${KINDS[q.t].html(q, i, a)}`;
  } else {
    inner = `<div class="p">${i+1}. ${esc(q.p)}</div><textarea id="a${i}" rows="6" aria-label="Your writing for question ${i+1}">${esc(a || '')}</textarea><div class="hint" id="wc${i}"></div>`;
  }
  if (q.img && !KINDS[q.t]?.ownPic) { const at = inner.indexOf('</div>') + 6; inner = inner.slice(0, at) + picHTML(q) + inner.slice(at); }
  return `<div class="sq" data-i="${i}">${inner}<div class="fbw"></div></div>`;
}
/* corrections for questions with several parts: each line with its own answer */
function corrHTML(q, a){
  const K = KINDS[q.t]; if (!K?.rows || !q.o) return ''; const mine = String(a ?? '').split('|'), key = K.key(q).split('|');
  return `<ul class="corr">${K.rows(q).map((l, i) => { const ok = norm(mine[i]) === norm(key[i]) && !!mine[i]; return `<li class="${ok ? 'y' : 'n'}"><span class="cl1">${esc(l)}</span><span>${ok ? `<b>${esc(key[i])}</b> ✓` : `${mine[i] ? `<s>${esc(mine[i])}</s> ` : ''}<b>${esc(key[i])}</b>`}</span></li>`; }).join('')}</ul>`;
}
const fbHTML = (w, q, a, got, show) => { const full = pts(q), ok = got >= full, list = !ok && show ? corrHTML(q, a) : ''; w.innerHTML = `<div class="fb ${ok ? 'y' : ''}">${face(ok ? 'happy' : 'oops', 34)}<span></span></div>${list}`;
  w.querySelector('span').textContent = (ok ? '✓ ' : '✗ ') + `${got ?? 0}/${full}` + (!ok && show && !list && showAns(q) ? `. Answer: ${showAns(q)}` : ''); };
/* points, levels and badges */
const cheered = new Set();
function handedIn(id, right){ const p = myAns.pr || {}; if ((p.hi || {})[id]) return; practice.award(10, p => { const h = Object.keys(p.hi || {}).slice(-300); p.hi = {...Object.fromEntries(h.map(k => [k, 1])), [id]: 1}; }); confetti(45); toast(`${face('proud', 62)}<div><b>Handed in!</b><br>+10 points</div>`, 'win', true); }
const resHTML = (g, id) => { const r = g.max ? g.score / g.max : 0; if (!cheered.has(id)) { cheered.add(id); if (Date.now() - (g.at || 0) < 10 * 60e3) { sfx(r >= .7 ? 'win' : 'ok'); if (r >= .8) confetti(80); } } return `<div class="res">${face(moodFor(r), 96)}<div class="big">${esc(g.score)}/${esc(g.max)}</div><div class="cm"></div></div>`; };
function myStats(){
  const p = myAns.pr || {}, g = [...Object.values(myGrade.tasks || {}), ...hwGrades.values()], subs = [...hwSubs.values()].filter(x => x.status === 'submitted');
  return {done: Object.keys({...Object.fromEntries(Object.entries(myAns.tasks || {}).filter(([, e]) => e.status === 'submitted')), ...(myGrade.tasks || {})}).length + subs.length, full: g.filter(x => x.max > 0 && x.score >= x.max).length, hw: subs.filter(x => { const h = stuHw.get(x.hw); return h?.due && !isLate(h.due, x.at); }).length,
    streak: Math.max(streakOf(p), p.bs || 0), words: Object.values(p.box || {}).filter(b => b[0] >= 3).length, xp: p.xp || 0, fixed: Object.values(p.fix || {}).filter(n => n >= 2).length, wins: p.win || 0, race: p.best?.race || 0, test: p.test?.lv ? 1 : 0};
}
let bdT = null; const checkBadges = () => { clearTimeout(bdT); bdT = setTimeout(() => {
  if (teacher || !myStudent || !myAnsLoaded) return; const p = myAns.pr || {}, st = myStats(), fresh = BADGES.filter(b => !(p.bd || {})[b.id] && b.get(st) >= b.n), run = streakOf(p);
  if (!fresh.length && run <= (p.bs || 0)) return;
  practice.award(0, q => { q.bd = {...q.bd, ...Object.fromEntries(fresh.map(b => [b.id, todayStr()]))}; q.bs = Math.max(q.bs || 0, run); });
  fresh.slice(-3).forEach(b => toast(`<span class="med">${b.e}</span><div><b>New badge: ${b.name}</b><br>${b.how}</div>`, 'badge'));
  if (view() === 'class' && !curTask() && !gameActive()) renderStudent(true);
}, 900); };
function renderBadges(){
  const p = myAns.pr || {}, st = myStats(), got = p.bd || {}, n = BADGES.filter(b => got[b.id]).length;
  root.innerHTML = `<main class="bdgs"><p><a href="#class">← My class</a></p><div class="bhead">${face(n ? 'proud' : 'hi', 104)}<div class="grow"><h1>My badges</h1><p class="lead">${n ? `You have ${n} of ${BADGES.length}. Keep going!` : 'Your first badge is one task away.'}</p></div></div>${xpHTML(st.xp)}<ul class="bdl">${[...BADGES].sort((a, b) => !!got[b.id] - !!got[a.id]).map(b => badgeHTML(b, st, got[b.id])).join('')}</ul></main>`;
}
function saveMine(tid, a, entry){
  myAns = {...myAns, tasks: {...myAns.tasks, [tid]: {...myAns.tasks[tid], ...entry, aq: {...myAns.tasks[tid]?.aq, ...entry.aq}, a}}}; notSent.delete('answers/' + mid());
  outPut('answers/' + mid(), {tasks: {[tid]: entry}});
  updateStudentStatus();
  whenLoaded(() => { patch('answers/' + mid(), {tasks: {[tid]: entry}}); updateStudentStatus(); });
}
let loadedCbs = [];
const whenLoaded = fn => myAnsLoaded ? fn() : loadedCbs.push(fn);
function updateStudentStatus(){
  const t = curTask(); if (!t || teacher) return;
  const f = $('#sf'); if (!f) return;
  const e = myAns.tasks[t.id] || {};
  const g = (myGrade.tasks || {})[t.id];
  const refused = !g && notSent.has('answers/' + mid());
  const locked = !!live.locked || !!g || (e.status === 'submitted' && !refused);
  f.querySelectorAll('input,textarea,.tok,.kb').forEach(x => x.disabled = locked); f.classList.toggle('done', locked); f._step?.();
  const sub = $('#sSub'), sv = $('#sSave');
  if (g) { sub.hidden = true; sv.textContent = ''; }
  else if (refused) { sub.hidden = false; sub.disabled = !!live.locked; sub.textContent = 'Try again'; sub.className = 'pri'; sv.textContent = 'Not sent. Your answers are still here.'; }
  else if (e.status === 'submitted') { sub.hidden = false; sub.textContent = 'Change my answers'; sub.className = 'ghost'; sub.disabled = !!live.locked; sv.textContent = !myAnsLoaded || saving('answers/' + mid()) ? 'Sending…' : 'Handed in ✓ Your teacher can see your answers.'; }
  else { sub.hidden = false; sub.textContent = 'Hand in'; sub.className = 'pri'; sub.disabled = !!live.locked; if (live.locked) sv.textContent = 'Your teacher has locked answers.'; else if (/Handed in|Sending|locked|Not sent/.test(sv.textContent)) sv.textContent = ''; }
  (t.qs||[]).forEach((q,i) => { if (q.t === 'write') { const ta = $('#a'+i), wc = $('#wc'+i); if (ta && wc) { const n = (ta.value.trim().match(/\S+/g) || []).length; wc.textContent = n + ' word' + (n === 1 ? '' : 's'); } } });
  const res = $('#res');
  if (g) {
    if (res.dataset.k !== t.id + g.at) { res.dataset.k = t.id + g.at; res.innerHTML = resHTML(g, t.id + g.at); }
    res.querySelector('.cm').textContent = g.c || (g.score === g.max ? 'Excellent, full marks!' : 'Marked. Check the corrections below.');
    (t.qs||[]).forEach((q,i) => {
      const w = f.querySelector(`.sq[data-i="${i}"] .fbw`); if (!w) return;
      fbHTML(w, q, (e.a || [])[i], g.m ? g.m[i] : 0, true);
    });
  } else { res.innerHTML = ''; delete res.dataset.k; f.querySelectorAll('.fbw').forEach(w => w.innerHTML = ''); }
  const mk = $('#marks'); if (mk) mk.outerHTML = marksHTML();
}
function marksHTML(){
  const list = Object.entries(myGrade.tasks || {}).sort((a,b) => (b[1].at||0) - (a[1].at||0));
  if (!list.length) return '<div id="marks"></div>';
  return `<div class="marks" id="marks"><h3 style="font-size:20px">Your marks</h3><ul>${list.map(([tid,g]) => `<li><span>${esc(tasks.get(tid)?.title || 'Task')}</span><b class="mk n">${esc(g.score)}/${esc(g.max)}</b></li>`).join('')}</ul></div>`;
}
document.addEventListener('saved', e => { if (!teacher && e.detail === 'answers/' + mid()) { const sv = $('#sSave'); if (sv && sv.textContent === 'Saving…' && !flushFn) sv.textContent = 'Saved'; updateStudentStatus(); } });
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('#sf textarea')) updateStudentStatus(); });
document.addEventListener('saved', e => { if (!teacher && /^(answers|hwsubs)\//.test(e.detail)) tickEnd(true); });
document.addEventListener('notsent', e => { if (teacher) return; tickEnd(false); const p = String(e.detail);
  if (p === 'answers/' + mid()) { const t = curTask(), x = t && myAns.tasks[t.id]; if (x?.status === 'submitted' && !(myGrade.tasks || {})[t.id]) x.status = 'working'; $('#sf')?._again?.(); updateStudentStatus(); }
  if (p.startsWith('hwsubs/')) { const x = hwSubs.get(p.slice(7)); if (x?.status === 'submitted') x.status = 'working'; $('#hf')?._again?.(); updateStudentHw(); } });

/* ================ PRACTICE ================ */
function myMistakes(){
  const out = [], can = q => q.t !== 'write' && (!KINDS[q.t] || (q.t === 'fix' && q.k)) && !q.img && (q.t !== 'listen' || canSpeak()) && (q.t === 'mc' ? (q.o||[]).length > 1 && q.k !== undefined : keyText(q));
  const add = (pre, t, g) => (t?.qs || []).forEach((q, i) => { if (can(q) && g.m && g.m[i] !== undefined && g.m[i] < pts(q)) out.push({id: `${pre}_${t.id}_${i}`, q, title: t.title, text: t.text || ''}); });
  for (const [tid, g] of Object.entries(myGrade.tasks || {})) add('t', tasks.get(tid), g);
  for (const g of hwGrades.values()) { const h = stuHw.get(g.hw); if (h && !h.hideAns) add('h', h, g); }
  return out;
}
const practice = initPractice({ root, view: () => location.hash.slice(1) || 'home', tg: () => tid ? '' : tgUser(), studentName: () => myStudent?.name || '', mistakes: () => myStudent && !teacher ? myMistakes() : [],
  loadP: () => { if (myStudent && !teacher) return myAns.pr; try { return JSON.parse(localStorage.getItem('pr') || 'null'); } catch(e){ return null; } },
  saveP: p => { const was = levelOf((myStudent && !teacher ? myAns.pr : null)?.xp || 0).l, now = levelOf(p.xp || 0); if (myStudent && !teacher && myAnsLoaded && now.l > was) toast(`${face('wow', 62)}<div><b>Level ${now.l}!</b><br>You are now a ${now.name}.</div>`, 'badge'); setTimeout(checkBadges);
    if (myStudent && !teacher) { myAns = {...myAns, pr: p}; whenLoaded(() => patch('answers/' + mid(), {pr: myAns.pr})); } else { try { localStorage.setItem('pr', JSON.stringify(p)); } catch(e){} } } });

/* ================ TEACHER: TODAY ================ */
const pct = (a, b) => b ? Math.round(a / b * 100) : null;
const ago = t => { if (!t) return 'never'; const d = Math.floor((new Date().setHours(0,0,0,0) - new Date(t).setHours(0,0,0,0)) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
function stuStats(id){
  const s = students.get(id) || {}, sid = s.pid || id, A = answers.get(id) || {}, rows = [];
  for (const [tid, g] of Object.entries(grades.get(id)?.tasks || {})) rows.push({title: tasks.get(tid)?.title || 'Deleted task', g, t: tasks.get(tid), a: A.tasks?.[tid]?.a, at: g.at, kind: 'Class'});
  let hwAll = 0, hwIn = 0;
  for (const h of homework.values()) {
    if (!(h.groups || []).includes(s.group) && !(s.pid && (h.pids || []).includes(s.pid))) continue;
    const sub = hwSubs.get(subId(h.id, sid)), g = hwGrades.get(subId(h.id, sid));
    hwAll++; if (sub?.status === 'submitted' || g) hwIn++;
    if (g) rows.push({title: h.title, g, t: h, a: sub?.a, at: g.at, kind: 'Homework'});
  }
  rows.sort((a, b) => (a.at || 0) - (b.at || 0));
  const got = rows.reduce((x, r) => x + (r.g.score || 0), 0), max = rows.reduce((x, r) => x + (r.g.max || 0), 0);
  const p = A.pr || {}, lastP = Object.keys(p.days || {}).sort().at(-1);
  return {id, s, name: s.name || 'Student', rows, avg: pct(got, max), hwAll, hwIn, p, streak: streakOf(p), week: xpWeek(p), last: Math.max(A.seen || 0, s.joined || 0, lastP ? new Date(lastP + 'T12:00').getTime() : 0)};
}
const todayLessons = () => { const l = [...groups].flatMap(([id, g]) => lessonsOf(g.sch, 1).filter(x => ymd(new Date(x.at)) === todayStr()).map(x => ({...x, id, g}))).sort((a, b) => a.at - b.at); return l.length ? `<section class="tdc"><h2>Lessons today</h2><ul>${l.map(x => { const e = entries(courseFor(x.id)), nx = e.find((y, i) => !entryDone(y, x.id) && !e.slice(i).some(z => entryDone(z, x.id))); return `<li><div><b>${hhmm(x.at)}</b> ${esc(x.g.name)}${nx ? `<br><span class="hint">Next: ${nx.n != null ? `Lesson ${nx.n}. ` : ''}${esc(nx.title)}</span>` : ''}</div><a class="btn line sm" href="#tasks" data-go="${esc(x.id)}">Open</a></li>`; }).join('')}</ul></section>` : ''; };
const stillOpen = () => groupList().flatMap(([id, g]) => { const l = lives.get(id) || {}, x = games.get(id), o = []; if (x?.state && x.state !== 'off') o.push({id, k: 'game', g: g.name, t: 'Game: ' + (x.title || '')}); else if (isOld(l) && tasks.has(l.taskId)) o.push({id, k: 'task', g: g.name, t: tasks.get(l.taskId).title}); return o; });
const openHTML = () => { const l = stillOpen(); return l.length ? `<section class="tdc"><h2>Still open</h2><ul>${l.map(x => `<li><div>${esc(x.t)}<br><span class="hint">${esc(x.g)}</span></div><button class="ghost sm" data-shut="${esc(x.id)}" data-kind="${x.k}">Close</button></li>`).join('')}</ul></section>` : ''; };
function renderToday(){
  if (view() !== 'today') return;
  const all = [...students.keys()].map(stuStats);
  const mark = [...homework.values()].map(h => ({h, n: hwAssignees(h).filter(w => hwSubs.get(subId(h.id, w.sid))?.status === 'submitted' && !hwGrades.has(subId(h.id, w.sid))).length})).filter(x => x.n);
  const soon = [...homework.values()].filter(h => h.due && h.due <= addDay(2) && h.due >= addDay(-7)).map(h => ({h, w: hwAssignees(h).filter(w => !['submitted'].includes(hwSubs.get(subId(h.id, w.sid))?.status) && !hwGrades.has(subId(h.id, w.sid)))})).filter(x => x.w.length);
  const low = all.filter(x => x.avg !== null && x.avg < 60), away = all.filter(x => x.last && Date.now() - x.last > 7 * 864e5);
  const stars = all.filter(x => x.week > 0).sort((a, b) => b.week - a.week).slice(0, 5);
  const rv = [...reviews.values()].filter(r => r.hidden && site.approveReviews !== false).length;
  const cls = [...groups.keys()].flatMap(unmarked), hr = new Date().getHours(), sum = mark.reduce((a, x) => a + x.n, 0);
  const names = l => l.map(x => `<a href="#st-${esc(x.id)}">${esc(x.name)}</a>`).join(', ');
  root.innerHTML = `<main class="today"><div class="bar">${face(sum ? 'hi' : 'proud', 88)}<div class="grow"><h1>Good ${hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening'}</h1><p class="lead">${sum ? `You have <b>${sum}</b> piece${sum === 1 ? '' : 's'} of homework to mark.` : 'No homework is waiting to be marked.'}</p></div>
    <a class="btn red" href="#live">${ic('radio', 18)} Live class</a><a class="btn line" href="#homework">Homework</a><a class="btn line" href="#tasks">Course</a></div>
    <div class="tdg">
      ${openHTML()}${todayLessons()}${mark.length || cls.length ? `<section class="tdc hot"><h2>To mark</h2><ul>${cls.map(x => `<li><div><button class="lnk" data-mk="${esc(x.tid)}" data-g="${esc(x.group)}">${esc(x.t.title)}</button><br><span class="hint">Class task · ${esc(gName(x.group))}</span></div><span>${x.c} handed in</span></li>`).join('')}${mark.map(x => `<li><a href="#hw-${esc(x.h.id)}"><b>${esc(x.h.title)}</b></a><span>${x.n} handed in</span></li>`).join('')}</ul></section>` : ''}
      ${soon.length ? `<section class="tdc la"><h2>Not handed in yet</h2><ul>${soon.map(x => `<li><div><a href="#hw-${esc(x.h.id)}"><b>${esc(x.h.title)}</b></a><br><span class="hint">Due ${esc(fmtDue(x.h.due))} · ${x.w.map(w => esc(w.name)).join(', ')}</span></div></li>`).join('')}</ul></section>` : ''}
      <section class="tdc gr"><h2>Your groups</h2><ul>${groupList().map(([id, g]) => { const m = all.filter(x => x.s.group === id), a = m.filter(x => x.avg !== null); return `<li><div><a href="#students" data-go="${esc(id)}"><b>${esc(g.name)}</b></a> ${g.level ? `<span class="lv">${esc(g.level)}</span>` : ''}<br><span class="hint">${m.length} student${m.length === 1 ? '' : 's'}${a.length ? ` · average ${Math.round(a.reduce((q, x) => q + x.avg, 0) / a.length)}%` : ''} · code ${esc(g.code)}</span></div><button class="ghost sm" data-inv="${esc(id)}">${ic('qr-code', 18)} Invite</button></li>`; }).join('')}</ul></section>
      ${stars.length ? `<section class="tdc"><h2>Practised most this week</h2><ol>${stars.map(x => `<li><a href="#st-${esc(x.id)}">${esc(x.name)}</a><span>${x.week} points${x.streak > 1 ? ` · ${x.streak} days in a row` : ''}</span></li>`).join('')}</ol></section>` : ''}
      ${low.length || away.length ? `<section class="tdc"><h2>May need your help</h2>${low.length ? `<p><b>Average under 60%:</b> ${names(low)}</p>` : ''}${away.length ? `<p><b>Not seen for a week:</b> ${names(away)}</p>` : ''}</section>` : ''}
      ${rv ? `<section class="tdc"><h2>Reviews</h2><p>${rv} review${rv === 1 ? ' is' : 's are'} waiting for you in <a href="#settings" data-tabgo="reviews">Settings</a>.</p></section>` : ''}
    </div></main>`;
  if (students.size && Date.now() - bkLast() > 14 * 864e5) { $('.today').insertAdjacentHTML('beforeend', `<p class="bkn">${bkLast() ? 'Your last backup is more than two weeks old.' : 'You have no backup from this device yet.'} <button class="ghost sm" id="bkT">${ic('download', 18)} Save a backup</button></p>`); $('#bkT').onclick = async () => { await saveBackup(); renderToday(); }; }
  bindUnmarked();
  root.querySelectorAll('[data-shut]').forEach(b => b.onclick = () => { const id = b.dataset.shut; if (b.dataset.kind === 'game') { const n = {...games.get(id), state: 'off'}; games.set(id, n); write('game/' + id, n); } else { const d = {taskId: null, at: Date.now()}; lives.set(id, {...lives.get(id), ...d}); if (id === curGroup) pickLive(); patch('live/' + id, d); } renderToday(); });
  root.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => inviteDialog(b.dataset.inv));
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { curGroup = b.dataset.go; try { localStorage.setItem('group', curGroup); } catch(e){} pickLive(); });
}
const addDay = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
const siteURL = () => location.origin + location.pathname.replace(/index\.html$/, '');
const joinURL = code => `${siteURL()}?code=${code}#join`;
const qrSVG = text => { try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({scalable: true, margin: 2}); } catch(e){ return ''; } };
async function copyText(t, ok){ try { await navigator.clipboard.writeText(t); say(ok || 'Copied.', 2500); } catch(e){ dialog(`<h2>Copy this</h2><textarea rows="8" readonly>${esc(t)}</textarea>`); $('#dlg textarea').select(); } }
function dialog(html, cls){
  $('#dlg')?.remove(); const d = document.createElement('dialog'); d.id = 'dlg'; d.className = cls || '';
  d.innerHTML = `<button class="xb dx" aria-label="Close">${ic('x')}</button>${html}`; document.body.append(d);
  d.querySelector('.dx').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); }; d.onclose = () => d.remove(); d.showModal(); return d;
}
function inviteDialog(id){
  const g = groups.get(id); if (!g) return; const u = joinURL(g.code);
  const d = dialog(`<h2>Join ${esc(g.name)}</h2><div class="qr">${qrSVG(u)}</div><p class="codebox">${esc(g.code)}</p><p class="hint">Students scan this with their phone camera, or open the link and type their name.</p><div class="bar mid"><button class="pri" id="ivL">Copy link</button><button class="ghost" id="ivM">Copy invitation</button></div>`, 'inv');
  d.querySelector('#ivL').onclick = () => { d.close(); copyText(u, 'Join link copied.'); };
  d.querySelector('#ivM').onclick = () => { d.close(); copyText(`Hello! Join our English class here:\n${u}\n\nJust type your name. Your class code is ${g.code}.`, 'Invitation copied. Paste it into your chat.'); };
}
/* ================ TEACHER: ONE STUDENT'S REPORT ================ */
function wrongList(x){
  const out = [];
  for (const r of [...x.rows].reverse()) (r.t?.qs || []).forEach((q, i) => { if (q.t === 'write' || !r.g.m || r.g.m[i] === undefined || r.g.m[i] >= pts(q)) return; out.push({q, a: ansText(q, (r.a || [])[i]), k: showAns(q), title: r.title}); });
  return out;
}
const levelHTML = t => !t?.lv ? '' : `<h2>Level test</h2><p>Level <b>${esc(t.lv)}</b>, ${esc(t.right)} right out of ${esc(t.asked)}${t.d ? ` · ${esc(fmtDue(t.d))}` : ''}</p>${Array.isArray(t.w) ? t.w.length ? `<ul class="wrongs">${t.w.slice(0, 25).map(m => `<li><span>${m.l ? `<span class="lv">${esc(m.l)}</span> ` : ''}${esc(m.q)}</span><span><s>${esc(m.a || "didn't know")}</s> <b>${esc(m.k)}</b></span></li>`).join('')}</ul>` : '<p class="hint">No mistakes.</p>' : '<p class="hint">This test was taken before mistakes were saved. Ask the student to take it again.</p>'}`;
function renderReport(id){
  if (!students.has(id)) { root.innerHTML = `<main><p class="hint">Loading…</p><a href="#students">← Students</a></main>`; return; }
  const x = stuStats(id), w = wrongList(x).slice(0, 10), g = gName(x.s.group);
  const txt = [`Progress report: ${x.name} (${g})`, '', x.avg !== null ? `Average mark: ${x.avg}% over ${x.rows.length} piece${x.rows.length === 1 ? '' : 's'} of work` : 'No marks yet', x.hwAll ? `Homework handed in: ${x.hwIn} of ${x.hwAll}` : '', x.p.xp ? `Home practice: ${x.p.xp} points in total, ${x.week} this week` : 'Home practice: not started yet', w.length ? `\nTo work on:\n${w.slice(0, 5).map(m => `- ${m.q.t === 'listen' ? 'Listening' : m.q.p} (correct: ${m.k})`).join('\n')}` : ''].filter(l => l !== undefined && l !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  root.innerHTML = `<main class="rep"><p><a href="#students">← Students</a></p><div class="bar"><div class="grow"><h1>${esc(x.name)}</h1><p class="lead">${esc(g)} · last here ${ago(x.last)}${x.s.bk ? ` · own code ${neat(x.s.bk)}` : ''}</p></div><button class="ghost" id="rpP">${ic('users', 18)} ${shares[id] ? 'Parents have a page' : 'Page for parents'}</button><button class="pri" id="rpC">${ic('copy', 18)} Copy report</button></div>
    <div class="nums"><div><b>${x.avg === null ? '–' : x.avg + '%'}</b><span>average mark</span></div><div><b>${x.hwAll ? `${x.hwIn}/${x.hwAll}` : '–'}</b><span>homework handed in</span></div><div><b>${x.week}</b><span>practice points this week</span></div><div><b>${x.streak}</b><span>days in a row</span></div></div>
    <h2>Marks over time</h2>${x.rows.length ? `<div class="mrows">${x.rows.map(r => { const p = pct(r.g.score, r.g.max) || 0; return `<div class="mr"><span class="mt1">${esc(r.title)}<small>${r.kind}${r.at ? ' · ' + new Date(r.at).toLocaleDateString(undefined, {day:'numeric', month:'short'}) : ''}</small></span><span class="prog"><b style="width:${p}%"></b></span><b>${esc(r.g.score)}/${esc(r.g.max)}</b></div>`; }).join('')}</div>` : '<p class="hint">Marks appear here after you return the first one.</p>'}
    ${w.length ? `<h2>Questions to go over</h2><ul class="wrongs">${w.map(m => `<li><span>${esc(m.q.t === 'listen' ? 'Listening: ' + m.k : m.q.t === 'order' ? 'Word order: ' + m.k : m.q.p)}</span><span><s>${esc(m.a || 'no answer')}</s> <b>${esc(m.k)}</b></span></li>`).join('')}</ul><button class="ghost" id="rpR">Make a review task from these</button>` : ''}${levelHTML(x.p.test)}${x.p.abc ? `<h2>ABC and animals</h2><p>${Object.keys(x.p.abc.l || {}).length} of 26 letters, ${Object.keys(x.p.abc.w || {}).length} first words${x.p.abc.t ? `, little test ${x.p.abc.t.r} of ${x.p.abc.t.n}` : ''}</p>` : ''}${Object.keys(x.p.bd || {}).length ? `<h2>Badges</h2><p class="bds">${BADGES.filter(b => x.p.bd[b.id]).map(b => `<span class="med" title="${esc(b.name)}">${b.e}</span>`).join('')}</p>` : ''}<p class="repdel"><button class="ghost" id="rpD">Remove or delete this student</button></p></main>`;
  $('#rpD').onclick = () => deleteStudent(id); $('#rpP').onclick = () => parentDialog(id); $('#rpR')?.addEventListener('click', () => { if (x.s.group) curGroup = x.s.group; reviewTask(w.map(m => m.q), ''); }); // no name: other students can read the title
  $('#rpC').onclick = () => copyText(txt, 'Report copied. Paste it into your chat.');
}
/* ================ CLASS TOOLS ================ */
let toolT = null, tEnd = 0;
function stopTimer(){ clearInterval(toolT); toolT = null; $('#ftm')?.remove(); }
function startTimer(min){
  stopTimer(); tEnd = Date.now() + min * 60000; sfx('go'); let lastS = null;
  const el = document.createElement('div'); el.id = 'ftm'; el.setAttribute('role', 'timer'); el.innerHTML = `<b></b><button class="ghost sm" data-t="1">+1 min</button><button class="xb" data-t="x" aria-label="Stop the timer">${ic('x')}</button>`; document.body.append(el);
  const f = () => { const s = Math.max(0, Math.ceil((tEnd - Date.now()) / 1000)), T = el.querySelector('b'); if (s <= 5 && s > 0 && s !== lastS) sfx('tick'); if (!s && lastS !== 0) sfx('end'); lastS = s; el.classList.toggle('up', !s); T.textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : "Time's up!"; };
  el.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'x') return stopTimer(); tEnd = Math.max(tEnd, Date.now()) + 60000; f(); };
  f(); toolT = setInterval(f, 200);
}
function toolsDialog(){
  const key = 'names:' + curGroup; let saved = null; try { saved = localStorage.getItem(key); } catch(e){}
  const def = [...new Set([...students.values()].filter(s => s.group === curGroup).map(s => s.name))].sort().join('\n');
  const d = dialog(`<h2>Class tools</h2><div class="toolg">
    <section><h3>${ic('timer', 20)} Timer</h3><p class="hint">It opens in the corner, so you can still see the slide or the task.</p><div class="bar mid">${[1,2,3,5,10].map(m => `<button class="ghost" data-min="${m}">${m} min</button>`).join('')}</div></section>
    <section><h3>${ic('dices', 20)} Who's next?</h3><div class="tbig nm" id="pk">?</div><div class="bar mid"><button class="pri" id="pkB">Pick a student</button><button class="ghost" id="pr2">Pairs</button><button class="ghost" id="pr3">Threes</button></div><div id="prs" class="prs"></div>
      <details><summary>Names (${(saved ?? def).split('\n').filter(Boolean).length})</summary><textarea id="tnm" rows="6" aria-label="Names, one per line">${esc(saved ?? def)}</textarea><p class="hint">One name per line. Delete anyone who is absent today.</p></details></section></div>`, 'tools');
  const names = () => d.querySelector('#tnm').value.split('\n').map(x => x.trim()).filter(Boolean); let bag = [];
  d.querySelector('#tnm').oninput = () => { bag = []; try { localStorage.setItem(key, d.querySelector('#tnm').value); } catch(e){} };
  d.querySelectorAll('[data-min]').forEach(b => b.onclick = () => { d.close(); startTimer(Number(b.dataset.min)); });
  d.querySelector('#pkB').onclick = () => { const n = names(); if (!n.length) return; if (!bag.length) bag = shuffled(n); const win = bag.pop(), el = d.querySelector('#pk'); let i = 0; const spin = setInterval(() => { el.textContent = n[i++ % n.length]; if (i > 12) { clearInterval(spin); el.textContent = win; sfx('ok'); } }, 70); };
  const split = k => { const n = shuffled(names()), out = []; while (n.length) out.push(n.splice(0, k)); if (out.length > 1 && out.at(-1).length === 1) out.at(-2).push(...out.pop()); d.querySelector('#prs').innerHTML = out.map(g => `<span>${g.map(esc).join(' + ')}</span>`).join(''); };
  d.querySelector('#pr2').onclick = () => split(2); d.querySelector('#pr3').onclick = () => split(3);
}
/* ================ PASTE QUESTIONS ================ */
function parsePaste(text){
  const qs = []; let title = '', cur = null, letters = [];
  const push = () => { if (cur) { if (cur.o && cur.o.length) { cur.t = 'mc'; if (cur.k === undefined) cur.bad = 'no right answer marked'; } else if (!cur.t) { cur.t = 'write'; cur.pts = 3; } delete cur.o2; qs.push(cur); } cur = null; letters = []; };
  for (let raw of String(text).split('\n')) {
    let l = raw.replace(/\*\*/g, '').trim(); if (!l || /^```/.test(l)) continue;
    let m;
    if (!cur && !qs.length && (m = l.match(/^title\s*:\s*(.+)$/i))) { title = m[1]; continue; }
    if (cur && (m = l.match(/^(?:answer|key|correct answer)\s*[:=]\s*(.+)$/i))) {
      const v = m[1].replace(/\.$/, '').trim();
      if (cur.o) { let i = /^[a-h]\)?$/i.test(v) ? letters.indexOf(v[0].toLowerCase()) : cur.o.findIndex(o => norm(o) === norm(v.replace(/^[a-h][).]\s*/i, ''))); if (i >= 0) cur.k = i; }
      else { cur.t = cur.t || 'gap'; cur.k = v; if (cur.t === 'write') { cur.t = 'gap'; cur.pts = 1; } }
      continue;
    }
    if (cur && (m = l.match(/^(\*\s*)?([a-h])\s*[).]\s*(.+)$/i))) {
      let v = m[3], right = !!m[1]; if (/\s*(\*|✓|✔|\(correct\))\s*$/i.test(v)) { right = true; v = v.replace(/\s*(\*|✓|✔|\(correct\))\s*$/i, ''); } if (/^\*/.test(v)) { right = true; v = v.slice(1).trim(); }
      cur.o ||= []; letters.push(m[2].toLowerCase()); cur.o.push(v.trim()); if (right) cur.k = cur.o.length - 1; continue;
    }
    if ((m = l.match(/^(?:q(?:uestion)?\s*)?\d+\s*[).:]\s*(.+)$/i)) || (m = l.match(/^((?:order|listen|write)\s*:.+)$/i))) {
      push(); let v = m[1], k;
      if ((k = v.match(/^order\s*:\s*(.+)$/i))) cur = {t: 'order', p: 'Put the words in the right order.', k: k[1].trim(), pts: 1};
      else if ((k = v.match(/^listen\s*:\s*(.+)$/i))) cur = {t: 'listen', p: 'Listen and write what you hear.', k: k[1].trim(), pts: 1};
      else if ((k = v.match(/^write\s*:\s*(.+)$/i))) cur = {t: 'write', p: k[1].trim(), pts: 3};
      else if ((k = v.match(/^(.*\S)\s*=\s*([^=]+)$/))) cur = {t: 'gap', p: k[1], k: k[2].trim(), pts: 1};
      else cur = {p: v, pts: 1};
      continue;
    }
    if (cur && !cur.o && !cur.k) cur.p += '\n' + l;
  }
  push();
  const bad = qs.map((q, i) => q.bad ? i + 1 : 0).filter(Boolean); qs.forEach(q => { if (q.bad) { q.k = 0; delete q.bad; } });
  return {title, qs, bad};
}
const pasteHTML = lv => `<details class="paste"><summary>${ic('wand-sparkles', 18)} Paste ready-made questions</summary>
  <p>Get questions from Claude, or type your own list, and add them all at once.</p>
  <div class="pasteg"><div><label for="psT">Topic</label><input id="psT" placeholder="e.g. present perfect with for and since"></div><div><label for="psL">Level</label><input id="psL" value="${esc(lv || '')}" placeholder="B1"></div><div><label for="psN">How many</label><input id="psN" type="number" min="1" max="50" value="10"></div></div>
  <div class="bar"><button type="button" class="ghost" id="psC">${ic('copy', 18)} 1. Copy the request</button><span class="hint">2. Paste it into any Claude chat. 3. Copy the reply and paste it here:</span></div>
  <textarea id="psX" rows="7" aria-label="Questions to add" placeholder="1. She ___ to school yesterday.&#10;a) go&#10;b) went *&#10;c) gone&#10;2. I ___ (eat) rice for lunch. = ate&#10;3. ORDER: I usually get up at seven."></textarea>
  <div class="bar"><button type="button" class="pri" id="psA">Add these questions</button><span class="hint" id="psM" role="status"></span></div></details>`;
function bindPaste(ed, add){
  const g = s => ed.querySelector(s); if (!g('#psC')) return;
  g('.paste').addEventListener('input', e => e.stopPropagation());
  g('#psC').onclick = () => copyText(`Write ${g('#psN').value || 10} English exercises for my students.\nLevel: ${g('#psL').value || 'B1'}\nTopic: ${g('#psT').value || '(write your topic here)'}\n\nEvery question must have only one correct answer. Use natural, original sentences. Mix the question types. Reply with only the questions, in exactly this format:\n\nTitle: a short title\n1. She ___ to school yesterday.\na) go\nb) went *\nc) gone\n2. I ___ (eat) rice for lunch. = ate\n3. ORDER: I usually get up at seven.\n4. LISTEN: My brother works in a bank.\n5. WRITE: Describe your last weekend in three sentences.\n\nRules: put * after the correct option and vary its position. For a gap, write the answer after =, with other accepted answers separated by /. ORDER is a sentence the students put in order. LISTEN is a sentence the website reads aloud.`, 'Request copied. Paste it into a Claude chat.');
  g('#psA').onclick = () => { const r = parsePaste(g('#psX').value); if (!r.qs.length) { g('#psM').textContent = 'No questions found. Start each one with a number, like "1."'; return; } add(r); say(`Added ${r.qs.length} question${r.qs.length === 1 ? '' : 's'}.` + (r.bad.length ? ` Check the right answer for question ${r.bad.join(', ')} of the ones you pasted.` : ' Check them, then save.'), 7000); };
}
const qProblem = qs => { if ($('.qpic.busy')) return 'Wait a moment. A picture is still being added.'; const i = qs.findIndex(q => !q.p.trim() || (q.t === 'mc' && q.o.length < 2) || (['gap','order','listen'].includes(q.t) && !String(q.k || '').trim()) || (KINDS[q.t] && KINDS[q.t].problem(q))); if (i < 0) return ''; const q = qs[i]; return `Question ${i + 1} needs ${!q.p.trim() ? 'its text' : KINDS[q.t] ? KINDS[q.t].problem(q) : q.t === 'mc' ? 'at least two options' : q.t === 'gap' ? 'a correct answer' : 'the sentence'}.`; };
const NEWQ = {mc: () => ({t:'mc',p:'',o:['','',''],k:0,pts:1}), gap: () => ({t:'gap',p:'',k:'',pts:1}), order: () => ({t:'order',p:'Put the words in the right order.',k:'',pts:1}), listen: () => ({t:'listen',p:'Listen and write what you hear.',k:'',pts:1}), write: () => ({t:'write',p:'',pts:5})};
for (const k in KINDS) NEWQ[k] = KINDS[k].fresh;
const ADDQ = `<div class="bar addq"><span class="hint">Add:</span>${Object.entries({mc:'Multiple choice',gap:'Gap fill',order:'Word order',listen:'Listening',write:'Writing', ...Object.fromEntries(Object.entries(KINDS).map(([k, x]) => [k, x.short]))}).map(([k, l]) => `<button type="button" class="ghost sm" data-add="${k}">+ ${l}</button>`).join('')}</div>`;

/* ================ SHARED QUESTION EDITOR HELPERS ================ */
function parseQs(box){
  return [...box.querySelectorAll('.qe')].map(el => {
    let img; try { img = JSON.parse(el.dataset.img || 'null') || undefined; } catch(e){} const im = img ? {img} : {};
    const t = el.querySelector('.qt').value, p = el.querySelector('.qp').value, pt = Number(el.querySelector('.qpts').value) || 1;
    if (t === 'mc') {
      const lines = (el.querySelector('.qo')?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
      let k = lines.findIndex(l => l.startsWith('*')); if (k < 0) k = 0;
      return {t, p, o: lines.map(l => l.replace(/^\*\s*/, '')), k, pts: pt, ...im};
    }
    if (KEYED.includes(t)) return {t, p: p || NEWQ[t]().p, k: el.querySelector('.qk')?.value || '', pts: pt, ...im};
    if (KINDS[t]) return {t, p: p || KINDS[t].fresh().p, pts: pt, ...KINDS[t].parse(el), ...im};
    return {t, p, pts: pt, ...im};
  });
}
const dueTxt = d => d ? 'Due ' + fmtDue(d) : 'No due date';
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
  return `<section class="reviews sec" id="reviews"><div class="in">
    <div class="bar"><h2 class="grow" id="rvH" hidden>What students say</h2><span class="hint" id="rvAvg"></span></div>
    <div class="rvgrid" id="rvList"><p class="hint">Loading reviews…</p></div>
    <button class="ghost" id="rvMore" hidden>Show all reviews</button>
    <div id="rvFormWrap"></div>
  </div></section>`;
}
let rvShowAll = false;
function drawReviewList(){
  const box = $('#rvList'); if (!box) return;
  const list = [...reviews.values()].filter(r => !r.hidden).sort((a,b) => (b.created||0) - (a.created||0)); $('#rvH').hidden = !list.length; $('#reviews').classList.toggle('few', !list.length);
  const shown = rvShowAll ? list : list.slice(0, 6);
  box.innerHTML = list.length ? shown.map(r => `<figure class="rv"><div class="rvst" aria-label="${Number(r.stars)||0} out of 5 stars">${STARS(Math.max(1, Math.min(5, Number(r.stars)||0)))}</div><blockquote>${esc(r.text)}</blockquote><figcaption>${esc(r.name)}</figcaption></figure>`).join('')
    : `<p class="hint">Do you learn with me? I'd like to read what you think.</p>`;
  const avg = list.length ? (list.reduce((s,r) => s + (Number(r.stars)||0), 0) / list.length) : 0;
  const a = $('#rvAvg'); if (a) a.textContent = list.length ? `${avg.toFixed(1)} ★ from ${list.length} review${list.length>1?'s':''}` : '';
  const more = $('#rvMore'); if (more) { more.hidden = list.length <= 6 || rvShowAll; more.onclick = () => { rvShowAll = true; drawReviewList(); }; }
}
async function drawReviewForm(){
  const w = $('#rvFormWrap'); if (!w) return;
  if (tid) { w.innerHTML = ''; return; } // reviews are about the owner's lessons
  const u = auth.currentUser;
  if (u && !u.isAnonymous && teacher) { w.innerHTML = `<p class="hint">You're signed in as the teacher. Manage reviews in Settings.</p>`; return; }
  if (u && myReview === null) { try { const s = await db.doc('reviews/' + u.uid).get(); myReview = s.exists ? s.data() : false; } catch(e){ myReview = false; } }
  if (!w.isConnected) return;
  const r = myReview || {};
  w.innerHTML = `<details class="rvform" ${myReview ? '' : ''}><summary class="pri">${myReview ? 'Edit your review' : 'Write a review'}</summary>
    <form id="rvF" class="set" style="margin-top:14px">
      ${myReview && myReview.hidden ? `<p class="hint" style="margin:0">Your review is waiting for the teacher to approve it.</p>` : ''}
      <div><label for="rvN">First name or nickname</label><input id="rvN" maxlength="40" required value="${esc(r.name || myStudent?.name || '')}" placeholder="e.g. Anna"><p class="hint" style="margin:6px 0 0">Everyone can see your name and review. Please don't use your full name.</p></div>
      <fieldset class="stars"><legend>Your rating</legend>${[5,4,3,2,1].map(n => `<input type="radio" name="rvS" id="rvS${n}" value="${n}" ${Number(r.stars)===n?'checked':''} required><label for="rvS${n}" title="${n} star${n>1?'s':''}">★</label>`).join('')}</fieldset>
      <div><label for="rvT">Your review</label><textarea id="rvT" rows="4" maxlength="600" minlength="3" required placeholder="What do you like about the lessons?">${esc(r.text || '')}</textarea></div>
      <div class="bar"><button class="pri" type="submit" id="rvB">${myReview ? 'Update review' : 'Post review'}</button>${myReview ? '<button class="ghost" type="button" id="rvDel">Delete my review</button>' : ''}<span class="hint" id="rvMsg" role="status"></span></div>
    </form></details>`;
  $('#rvF').onsubmit = async e => {
    e.preventDefault();
    const name = $('#rvN').value.trim().replace(/\s+/g,' ').slice(0,40), text = $('#rvT').value.trim().slice(0,600);
    const stars = Number((document.querySelector('input[name=rvS]:checked') || {}).value || 0);
    if (!name || text.length < 3 || !stars) return;
    const btn = $('#rvB'), msgEl = $('#rvMsg');
    const show = t => { if (msgEl.isConnected) msgEl.textContent = t; else say(t, 5000); };
    btn.disabled = true; msgEl.textContent = 'Posting…';
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      const id = auth.currentUser.uid;
      const approve = site.approveReviews !== false;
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
    <label class="chk"><input type="checkbox" id="rvApprove" ${site.approveReviews !== false ? 'checked' : ''}> Approve new reviews before they appear on the home page</label>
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
    <p class="hint" style="margin:0">A personal code belongs to one student. They use it instead of the group code, and you can give homework to that student alone. On a new phone, students use the own code on their class page, and all their work opens there. You can see it in their report. Put them in a group, or give them their own one-to-one group.</p>
    ${list.length ? `<div class="scroll"><table class="gb"><thead><tr><th>Student</th><th>Group</th><th>Code</th><th></th></tr></thead><tbody>
      ${list.map(([pid, p]) => `<tr data-p="${esc(pid)}"><td><b>${esc(p.name)}</b></td><td>${esc(gName(p.group))}</td><td class="codecell">${esc(p.code)}</td>
      <td><div class="bar" style="margin:0;flex-wrap:nowrap"><button class="ghost pCopy">Copy link</button><button class="ghost pNew">New code</button><button class="ghost pDel">Delete</button></div></td></tr>`).join('')}
    </tbody></table></div>` : ''}
    <form class="bar" id="pAdd"><div class="grow"><label for="pN">First name or nickname</label><input id="pN" maxlength="40" placeholder="e.g. Anna"></div>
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
const mid = () => myStudent?.as || me; // whose work this device uses
const mySid = () => myStudent?.pid || mid();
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
  root.innerHTML = `<main><div class="bar"><h1 class="grow">Homework</h1><button class="pri" id="hNew">New homework</button></div>
  <div id="hwEdWrap"></div>
  ${list.length ? `<div class="tgrid">${list.map(h => {
    const who = hwAssignees(h), done = who.filter(w => hwSubs.get(subId(h.id, w.sid))?.status === 'submitted').length, marked = who.filter(w => hwGrades.has(subId(h.id, w.sid))).length;
    const over = h.due && h.due < todayStr();
    return `<div class="tr hwk"><div><h3>${esc(h.title)}</h3><span class="hint"><b>${esc(dueTxt(h.due))}</b>${over ? ' (past due)' : ''}, ${(h.qs||[]).length} questions. For ${esc(assignLabel(h))}</span></div>
      <div><span class="prog"><b style="width:${who.length ? done/who.length*100 : 0}%"></b></span><span class="hint">${done} of ${who.length} handed in, ${marked} marked</span></div>
      <div class="row"><button class="${done > marked ? 'red' : 'ghost'} sm" data-hopen="${esc(h.id)}">${done > marked ? 'Mark' : 'Open'}</button><button class="ghost sm" data-hedit="${esc(h.id)}">Edit</button><button class="ghost sm" data-hdel="${esc(h.id)}">Delete</button></div></div>`; }).join('')}</div>`
  : `<div class="empty">No homework yet. Press <b>New homework</b>, or open a task's menu and choose "Set as homework".</div>`}</main>`;
  $('#hNew').onclick = () => openHwEditor({id: uid(), title: '', ins: '', due: '', groups: curGroup ? [curGroup] : [], pids: [], qs: [{t:'write', p:'', pts:5}]});
  root.querySelectorAll('[data-hopen]').forEach(b => b.onclick = () => { location.hash = 'hw-' + b.dataset.hopen; });
  root.querySelectorAll('[data-hedit]').forEach(b => b.onclick = () => openHwEditor(structuredClone(homework.get(b.dataset.hedit))));
  root.querySelectorAll('[data-hdel]').forEach(b => b.onclick = () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? Delete'; b.className = 'red sm'; return; }
    const oldQs = homework.get(b.dataset.hdel)?.qs; homework.delete(b.dataset.hdel); gcPics(oldQs);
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
  hwEditing.qs = parseQs($('#hqs')); hold('draftH', hwEditing);
}
/* the day of the group's next lesson, or a week from now */
const nextDue = () => { const n = nextLesson(groups.get(curGroup)?.sch), d = n && ymd(new Date(n.at)); return d && d > todayStr() ? d : addDay(7); };
function drawHwEditor(){
  const w = $('#hwEdWrap'); if (!w || !hwEditing) return;
  const h = hwEditing;
  w.innerHTML = `<form class="ed" id="hwEd">
    <h2 style="font-size:26px">${homework.has(h.id) ? 'Edit homework' : 'New homework'}</h2>
    <div><label for="hT">Title</label><input id="hT" maxlength="100" value="${esc(h.title)}" placeholder="e.g. Unit 3: comparatives practice"></div>
    <fieldset class="assign"><legend>Give it to</legend>
      <div class="chips">${groupList().map(([id,g]) => `<label class="chk"><input type="checkbox" name="hg" value="${esc(id)}" ${(h.groups||[]).includes(id)?'checked':''}> ${esc(g.name)}${g.level?' ('+esc(g.level)+')':''}</label>`).join('')}</div>
      ${profiles.size ? `<div class="hint" style="margin:8px 0 4px">Or individual students (personal codes):</div><div class="chips">${[...profiles.entries()].sort((a,b)=>(a[1].name||'').localeCompare(b[1].name||'')).map(([pid,p]) => `<label class="chk"><input type="checkbox" name="hp" value="${esc(pid)}" ${(h.pids||[]).includes(pid)?'checked':''}> ${esc(p.name)}</label>`).join('')}</div>` : ''}
    </fieldset>
    <div><label for="hD">Hand in by</label><div class="bar duer"><input id="hD" type="date" value="${esc(h.due)}">${[['Tomorrow', addDay(1)], ['In 3 days', addDay(3)], ['In a week', addDay(7)], ['No date', '']].map(([n, v]) => `<button type="button" class="ghost sm" data-due="${v}">${n}</button>`).join('')}</div></div>
    <details class="hwq" ${h.ready ? '' : 'open'}><summary>Look at or change the ${(h.qs||[]).length} question${(h.qs||[]).length === 1 ? '' : 's'}</summary><div class="hwqb">
    <div><label for="hI">Instructions</label><input id="hI" maxlength="300" value="${esc(h.ins)}" placeholder="e.g. Do it before Thursday's lesson."></div>
    <div><label for="hTx">Reading text (optional, shown in its own box above the questions)</label><textarea id="hTx" rows="5" placeholder="Paste a story or text here, if the questions are about a reading.">${esc(h.text||'')}</textarea></div>
    ${pasteHTML(groups.get(h.groups?.[0])?.level)}
    <div id="hqs" style="display:grid;gap:12px">${(h.qs||[]).map((q,i) => qEditor(q,i)).join('')}</div>
    ${ADDQ}
    </div></details>
    <div class="bar"><button class="pri" type="submit">${homework.has(h.id) ? 'Save homework' : 'Give homework'}</button><button class="ghost" type="button" id="hX">Cancel</button><span class="hint" id="hMsg"></span></div>
  </form>`;
  const ed = $('#hwEd');
  ed.querySelectorAll('[data-due]').forEach(b => b.onclick = () => { $('#hD').value = b.dataset.due; snapshotHw(); });
  ed.querySelector('.hwq').addEventListener('toggle', e => { h.ready = e.target.open ? 0 : 1; });
  ed.addEventListener('input', snapshotHw); ed.addEventListener('change', snapshotHw);
  bindPaste(ed, r => { snapshotHw(); if (r.title && !hwEditing.title.trim()) hwEditing.title = r.title; hwEditing.qs = [...hwEditing.qs.filter(q => !blankQ(q)), ...r.qs]; drawHwEditor(); });
  ed.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { snapshotHw(); const ty = b.dataset.add; hwEditing.qs.push(NEWQ[ty]()); drawHwEditor(); $('#hqs').lastElementChild?.querySelector('.qp')?.focus(); });
  ed.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { snapshotHw(); hwEditing.qs.splice(Number(b.dataset.rm), 1); drawHwEditor(); });
  ed.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { snapshotHw(); const i = Number(b.dataset.up); if (i > 0) { [hwEditing.qs[i-1], hwEditing.qs[i]] = [hwEditing.qs[i], hwEditing.qs[i-1]]; drawHwEditor(); } });
  ed.querySelectorAll('.qt').forEach(s => s.onchange = () => { snapshotHw(); const q = hwEditing.qs[Number(s.dataset.i)]; if (q.t === 'mc' && !(q.o || []).length) { q.o = ['','','']; q.k = 0; } drawHwEditor(); });
  ed.onsubmit = async e => {
    e.preventDefault(); snapshotHw();
    const h = hwEditing, msg = $('#hMsg');
    if (!h.title.trim()) { msg.textContent = 'Give the homework a title.'; $('#hT').focus(); return; }
    if (!h.groups.length && !h.pids.length) { msg.textContent = 'Choose at least one group or student.'; return; }
    if (!h.qs.length) { msg.textContent = 'Add at least one question.'; return; }
    const bad = qProblem(h.qs); if (bad) { msg.textContent = bad; ed.querySelector('.hwq').open = true; return; }
    const d = {id: h.id, title: h.title.trim(), ins: h.ins.trim(), text: (h.text||'').trim(), hideAns: !!h.hideAns, due: h.due || '', groups: h.groups, pids: h.pids, qs: h.qs, created: h.created || Date.now(), updated: Date.now()};
    const n = [...hwSubs.values()].filter(x => x.hw === h.id && x.a?.length).length;
    if (n && moved(homework.get(h.id)?.qs, d.qs)) { const r = await askMoved(n); if (r === null) return; if (r === 0) { d.id = uid(); d.title += ' (new)'; d.created = Date.now(); } }
    const oldQs = homework.get(d.id)?.qs; write('homework/' + d.id, d); homework.set(d.id, d); setTimeout(() => gcPics(oldQs));
    hwEditing = null; hold('draftH'); renderHomeworkT(); say('Homework saved. Students see it under Homework.', 4000);
  };
  $('#hX').onclick = () => { const q = hwEditing.qs; hwEditing = null; hold('draftH'); gcPics(q); w.innerHTML = ''; };
}

/* ================ HOMEWORK: teacher marking ================ */
function renderHwMark(hid){
  const h = homework.get(hid);
  if (!h) { root.innerHTML = skel('homework'); return; }
  const who = hwAssignees(h), drafts = new Map();
  if ($('#hwCards')?.dataset.h === hid) document.querySelectorAll('#hwCards .sc[data-dirty]').forEach(el => drafts.set(el.dataset.sid, [...el.querySelectorAll('input')].map(i => i.value)));
  root.innerHTML = `<main><div class="bar"><a href="#homework" class="hint">← All homework</a></div>
    <div class="bar"><div class="grow"><h1>${esc(h.title)}</h1><div class="hint">${esc(dueTxt(h.due))} · for ${esc(assignLabel(h))}</div></div>
    <button class="ghost" id="hKey">${hwKeyOn ? 'Hide answer key' : 'Show answer key'}</button><button class="ghost" id="hSA" title="Whether students see the right answers next to their mistakes after you mark">Students see answers: ${h.hideAns ? 'Off' : 'On'}</button>
    <button class="red" id="hAuto">Return all marks</button></div>
    ${hwKeyOn ? `<div class="passage keybox"><div class="ptag">Answer key</div>${passageHTML(h) ? '' : ''}<ol>${(h.qs||[]).map(q => `<li>${esc(q.p)} <b>${q.t==='write' ? '(marked by you)' : esc(showAns(q))}</b></li>`).join('')}</ol></div>` : ''}
    <div class="cards hwcards" id="hwCards" data-h="${esc(hid)}">${who.length ? '' : '<div class="empty">No students in the chosen groups yet.</div>'}</div></main>`;
  const box = $('#hwCards');
  const items = () => who.map(w => { const sub = hwSubs.get(subId(hid, w.sid)), g = hwGrades.get(subId(hid, w.sid)); return {sid: w.sid, name: w.name, st: g ? 'done' : sub?.status === 'submitted' ? 'sub' : sub ? 'work' : 'none', txt: g ? `${g.score}/${g.max}` : sub?.status === 'submitted' ? 'To mark' : sub ? 'Started' : w.notJoined ? 'Not joined' : 'Not started'}; });
  who.forEach(w => { const el = hwCard(h, w), v = drafts.get(w.sid); box.append(el); if (v) { const ins = el.querySelectorAll('input'); if (ins.length === v.length) { ins.forEach((i, j) => i.value = v[j]); el.dataset.dirty = 1; ins[0].dispatchEvent(new Event('input')); } } });
  deck(box, 'hw:' + hid, items()); box._next = sid => deckNext(box, 'hw:' + hid, items(), sid);
  $('#hKey').onclick = () => { hwKeyOn = !hwKeyOn; renderHwMark(hid); };
  $('#hSA').onclick = () => { const d = {...h, hideAns: !h.hideAns, updated: Date.now()}; write('homework/' + hid, d); homework.set(hid, d); say(d.hideAns ? 'Students will not see the right answers.' : 'Students will see the right answers after you mark.', 3500); renderHwMark(hid); };
  const ba = $('#hAuto'); if (ba) ba.onclick = () => {
    let n = 0, wait = 0; deckBusy = true;
    for (const el of [...box.querySelectorAll('.sc.sub')]) { if (blankMark(el)) { wait++; continue; } el.querySelector('.ret').click(); n++; }
    deckBusy = false; deck(box, 'hw:' + hid, items());
    say((n ? `Returned marks to ${n} student${n>1?'s':''}.` : wait ? '' : 'No new hand-ins to mark.') + (wait ? ` ${wait} student${wait === 1 ? '' : 's'} still need${wait === 1 ? 's' : ''} points for the writing.` : ''), 5000);
  };
}
function hwCard(h, w){
  const sid = w.sid, sub = hwSubs.get(subId(h.id, sid)), g = hwGrades.get(subId(h.id, sid));
  const el = document.createElement('div'); el.dataset.sid = sid; el.className = 'sc' + (g ? ' done' : sub?.status === 'submitted' ? ' sub' : '');
  const st = g ? 'Marked' : sub?.status === 'submitted' ? 'Handed in' + (isLate(h.due, sub.at) ? ' (late)' : '') : sub ? 'Started' : w.notJoined ? 'Has not joined yet' : 'Not started';
  el.innerHTML = `<header><b class="nm"></b><span class="pill ${g ? 'g' : sub?.status === 'submitted' ? 's' : sub ? 'w' : ''}">${esc(st)}</span></header>
    ${sub ? `<div class="rows">${(h.qs||[]).map(qaRow).join('')}</div>${cardFoot}` : '<p class="hint">Nothing to mark yet.</p>'}`;
  el.querySelector('.nm').textContent = w.name;
  if (!sub) return el;
  bindCard(el);
  (h.qs||[]).forEach((q,i) => {
    const row = el.querySelectorAll('.qa')[i], a = (sub.a||[])[i], at = ansText(q, a), m = autoMark(q, a);
    const span = row.querySelector('.ans'); span.textContent = at || '—'; span.classList.toggle('blank', !at);
    if (m !== null && at) { const k = document.createElement('span'); k.className = 'mk ' + (m ? 'y' : 'n'); k.textContent = m ? ' ✓' : ' ✗'; span.append(k);
      if (!m && keyText(q)) { const kk = document.createElement('span'); kk.className = 'hint'; kk.textContent = ' (' + showAns(q) + ')'; span.append(kk); } }
    row.querySelector('input').value = g && g.m ? (g.m[i] ?? '') : (m === null ? (at ? '' : 0) : autoPts(q, a));
    row.classList.toggle('right', m === true && Number(row.querySelector('input').value) === pts(q));
  });
  el.addEventListener('input', e => { el.dataset.dirty = 1; if (e.target.dataset) e.target.dataset.dirty = 1; mkSave(h.id + '|' + sid, el); });
  el.querySelector('.cm').value = g?.c || '';
  el.querySelector('.stamp').textContent = g ? `${g.score}/${g.max}` : '';
  const sum = () => { let s = 0, blank = 0; el.querySelectorAll('.qa input').forEach(i => { if (i.value === '') blank++; else s += Number(i.value)||0; }); el.querySelector('.sum').textContent = `Total ${s} / ${maxOf(h)}` + (blank ? ` · ${blank} to mark` : ''); foldCard(el); };
  { const d = mkAll()[h.id + '|' + sid], ins = el.querySelectorAll('input'); if (d?.length === ins.length) { ins.forEach((i, j) => { if (d[j] !== null) { i.value = d[j]; i.dataset.dirty = 1; } }); el.dataset.dirty = 1; } }
  el.querySelectorAll('.qa input').forEach(i => i.addEventListener('input', sum)); sum();
  el.querySelector('.ret').onclick = () => {
    const b = blankMark(el); if (b) { b.focus(); el.querySelector('.sum').textContent = 'Give points for the writing first (0 is fine).'; return; }
    delete el.dataset.dirty; mkSave(h.id + '|' + sid);
    const m = [...el.querySelectorAll('.qa input')].map((i, ix) => Math.max(0, Math.min(pts(h.qs[ix]), Number(i.value) || 0)));
    const d = {hw: h.id, owner: sid, m, score: m.reduce((a,b)=>a+b,0), max: maxOf(h), c: el.querySelector('.cm').value.trim(), at: Date.now()};
    write('hwgrades/' + subId(h.id, sid), d); hwGrades.set(subId(h.id, sid), d);
    el.querySelector('.stamp').textContent = `${d.score}/${d.max}`; el.className = 'sc done cur'; const p = el.querySelector('header .pill'); p.textContent = 'Marked'; p.className = 'pill g';
    el.parentElement?._next?.(sid);
  };
  return el;
}

/* ================ HOMEWORK: student ================ */
let stuHw = new Map(), hwSaveT = null, hwShown = null, hwDrawn = 0, hwStale = false, hwOut = false;
function myHwList(){ return [...stuHw.values()].sort((a,b) => (a.due||'9').localeCompare(b.due||'9')); }
function hwStatus(h){
  const sid = mySid(), sub = hwSubs.get(subId(h.id, sid)), g = hwGrades.get(subId(h.id, sid));
  if (g) return {k:'g', t:`Marked ${g.score}/${g.max}`};
  if (sub?.status === 'submitted') return {k:'s', t:'Handed in'};
  if (h.due && h.due < todayStr()) return {k:'n', t:'Overdue'};
  if (sub) return {k:'w', t:'Started'};
  return {k:'', t:'To do'};
}
const hwRow = h => { const s = hwStatus(h); return `<a class="hwitem" href="#hw-${esc(h.id)}"><div class="grow"><b>${esc(h.title)}</b><div class="hint">${h.due ? 'Due ' : ''}${esc(fmtDue(h.due))} · ${(h.qs||[]).length} questions</div></div><span class="pill ${s.k === 'n' ? 'late' : s.k}">${esc(s.t)}</span></a>`; };
function renderStudentHomework(){
  if (view() !== 'homework') return;
  const list = myHwList();
  root.innerHTML = `<main><div class="st"><h1>Your homework</h1>
    ${list.length ? `<div class="hwlist">${list.map(hwRow).join('')}</div>`
    : `<div class="empty">No homework right now. <a href="#practice">Practise something</a> instead?</div>`}</div></main>`;
}
function renderStudentHw(hid){
  const h = stuHw.get(hid);
  if (!h) { root.innerHTML = `<main><div class="st"><p class="hint">Loading… If this stays, the homework may have been removed.</p><a href="#homework">← Back to homework</a></div></main>`; return; }
  flushSave(); hwShown = hid; hwDrawn = h.updated || 0;
  const sid = mySid(), sub = hwSubs.get(subId(hid, sid)) || {}, a = sub.a ? [...sub.a] : [];
  root.innerHTML = `<main><div class="st"><a href="#homework" class="hint">← All homework</a>
    <div class="sth" style="margin-top:14px"><h2>${esc(h.title)}</h2><p style="margin:12px 0 0">${esc(dueTxt(h.due))}${h.ins ? '. ' + esc(h.ins) : ''}</p><span class="sthf" aria-hidden="true">${face('hi', 92)}</span></div>
    ${passageHTML(h)}
    <div id="hres"></div>
    ${progHTML(h)}
    <form id="hf">${(h.qs||[]).map((q,i) => sqHTML(q, i, a[i])).join('')}
    <div class="bar"><button class="pri" type="submit" id="hSub">Hand in</button><span class="save" id="hSave" role="status"></span></div></form></div></main>`;
  const f = $('#hf');
  const collect = () => (h.qs||[]).map((q,i) => { if (q.t === 'mc') { const c = f.querySelector(`input[name="q${i}"]:checked`); return c ? Number(c.value) : null; } return f.querySelector(`#a${i}`)?.value ?? ''; });
  const diff = changes(f, collect, h.qs, a), path = 'hwsubs/' + subId(hid, sid);
  const save = status => { const cur = hwSubs.get(subId(hid, sid)) || {}, {c, aq} = diff(), now = Date.now(), d = {hw: hid, owner: sid, name: myStudent?.name || '', aq, status, updated: now, at: status === 'submitted' ? now : (cur.at || null)}; notSent.delete(path);
    hwSubs.set(subId(hid, sid), {...cur, ...d, aq: {...cur.aq, ...aq}, a: c}); patch(path, d); updateStudentHw(); };
  bindProg(root, f, collect); stepper(f, collect);
  f.addEventListener('input', () => { $('#hSave').textContent = 'Saving…'; clearTimeout(hwSaveT); flushFn = () => { clearTimeout(hwSaveT); save('working'); }; hwSaveT = setTimeout(flushSave, 800); });
  formKeys(f);
  f.onsubmit = async e => { e.preventDefault(); flushSave(); const cur = hwSubs.get(subId(hid, sid)); if (cur?.status !== 'submitted' && !(await blanksOk(f, h.qs, collect()))) return; const undo = cur?.status === 'submitted'; if (!undo) { cheer1.set(path, () => handedIn('h_' + hid)); handTick($('#hSub')); } save(undo ? 'working' : 'submitted'); };
  updateStudentHw();
}
function updateStudentHw(){
  const hid = hwShown, h = stuHw.get(hid), f = $('#hf'); if (!h || !f || view() !== 'hw-' + hid) return;
  const sid = mySid(), sub = hwSubs.get(subId(hid, sid)) || {}, g = hwGrades.get(subId(hid, sid));
  const refused = !g && notSent.has('hwsubs/' + subId(hid, sid)), locked = !!g || (sub.status === 'submitted' && !refused);
  f.querySelectorAll('input,textarea,.tok,.kb').forEach(x => x.disabled = locked); f.classList.toggle('done', locked); f._step?.();
  const b = $('#hSub'), sv = $('#hSave');
  if (g) { b.hidden = true; sv.textContent = ''; }
  else if (refused) { b.hidden = false; b.textContent = 'Try again'; b.className = 'pri'; sv.textContent = 'Not sent. Your answers are still here.'; }
  else if (sub.status === 'submitted') { b.hidden = false; b.textContent = 'Change my answers'; b.className = 'ghost'; sv.textContent = saving('hwsubs/' + subId(hid, sid)) ? 'Sending…' : 'Handed in ✓' + (isLate(h.due, sub.at) ? ' (after the due date)' : '') + ' Your teacher will mark it.'; }
  else { b.hidden = false; b.textContent = 'Hand in'; b.className = 'pri'; if (/Handed in|Sending|Not sent/.test(sv.textContent)) sv.textContent = ''; }
  const res = $('#hres');
  if (g) {
    if (res.dataset.k !== hid + g.at) { res.dataset.k = hid + g.at; res.innerHTML = resHTML(g, hid + g.at); }
    res.querySelector('.cm').textContent = g.c || (g.score === g.max ? 'Excellent, full marks!' : 'Marked. Check the corrections below.');
    (h.qs||[]).forEach((q,i) => { const w = f.querySelector(`.sq[data-i="${i}"] .fbw`); if (!w) return; fbHTML(w, q, (sub.a || [])[i], g.m ? g.m[i] : 0, !h.hideAns); });
  } else { res.innerHTML = ''; delete res.dataset.k; }
}
document.addEventListener('saved', e => { if (!teacher && String(e.detail).startsWith('hwsubs/')) { const sv = $('#hSave'); if (sv && sv.textContent === 'Saving…' && !flushFn) sv.textContent = 'Saved'; updateStudentHw(); } });

/* ================ LIVE QUIZ RACE + TEAM BATTLE ================ */
const QCOL = [['#d8231a','▲'],['#1d4ed8','◆'],['#a87205','●'],['#138a4b','■'],['#7c3aed','★'],['#0e7490','✚']];
const TEAMS = [{n:'Red', c:'#d8231a'}, {n:'Blue', c:'#1d4ed8'}, {n:'Gold', c:'#b8860b'}, {n:'Green', c:'#138a4b'}];
let myGAReady = false, games = new Map(), gameAns = new Map(), myGame = null, myGA = null, quizTimer = null, qSeenAt = {}, qPause = {}, qDraft = {}, gameHostDraw = null;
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
  const all = (t.qs || []).length; if (g.n < all) say(`${g.n} of ${all} questions are in this game. Games use only multiple choice and gap questions.`, 9000);
  location.hash = 'quiz';
}
function setGame(patch){ if (patch.state) sfx({question:'go', reveal:'end', final:'win'}[patch.state]); const g = {...games.get(curGroup), ...patch, t: Date.now()}; games.set(curGroup, g); write('game/' + curGroup, g); renderQuizHost(); }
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
/* The game runs by itself: answer shown when everyone has answered (or time is up), next question after REVEAL_MS.
   pausedAt is set while it is paused; resuming moves the clocks on by the length of the pause. */
const REVEAL_MS = 3000; let hostId = null;
function quizPause(){
  const g = games.get(curGroup); if (!g || !['question','reveal','board'].includes(g.state)) return;
  if (!g.pausedAt) return setGame({pausedAt: Date.now()});
  if (g.state === 'board') return quizNext();
  const d = Date.now() - g.pausedAt; setGame({pausedAt: null, qAt: (g.qAt || 0) + d, sAt: (g.sAt || 0) + d});
}
function quizNext(){
  const g = games.get(curGroup); if (!g) return;
  if (g.state === 'lobby') {
    let patch = {state: 'question', qi: 0, qAt: Date.now(), pausedAt: null};
    if (g.mode === 'teams' && !Object.keys(g.teams || {}).length) Object.assign(patch, makeTeams(g));
    return setGame(patch);
  }
  if (g.state === 'question') return setGame({state: 'reveal', sAt: Date.now(), pausedAt: null, key: quizQs(tasks.get(g.taskId))[g.qi]?.k ?? '', ...publishScores(g, g.qi)});
  if (g.state === 'reveal' || g.state === 'board') return g.qi + 1 < g.n ? setGame({state: 'question', qi: g.qi + 1, qAt: Date.now(), pausedAt: null}) : setGame({state: 'final', pausedAt: null, ...publishScores(g, g.qi)});
}
function teamBarsHTML(ts, big){
  const max = Math.max(1, ...ts.map(t => t.s));
  return `<div class="tb ${big ? 'big' : ''}">${[...ts].sort((a,b) => b.s - a.s).map(t => `<div class="tb-row"><span class="tb-name" style="--c:${t.c}">Team ${esc(t.n)}</span><span class="tb-track"><b style="width:${Math.max(3, t.s / max * 100)}%;background:${t.c}"></b></span><span class="tb-s">${t.s}${t.last ? `<small> +${t.last}</small>` : ''}</span></div>`).join('')}</div>`;
}
function renderQuizHost(){
  if (view() !== 'quiz') { clearInterval(quizTimer); quizTimer = null; return; }
  let g = games.get(curGroup);
  if (!g || g.state === 'off') { root.innerHTML = `<main><div class="empty">No game running for this group. On <a href="#tasks">Tasks</a>, press <b>Game</b> on a task.</div></main>`; return; }
  const fill = fillTeams(g); if (fill) { setGame(fill); return; }
  if (hostId !== g.id) { hostId = g.id; // coming back to a game left open earlier: wait for the teacher
    if (!g.pausedAt && ((g.state === 'question' && Date.now() - g.qAt > g.dur * 1000 + 5000) || (g.state === 'reveal' && Date.now() - (g.sAt || g.t || 0) > REVEAL_MS + 7000))) { setGame({pausedAt: Date.now()}); return; } }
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
      <div class="qz-in"><div class="qr">${qrSVG(joinURL(gcode()))}</div><p class="qz-join">Scan the code, or go to <b>${esc(link)}</b> and type <b class="qz-code">${esc(gcode())}</b></p></div>
      ${lobbyPlayers}
      <p class="qz-count"><b>${players.length}</b> player${players.length === 1 ? '' : 's'} ready · ${g.n} questions · ${g.dur} seconds each · ${MAXP} points down to 1 for a right answer${isT ? ` · ${g.nt} teams` : ''}</p></div>`;
  } else if (g.state === 'question' && q) {
    const answered = players.filter(p => p.ans[g.qi] !== undefined).length;
    body = `<div class="qz-q"><div class="qz-top"><span>Question ${g.qi + 1} of ${g.n}</span><span class="qz-tleft" id="qzT">${g.dur}</span><span>${answered} / ${players.length} answered</span></div>
      <div class="qz-timebar"><b id="qzBar"></b></div>
      ${picHTML(q)}<h1 class="qz-prompt">${esc(q.p).replace(GAP, '<span class="qz-gap">_____</span>')}</h1>
      ${q.t === 'mc' ? `<div class="qz-opts">${(q.o||[]).map((o,i) => `<div class="qz-opt" style="--c:${QCOL[i % 6][0]}"><span class="qz-sh">${QCOL[i % 6][1]}</span>${esc(o)}</div>`).join('')}</div>` : `<p class="qz-type">Type your answer on your phone</p>`}</div>`;
  } else if (g.state === 'reveal' && q) {
    const counts = (q.o || []).map((_, i) => players.filter(p => p.ans[g.qi] && Number(p.ans[g.qi].a) === i).length);
    const right = players.filter(p => p.ans[g.qi] && autoMark(q, p.ans[g.qi].a)).length;
    body = `<div class="qz-q"><div class="qz-top"><span>Question ${g.qi + 1} of ${g.n}</span>${face(players.length ? moodFor(right / players.length) : 'hi', 64)}<span id="qzAuto"></span><span>${right} of ${players.length} got it right</span></div>
      ${picHTML(q)}<h1 class="qz-prompt">${esc(q.p).replace(GAP, `<span class="qz-gap ok">${esc(keyText(q))}</span>`)}</h1>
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
  const canPause = ['question','reveal'].includes(g.state) || (g.state === 'board' && !last);
  root.innerHTML = `<main class="qz-wrap"><div class="qz-stage ${g.pausedAt && g.state !== 'board' ? 'paused' : ''}">${body}</div>
    <div class="bar qz-ctrl">${canPause && g.state !== 'board' ? `<button class="red" id="qzPause">${g.pausedAt ? 'Continue' : 'Pause'}</button>` : ''}${btn ? `<button class="${canPause && g.state !== 'board' ? 'ghost' : 'pri'}" id="qzNext">${btn}</button>` : ''}
      ${g.state === 'reveal' ? `<button class="ghost" id="qzBoard">${isT ? 'Team scores' : 'Leaderboard'}</button>` : ''}
      ${g.state === 'lobby' && isT ? `<button class="ghost" id="qzMake">${teamsMade ? 'Shuffle teams' : 'Make teams'}</button><label class="chk">Teams <select id="qzNt">${[2,3,4].map(n => `<option ${n === g.nt ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
      ${g.state === 'lobby' ? `<label class="chk">Seconds per question <select id="qzDur">${[10,15,20,30,45].map(s => `<option ${s === g.dur ? 'selected' : ''}>${s}</option>`).join('')}</select></label>` : ''}
      ${g.state === 'final' ? '<button class="pri" id="qzAgain">Play again</button>' : ''}
      <button class="ghost" id="qzFs">Full screen</button><button class="ghost" id="qzMu" aria-label="Sound on or off">${ic(muted() ? 'volume-x' : 'volume-2')}</button><button class="ghost" id="qzEnd">${g.state === 'final' ? 'Close game' : 'End game'}</button>
      <span class="hint">${g.state === 'lobby' ? 'The game goes to the next question by itself. You can pause it.' : g.state === 'final' ? '' : 'Space = next, P = pause'}</span></div></main>`;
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
  $('#qzPause')?.addEventListener('click', quizPause);
  $('#qzBoard')?.addEventListener('click', () => setGame({state: 'board', pausedAt: Date.now()})); // stays until the teacher goes on
  $('#qzMake')?.addEventListener('click', () => { if (!players.length) { say('Wait for players to join first.', 3000); return; } setGame(makeTeams(games.get(curGroup))); });
  $('#qzNt')?.addEventListener('change', e => { const nt = Number(e.target.value); const g2 = {...games.get(curGroup), nt}; setGame(Object.keys(g2.teams || {}).length ? {nt, ...makeTeams(g2)} : {nt}); });
  $('#qzDur')?.addEventListener('change', e => setGame({dur: Number(e.target.value)}));
  $('#qzAgain')?.addEventListener('click', () => startQuiz(g.taskId, g.dur, g.mode));
  $('#qzEnd').onclick = e => { const b = e.currentTarget; if (g.state !== 'final' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? End game'; return; } write('game/' + curGroup, {...g, state: 'off'}); games.set(curGroup, {...g, state: 'off'}); location.hash = lesOn(live.les) ? 'lesson' : 'live'; };
  $('#qzMu').onclick = e => { setMuted(!muted()); e.currentTarget.innerHTML = ic(muted() ? 'volume-x' : 'volume-2'); };
  $('#qzFs').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch(e){} };
  clearInterval(quizTimer); quizTimer = null;
  if (g.pausedAt) { // clocks stand still
    if (g.state === 'question') { const left = Math.max(0, g.dur - (g.pausedAt - g.qAt) / 1000); $('#qzT').textContent = Math.ceil(left); $('#qzBar').style.width = (left / g.dur * 100) + '%'; }
    return;
  }
  if (g.state === 'reveal') {
    const tick = () => {
      const left = REVEAL_MS - (Date.now() - (g.sAt || g.t || 0)), el = $('#qzAuto'); if (el) el.textContent = `${last ? 'Results' : 'Next'} in ${Math.max(1, Math.ceil(left / 1000))}`;
      if (left <= 0) { clearInterval(quizTimer); quizTimer = null; const cur = games.get(curGroup); if (cur && cur.id === g.id && cur.state === 'reveal' && cur.qi === g.qi && !cur.pausedAt) quizNext(); }
    };
    if (Date.now() - (g.sAt || g.t || 0) >= REVEAL_MS) setTimeout(tick); else { quizTimer = setInterval(tick, 100); tick(); }
  }
  if (g.state === 'question') {
    let lastS = 99;
    const tick = () => {
      const left = Math.max(0, g.dur - (Date.now() - g.qAt) / 1000), sec = Math.ceil(left); if (sec <= 5 && sec > 0 && sec !== lastS) sfx('tick'); lastS = sec;
      const el = $('#qzT'), bar = $('#qzBar'); if (el) el.textContent = Math.ceil(left); if (bar) bar.style.width = (left / g.dur * 100) + '%';
      const ps = gamePlayers(g), done = ps.length && ps.every(p => p.ans[g.qi] !== undefined);
      if (left <= 0 || done) { clearInterval(quizTimer); quizTimer = null; const cur = games.get(curGroup); if (cur && cur.id === g.id && cur.state === 'question' && cur.qi === g.qi && !cur.pausedAt) quizNext(); }
    };
    quizTimer = setInterval(tick, 250); tick(); // in this order: tick() can move the game on and start the next timer
  }
}
document.addEventListener('keydown', e => { if (teacher && view() === 'quiz' && (e.key === ' ' || e.key === 'Enter') && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) { e.preventDefault(); quizNext(); }
  if (teacher && view() === 'quiz' && /^p$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) quizPause(); });
/* ---- student ---- */
function gameActive(){ return myGame && myGame.state && myGame.state !== 'off' && tasks.has(myGame.taskId) && Date.now() - Math.max(myGame.t || 0, myGame.at || 0) < 6 * 3600e3 && !(myGame.state === 'final' && live.taskId && (live.at || 0) > (myGame.t || myGame.at || 0)); }
function ensureGameJoin(){
  if (!gameActive() || !myStudent || !myGAReady) return; // wait for answers already saved, so a reload cannot wipe them
  if (myGA && myGA.game === myGame.id) return;
  myGA = {owner: mid(), gid: myStudent.group, game: myGame.id, name: myStudent.name || 'Player', ans: {}};
  write('gameans/' + myStudent.group + '__' + mid(), myGA);
}
function renderStudentGame(){
  const g = myGame, t = tasks.get(g.taskId), qs = quizQs(t); let q = qs[g.qi]; if (q && ['reveal','board'].includes(g.state) && g.key !== undefined) q = {...q, k: g.key};
  const isT = g.mode === 'teams', myT = isT ? (g.teams || {})[mid()] : undefined, team = myT !== undefined ? TEAMS[myT] : null;
  const sc = (g.scores || {})[mid()], tsc = team ? (g.teamScores || [])[myT] : null;
  const mine = myGA && myGA.game === g.id ? (myGA.ans || {})[g.qi] : undefined;
  const sk = g.id + ':' + g.qi;
  if (g.state === 'question') { // a pause does not cost the student any time
    if (g.pausedAt) { qSeenAt[sk] ||= performance.now(); qPause[sk] ||= performance.now(); }
    else if (qPause[sk]) { qSeenAt[sk] += performance.now() - qPause[sk]; delete qPause[sk]; }
  }
  const key = [g.id, g.state, g.qi, g.pausedAt ? 'p' : '', mine ? 1 : 0, myT ?? '-', Object.keys(g.teams || {}).length].join(':');
  if (stuDrawn === key && $('#qzs')) return;
  if (stuDrawn !== key) { const i = $('#qzIn'); if (i && g.state === 'question') qDraft = {k: sk, v: i.value}; }
  stuDrawn = key;
  const teamTag = team ? `<div class="qz-s-team" style="--c:${team.c}">Team ${team.n}</div>` : '';
  const mates = team ? Object.entries(g.roster || {}).filter(([u, r]) => r.t === myT && u !== mid()).map(([, r]) => r.n) : [];
  let html = '';
  if (g.state === 'lobby') html = `<div class="qz-s-wait">${team ? '' : '<div class="dot"></div>'}<h2>You're in, <span id="qzMe"></span>!</h2>
    ${team ? `<p>You're in <b style="color:${team.c}">Team ${team.n}</b>${mates.length ? ' with <span id="qzMates"></span>' : ''}.</p>` : isT ? '<p>Your teacher will put you in a team soon.</p>' : ''}
    <p>Look at the big screen. The game starts soon.</p></div>${t.text ? `<p><b>Read this before the game starts:</b></p>${passageHTML(t)}` : ''}`;
  else if (g.state === 'question' && q) {
    if (!qSeenAt[g.id + ':' + g.qi]) qSeenAt[g.id + ':' + g.qi] = performance.now();
    if (mine !== undefined) html = `<div class="qz-s-wait">${face('think', 84)}<h2>Answer sent!</h2><p>${g.pausedAt ? 'The game is paused.' : 'Waiting for everyone…'}</p></div>`;
    else if (g.pausedAt) html = `<div class="qz-s-wait"><h2>Paused</h2><p>Look at your teacher. Your time has stopped.</p></div>`;
    else html = `<div class="qz-s-q"><div class="qz-top"><span>Question ${g.qi + 1} of ${g.n}</span><span id="qzSL"></span></div><div class="qz-timebar"><b id="qzSB"></b></div>
      ${t.text ? `<details class="qz-txt"><summary>Show the text</summary>${passageHTML(t)}</details>` : ''}
      ${picHTML(q)}<p class="qz-s-prompt">${esc(q.p).replace(GAP, '_____')}</p>
      ${q.t === 'mc' ? `<div class="qz-s-opts">${(q.o||[]).map((o,i) => `<button class="qz-s-opt" data-a="${i}" style="--c:${QCOL[i % 6][0]}"><span class="qz-sh">${QCOL[i % 6][1]}</span><span>${esc(o)}</span></button>`).join('')}</div>`
        : `<form id="qzGap" class="bar"><input id="qzIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your answer" aria-label="Your answer" style="flex:1"><button class="pri">Send</button></form>`}</div>`;
  } else if ((g.state === 'reveal' || g.state === 'board') && q) {
    const ok = mine !== undefined && autoMark(q, mine.a);
    html = `<div class="qz-s-res ${ok ? 'ok' : 'no'}">${face(ok ? 'happy' : 'oops', 104)}<h2>${mine === undefined ? 'Too slow!' : ok ? 'Correct!' : 'Not this time'}</h2>
      ${sc ? `<p class="qz-s-pts">${ok ? '+' + sc.last : '+0'}</p><p>You: <b>${sc.s}</b> points${isT ? '' : ` · you're <b>${ordinal(sc.r)}</b> of ${sc.of}`}</p>` : ''}
      ${tsc ? `<p>Team ${team.n}: <b>${tsc.s}</b> points · <b>${ordinal(tsc.r)}</b> of ${(g.teamScores || []).length}</p>` : ''}
      ${!ok ? `<p>Answer: <b>${esc(keyText(q))}</b></p>` : ''}</div>`;
  } else if (g.state === 'final') {
    if ((isT ? tsc?.r === 1 : sc?.r === 1 && sc.s > 0) && myAnsLoaded && myAns.pr?.wg !== g.id) { practice.award(20, p => { p.win = (p.win || 0) + 1; p.wg = g.id; }); confetti(90); }
    if (isT && tsc) html = `<div class="qz-s-res final" style="background:${team.c}">${face(tsc.r === 1 ? 'proud' : 'happy', 110)}<h2>${tsc.r === 1 ? `Team ${team.n} wins!` : `Team ${team.n} came ${ordinal(tsc.r)}`}</h2><p class="qz-s-pts">${tsc.s}</p><p>team points</p>${sc ? `<p>You scored <b>${sc.s}</b> for your team.</p>` : ''}<p>Great game! Wait for your teacher.</p></div>`;
    else html = `<div class="qz-s-res final">${face(sc && sc.r <= 3 ? 'proud' : 'happy', 110)}<h2>${sc ? (sc.r === 1 ? 'You won!' : `You came ${ordinal(sc.r)}!`) : 'Game over'}</h2>${sc ? `<p class="qz-s-pts">${sc.s}</p><p>points · ${sc.of} players</p>` : ''}<p>Great game! Wait for your teacher.</p></div>`;
  }
  root.innerHTML = `<main><div class="st" id="qzs">${teamTag}<div class="qz-eyebrow">${isT ? 'Team battle' : 'Quiz race'} · ${esc(g.title)}</div>${html}</div></main>`;
  const n = $('#qzMe'); if (n) n.textContent = myStudent?.name || '';
  const m = $('#qzMates'); if (m) m.textContent = mates.join(', ');
  const send = a => {
    const ms = performance.now() - (qSeenAt[g.id + ':' + g.qi] || performance.now());
    myGA = {...myGA, ans: {...(myGA.ans || {}), [g.qi]: {a, ms: Math.round(ms)}}};
    write('gameans/' + myStudent.group + '__' + mid(), myGA); renderStudentGame();
  };
  root.querySelectorAll('.qz-s-opt').forEach(b => b.onclick = () => send(Number(b.dataset.a)));
  const gf = $('#qzGap'); if (gf) { gf.onsubmit = e => { e.preventDefault(); const v = $('#qzIn').value.trim(); if (v) send(v); }; if (qDraft.k === sk) $('#qzIn').value = qDraft.v; $('#qzIn').focus(); }
  clearInterval(quizTimer); quizTimer = null;
  if (g.state === 'question' && mine === undefined && !g.pausedAt) {
    const seen = qSeenAt[g.id + ':' + g.qi];
    const tick = () => { const left = Math.max(0, g.dur - (performance.now() - seen) / 1000); const l = $('#qzSL'), b = $('#qzSB'); if (l) l.textContent = Math.ceil(left) + 's'; if (b) b.style.width = (left / g.dur * 100) + '%'; if (left <= 0) { clearInterval(quizTimer); quizTimer = null; } };
    tick(); quizTimer = setInterval(tick, 250);
  }
}

/* ================ SUBSCRIPTIONS ================ */
let rawTasks = null, rawHw = null, keysIn = false, hwKeysIn = false, moved1 = false;
function setTasks(){
  if (!rawTasks || (teacher && !keysIn)) return; // never show or edit a task without its answers
  tasks = new Map([...rawTasks].map(([id, t]) => [id, unhide(t, keys)]));
  refresh('tasks'); if (teacher) { noNames(); hideOld(); importLibrary(); }
}
function setHomework(){
  if (!rawHw || (teacher && !hwKeysIn)) return;
  homework = new Map([...rawHw].map(([id, t]) => [id, unhide(t, hwKeys)])); refresh('homework'); if (teacher) { hideOld(); if (rawTasks && keysIn) importLibrary(); }
}
/* older review tasks had the student's name in the title */
function noNames(){ if (!got.students) return; const gs = new Set([...groups.values()].map(g => g.name)), ns = new Set([...students.values()].map(s => s.name)); for (const [id, t] of tasks) { const m = /^Review · (.+) · (.+)$/.exec(t.title || ''); if (m && ns.has(m[1]) && !gs.has(m[1])) { const n = {...t, title: `Review · ${m[2]}`}; tasks.set(id, n); write('tasks/' + id, n); } } }
/* tasks saved before the answers were kept apart: move their answers once */
async function hideOld(){
  if (moved1 || !rawTasks || !rawHw || !keysIn || !hwKeysIn) return; moved1 = true;
  for (const [pre, m] of [['tasks/', rawTasks], ['homework/', rawHw]]) for (const [id, t] of [...m]) if (!t.h && t.qs?.length) { try { await db.doc(pre + id).set(t); } catch(e){ console.warn('hide', e); moved1 = false; return; } }
}
const toMap = s => new Map(s.docs.map(d => { const v = d.data(); return [v.id || d.id, {...v, id: v.id || d.id}]; }));
/* student: the answers of one marked task, once the rules allow it */
const askedKey = new Set();
async function getKey(kind, id){
  const m = kind === 'keys' ? keys : hwKeys, tag = kind + id; if (teacher || m.has(id) || askedKey.has(tag)) return; askedKey.add(tag);
  try { const x = await db.doc(kind + '/' + id).get(); if (!x.exists) return; m.set(id, x.data().qs);
    if (kind === 'keys') { if (tasks.has(id)) tasks.set(id, unhide(tasks.get(id), keys)); } else if (stuHw.has(id)) stuHw.set(id, unhide(stuHw.get(id), hwKeys));
    updateStudentStatus(); updateStudentHw(); practiceData();
  } catch(e){ if (e.code !== 'permission-denied') askedKey.delete(tag); }
}
const lostPoints = (t, g) => (t?.qs || []).some((q, i) => (g.m?.[i] ?? pts(q)) < pts(q));
function wantKeys(){ if (teacher) return; for (const [id, g] of Object.entries(myGrade.tasks || {})) { const t = tasks.get(id); if (t?.h && lostPoints(t, g)) getKey('keys', id); } for (const g of hwGrades.values()) { const h = stuHw.get(g.hw); if (h?.h && !h.hideAns && lostPoints(h, g)) getKey('hwkeys', g.hw); } }
function commonSubs(){
  rawTasks = rawHw = null; keysIn = hwKeysIn = false; keys = new Map(); hwKeys = new Map(); askedKey.clear();
  subs.push(db.collection('tasks').onSnapshot(s => { rawTasks = toMap(s); setTasks(); wantKeys(); }, onErr));
  if (teacher) {
    subs.push(db.collection('keys').onSnapshot(s => { keys = new Map(s.docs.map(d => [d.id, d.data().qs || []])); keysIn = true; setTasks(); }, onErr));
    subs.push(db.collection('hwkeys').onSnapshot(s => { hwKeys = new Map(s.docs.map(d => [d.id, d.data().qs || []])); hwKeysIn = true; setHomework(); }, onErr));
  }
  if (teacher) {
    subs.push(db.collection('live').onSnapshot(s => {
      const prev = JSON.stringify(live);
      lives = new Map(s.docs.map(d => [d.id, d.data() || {}]));
      pickLive(); if (view() === 'settings') renderSettings();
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
let libImported = null, hwIn = false;
async function importLibrary(){
  if (libDone || !teacher || tid || !rawHw || !hwKeysIn || !hwIn) return; // lesson tasks belong to the owner; homework must be here first, because corrections change it too
  libDone = true;
  try {
    const r = await fetch('library.json?v=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) return;
    const lib = await r.json(); library = lib.tasks || [];
    const st = await db.doc('settings/library').get();
    libImported = new Set(st.exists ? (st.data().imported || []) : []);
    /* corrections to tasks that are already on the site, once each; also in homework made from them. A question keeps its kind if students already answered it. */
    const todo = (lib.fixes || []).filter(x => !libImported.has('F:' + (x.f || x.id + x.p))), dirty = new Map();
    const repair = (o, x, answered) => { if (x.ins !== undefined) return {...o, ins: x.ins, ...(x.text && !o.text ? {text: x.text} : {})}; const i = (o.qs || []).findIndex(q => q.p === x.p); if (i < 0 || (answered && o.qs[i].t !== x.q.t)) return null; return {...o, qs: o.qs.map((q, j) => j === i ? {...x.q, ...(q.img ? {img: q.img} : {}), pts: pts(q)} : q)}; };
    for (const x of todo) {
      const t0 = tasks.get(x.id), t = dirty.get('tasks/' + x.id) || t0; if (t) { const n = repair(t, x, false); if (n) dirty.set('tasks/' + x.id, n); }
      const name = t0?.title || library.find(l => l.id === x.id)?.title; for (const [id, h0] of homework) { if (h0.title !== name) continue; const h = dirty.get('homework/' + id) || h0, n = repair(h, x, [...hwSubs.values()].some(s => s.hw === id)); if (n) dirty.set('homework/' + id, n); }
    }
    for (const [p, n] of dirty) { const m = p.startsWith('tasks/') ? tasks : homework, v = {...n, updated: Date.now()}; m.set(n.id, v); await db.doc(p).set(v); }
    if (todo.length) { todo.forEach(x => libImported.add('F:' + (x.f || x.id + x.p))); await db.doc('settings/library').set({imported: [...libImported]}); }
    const fresh = library.filter(t => t && t.id && !libImported.has(t.id)), freshL = (lib.lessons || []).filter(l => l && l.id && !libImported.has('L:' + l.id));
    if (!fresh.length && !freshL.length) return;
    for (const l of freshL) { if (!lessons.has(l.id)) await db.doc('lessons/' + l.id).set({id: l.id, title: String(l.title || 'Lesson'), level: String(l.level || ''), course: String(l.course || ''), lesson: l.lesson ?? null, ...(l.unit ? {unit: l.unit} : {}), slides: l.slides || [], src: 'lesson', created: Date.now(), updated: Date.now()}); libImported.add('L:' + l.id); }
    for (const t of fresh) {
      const d = {id: t.id, title: String(t.title || 'Task'), ins: String(t.ins || ''), text: String(t.text || ''), level: String(t.level || ''), lesson: t.lesson ?? null, ...(t.course ? {course: t.course} : {}), ...(t.unit ? {unit: t.unit} : {}), qs: (t.qs || []).map(q => ({t: q.t, p: String(q.p || ''), ...(q.o ? {o: KINDS[q.t] ? q.o : q.o.map(String)} : {}), ...(q.k !== undefined ? {k: q.k} : {}), ...(q.c ? {c: q.c} : {}), ...(q.s ? {s: q.s} : {}), pts: Number(q.pts) || 1})), src: 'lesson', created: Date.now(), updated: Date.now()};
      if (!tasks.has(t.id)) await db.doc('tasks/' + t.id).set(d);
      libImported.add(t.id);
    }
    await db.doc('settings/library').set({imported: [...libImported]});
    say(`New in your course: ${[freshL.length ? `${freshL.length} lesson${freshL.length > 1 ? 's' : ''} with slides` : '', fresh.length ? `${fresh.length} task${fresh.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ')}.`, 6000);
  } catch(e){ console.warn('library', e); }
}

function onErr(e){
  if (e && e.code === 'permission-denied' && !teacher && myStudent) {
    stopSubs(); myStudent = null;
    say('Your class code has changed, or your teacher removed you. Please join again.');
    location.hash = 'join'; route();
  } else say('Connection problem: ' + (e && e.message || e));
}
let tdT = null; const soonToday = () => { clearTimeout(tdT); tdT = setTimeout(() => { if (view() === 'today' && !$('#dlg')) renderToday(); }, 120); };
// new marks or homework arrived: update the practice page, but never interrupt a round
function practiceData(){ const v = view(); checkBadges(); if (v === 'practice' || v === 'badges' || v === 'p-abc' || (v.startsWith('p-') && root.querySelector('#prLoad, .pz > .empty'))) route(); }
/* tell a student who is on another page that the lesson has started */
let called = null;
function callStudent(){
  const old = $('#callbar'), v = view(); if (teacher || !myStudent) { old?.remove(); return; }
  const g = gameActive() && myGame.state !== 'final', t = curTask(), e = t && myAns.tasks?.[t.id];
  const key = g ? 'g' + myGame.id : t && myAnsLoaded && !live.locked && Date.now() - (live.at || 0) < 3 * 3600e3 && e?.status !== 'submitted' && !(myGrade.tasks || {})[t.id] ? 't' + t.id + live.at : lesHere() ? 'l' + live.les.t : null;
  if (!key || v === 'class' || v === 'join') { old?.remove(); if (key) called = key; return; }
  const fresh = called !== key; called = key;
  if (fresh && ['practice','homework','home'].includes(v)) { location.hash = 'class'; return; }
  if (old) return;
  const b = document.createElement('div'); b.id = 'callbar'; b.setAttribute('role', 'alert'); b.innerHTML = `<b>${g ? 'A game is starting!' : key[0] === 'l' ? 'The lesson has started' : 'Your teacher sent a task'}</b><a class="btn red" href="#class">Open</a>`; document.body.append(b);
}
function refresh(what){
  const v = view();
  if (teacher) {
    if (['groups','students','grades','tasks','lessons','answers'].includes(what)) { sharePath(); refreshShares(); }
    if (v === 'lesson') { if (!$('#dlg')) renderLesson(); return; }
    if (v === 'calendar') { if (['groups','homework'].includes(what) && !$('#dlg')) renderCalendar(); return; }
    if (v === 'today' && what !== 'gameans') return soonToday();
    if (v.startsWith('st-')) return renderReport(v.slice(3));
    if (v === 'live') { if (['answers','grades','students'].includes(what)) { if (curTask()) updateCards(); else { const k = unmarkedHTML(curGroup); if (k !== lastUn) { lastUn = k; renderLive(); } } } else if (what === 'game') { const el = $('#gopen'); if (el) { el.innerHTML = gameOpenHTML(); bindGameOpen(); } } else if (['live','tasks','groups'].includes(what)) renderLive(); }
    else if (v === 'tasks' && !editing && !lesEd && !['answers','homework','hwsubs','hwgrades','profiles','game','gameans'].includes(what)) renderTasks();
    else if (v === 'students' && !document.activeElement?.closest?.('#pcodes form') && !$('.allm[open]')) renderStudents();
    else if (v === 'preview' && (what === 'tasks' || what === 'live')) renderPreview();
    else if (v === 'settings' && ['groups','reviews','teachers'].includes(what)) renderSettings();
    else if (v === 'students' && what === 'profiles') renderStudents();
    else if (v === 'homework' && !hwEditing && ['homework','hwsubs','hwgrades','profiles','students'].includes(what)) renderHomeworkT();
    else if (v.startsWith('hw-') && ['homework','hwsubs','hwgrades','profiles'].includes(what)) { const a = document.activeElement; if (!(a && a.closest && a.closest('#hwCards') && /INPUT|TEXTAREA/.test(a.tagName))) renderHwMark(v.slice(3)); }
    if (v === 'quiz' && ['game','gameans','tasks','students','groups'].includes(what)) renderQuizHost();
    if (what === 'groups' && v !== 'settings') route();
  } else {
    if (v === 'calendar' && ['live','homework'].includes(what)) return renderCalendar();
    if (['homework','hwgrades','tasks'].includes(what)) practiceData();
    if (['tasks','live','game'].includes(what)) callStudent();
    if (v === 'class' && (what === 'tasks' || what === 'live' || what === 'game' || what === 'gameans')) renderStudent();
    if (['homework','hwsubs','hwgrades'].includes(what)) {
      drawNav(v);
      if (v === 'homework') renderStudentHomework();
      else if (v === 'class' && !curTask() && !gameActive()) renderStudent(true);
      else if (v.startsWith('hw-')) { if (what === 'homework' && hwShown !== v.slice(3)) renderStudentHw(v.slice(3)); else if (hwShown === v.slice(3) && stuHw.has(hwShown) && $('#hf') && hwDrawn === (stuHw.get(hwShown).updated || 0) && !hwStale) updateStudentHw(); else renderStudentHw(v.slice(3)); }
    }
  }
}
let myT = null;
const kicked = async () => { stopSubs(); setTid(''); await signOut(auth); location.hash = 'teacher'; location.reload(); };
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
  shares = {}; shHash = {}; subs.push(db.doc('settings/shares').onSnapshot(s => { shares = s.exists ? s.data() : {}; refreshShares(); }, e => console.warn('shares', e)));
  let rawL = null, notes = null, cut = false; const setL = () => { if (!rawL || !notes) return; lessons = new Map([...rawL].map(([id, l]) => [id, l.nn ? {...l, nn: 0, slides: (l.slides || []).map((x, i) => notes.get(id)?.[i] ? {...x, note: notes.get(id)[i]} : x)} : l])); refresh('lessons');
    if (!cut) { cut = true; for (const [id, l] of rawL) if (!l.nn && l.slides?.some(x => x.note)) db.doc('lessons/' + id).set(l).catch(e => console.warn('notes', e)); } }; // lessons saved before notes were kept apart
  subs.push(db.collection('lessons').onSnapshot(s => { rawL = toMap(s); setL(); }, onErr));
  subs.push(db.collection('lnotes').onSnapshot(s => { notes = new Map(s.docs.map(d => [d.id, d.data().n || {}])); setL(); }, e => { console.warn('lnotes', e); notes = new Map(); cut = true; setL(); }));
  subs.push(db.collection('students').onSnapshot(s => { { const all = s.docs.map(d => [d.id, d.data()]); students = new Map(all.filter(([, x]) => !x.as)); aliases = new Map(all.filter(([, x]) => x.as)); } got.students = !s.metadata?.fromCache; refresh('students'); }, onErr));
  subs.push(db.collection('answers').onSnapshot(s => { answers = new Map(s.docs.map(d => [d.id, fillT(d.data() || {})])); shareGoals(); showReactions(); if (lesOn(live.les)) shareRes(); refresh('answers'); }, onErr));
  subs.push(db.collection('grades').onSnapshot(s => { grades = new Map(s.docs.map(d => [d.id, d.data() || {tasks:{}}])); refresh('grades'); }, onErr));
  subs.push(db.collection('game').onSnapshot(s => { games = new Map(s.docs.map(d => [d.id, d.data()])); refresh('game'); }, onErr));
  subs.push(db.collection('gameans').onSnapshot(s => { gameAns = new Map(s.docs.map(d => [d.id, d.data()])); refresh('gameans'); }, onErr));
  subs.push(db.collection('profiles').onSnapshot(s => { profiles = new Map(s.docs.map(d => [d.id, d.data()])); got.profiles = !s.metadata?.fromCache; refresh('profiles'); }, onErr));
  subs.push(db.collection('homework').onSnapshot(s => { rawHw = toMap(s); setHomework(); }, onErr));
  subs.push(db.collection('hwsubs').onSnapshot(s => { hwSubs = new Map(s.docs.map(d => [d.id, fillA(d.data())])); refresh('hwsubs'); if (!hwIn && !s.metadata?.fromCache) { hwIn = true; if (rawTasks && keysIn) importLibrary(); } }, onErr));
  subs.push(db.collection('hwgrades').onSnapshot(s => { hwGrades = new Map(s.docs.map(d => [d.id, d.data()])); refresh('hwgrades'); }, onErr));
  if (tid) { // their account can be deleted while they are signed in
    subs.push(db.doc('teachers/' + me).onSnapshot(s => { if (!s.exists && !s.metadata?.fromCache) kicked(); }, kicked));
    drafts();
    return;
  }
  subs.push(db.collection('teachers').onSnapshot(s => { teachers = new Map(s.docs.map(d => [d.id, d.data()])); refresh('teachers'); }, e => console.warn('teachers', e)));
  subs.push(db.collection('invites').onSnapshot(s => { invites = new Map(s.docs.map(d => [d.id, d.data()])); refresh('teachers'); }, e => console.warn('invites', e)));
  subs.push(db.collection('reviews').onSnapshot(s => { reviews = new Map(s.docs.map(d => [d.id, d.data()])); refresh('reviews'); if (view() === 'home') drawReviewList(); }, onErr));
  drafts();
}
function startStudent(){
  stopSubs(); myAnsLoaded = false; myAns = {tasks: {}}; hwOut = false; notSent.clear(); cheer1.clear();
  if (!myStudent?.group) { myStudent = null; say('Please join your class again with your class code.'); location.hash = 'join'; return; }
  commonSubs(); ownCode();
  subs.push(db.doc('answers/' + mid()).onSnapshot(s => {
    if (s.metadata && s.metadata.fromCache && !myAnsLoaded) return;
    const server = fillT(s.exists ? (s.data() || {}) : {});
    if (!myAnsLoaded) {
      myAns = {...server, tasks: {...(server.tasks || {}), ...(myAns.tasks || {})}, ...(myAns.pr ? {pr: mergeP(server.pr, myAns.pr)} : {}), seen: Date.now()};
      myAnsLoaded = true;
      const first = {seen: myAns.seen}, left = outAll()['answers/' + mid()]; // work that was not sent last time
      if (left) { const w = Object.entries(left.tasks || {}).filter(([k, e]) => (e.updated || 0) > (server.tasks?.[k]?.updated || 0)); if (w.length) { first.tasks = Object.fromEntries(w); for (const [k, e] of w) myAns.tasks[k] = fillA(deep(server.tasks?.[k] || {}, e)); say('Your saved answers are being sent.', 4000); }
        if (left.pr) first.pr = myAns.pr = mergeP(myAns.pr, left.pr); }
      try { const v = JSON.parse(localStorage.getItem('pr') || 'null'); if (v) { first.pr = myAns.pr = mergeP(myAns.pr, v); localStorage.removeItem('pr'); } } catch(e){} // practice done before joining
      patch('answers/' + mid(), first);
      loadedCbs.splice(0).forEach(f => f());
      stuDrawn = null; renderStudent(); practiceData();
    } else if (!saving('answers/' + mid())) { // a second tab or another change: stay in step
      const t = curTask(), a = t && myAns.tasks?.[t.id], b = t && server.tasks?.[t.id];
      myAns = {...server, tasks: {...(server.tasks || {})}};
      if (t && b && !flushFn && view() === 'class' && $('#sf') && ((b.updated || 0) > (a?.updated || 0) || $('#sf')._other(b.a))) { stuDrawn = null; renderStudent(); } else updateStudentStatus();
    }
  }, onErr));
  subs.push(db.doc('game/' + myStudent.group).onSnapshot(s => { myGame = s.exists ? s.data() : null; refresh('game'); }, e => console.warn('game', e)));
  myGAReady = false; myGA = null;
  subs.push(db.doc('gameans/' + myStudent.group + '__' + mid()).onSnapshot(s => { const first = !myGAReady; myGAReady = true; if (first) setTimeout(() => refresh('gameans')); const d = s.exists ? s.data() : null; if (d && (!myGA || myGA.game !== d.game || Object.keys(d.ans || {}).length > Object.keys(myGA.ans || {}).length)) { myGA = d; refresh('gameans'); } }, e => { console.warn('gameans', e); myGAReady = true; refresh('gameans'); }));
  const hwA = new Map(), hwB = new Map(), mergeHw = () => { stuHw = new Map([...hwA, ...hwB].map(([k, h]) => [k, unhide(h, hwKeys)])); refresh('homework'); wantKeys(); };
  subs.push(db.query('homework', 'groups', 'array-contains', myStudent.group).onSnapshot(s => { hwA.clear(); s.docs.forEach(d => hwA.set(d.data().id || d.id, {...d.data(), id: d.data().id || d.id})); mergeHw(); }, e => console.warn('hw', e)));
  if (myStudent.pid) subs.push(db.query('homework', 'pids', 'array-contains', myStudent.pid).onSnapshot(s => { hwB.clear(); s.docs.forEach(d => hwB.set(d.data().id || d.id, {...d.data(), id: d.data().id || d.id})); mergeHw(); }, e => console.warn('hw2', e)));
  subs.push(db.query('hwsubs', 'owner', '==', mySid()).onSnapshot(s => { const fresh = new Map(s.docs.map(d => [d.id, fillA(d.data())]));
    if (!hwOut && !s.metadata?.fromCache) { hwOut = true; for (const [p, d] of Object.entries(outAll())) { if (!p.startsWith('hwsubs/') || saving(p)) continue; const k = p.slice(7), {_f, ...x} = d; if (x.owner === mySid() && (x.updated || 0) > (fresh.get(k)?.updated || 0)) { fresh.set(k, fillA(deep(fresh.get(k) || {}, x))); patch(p, x); } else outDel(p); } }
    for (const [k, v] of hwSubs) if (!fresh.has(k) || (v.updated || 0) > (fresh.get(k).updated || 0)) fresh.set(k, v); const id = hwShown && subId(hwShown, mySid()); hwStale = !flushFn && !!id && ((fresh.get(id)?.updated || 0) > (hwSubs.get(id)?.updated || 0) || !!$('#hf')?._other?.(fresh.get(id)?.a)); hwSubs = fresh; refresh('hwsubs'); hwStale = false; }, e => console.warn('hwsubs', e)));
  subs.push(db.query('hwgrades', 'owner', '==', mySid()).onSnapshot(s => { hwGrades = new Map(s.docs.map(d => [d.id, d.data()])); wantKeys(); refresh('hwgrades'); }, e => console.warn('hwgrades', e)));
  subs.push(db.doc('grades/' + mid()).onSnapshot(s => {
    myGrade = s.exists ? {tasks:{}, ...s.data()} : {tasks:{}}; wantKeys();
    updateStudentStatus();
    if (!curTask() && view() === 'class' && !gameActive()) renderStudent(true); practiceData();
  }, () => {}));
}

/* ================ BOOT ================ */
onSnapshot(doc(fs, 'settings/site'), s => { const nx = s.exists() ? s.data() : {}, same = JSON.stringify(nx) === JSON.stringify(site); site = nx; try { localStorage.setItem('site', JSON.stringify(nx)); } catch(e){} if (same && $('#try')) return; drawNav(view()); if (view() === 'home') renderHome(); }, () => {});
if (['home','practice','level','privacy'].includes(view()) || view().startsWith('parent-')) route(); // public pages don't wait for sign-in
const wait = ms => new Promise(r => setTimeout(r, ms));
/* read a document, and keep trying while there is no internet */
async function getSure(p, u){ for (;;) { try { const s = await db.doc(p).get(); if (banner.textContent === TRYING) say(''); return s; } catch(e){ if (e.code === 'permission-denied') return {exists: false}; if (auth.currentUser !== u) throw e; say(TRYING); await wait(3000); } } }
const TRYING = 'No internet. Trying again…';
onAuthStateChanged(auth, async u => {
  if (joining) return; // the join form is doing this itself
  me = u ? u.uid : null; teacher = false; myStudent = null; myT = null;
  if (!u) setTid('');
  if (u && !u.isAnonymous) {
    try { const s = await getSure('settings/teacher', u); teacherUid = s.exists ? s.data().uid : null; } catch(e){ return; }
    if (teacherUid !== u.uid && u.email?.endsWith(TMAIL)) {
      try { const s = await getSure('teachers/' + u.uid, u); if (joining) return; myT = s.exists ? s.data() : null; } catch(e){ return; }
      setTid(myT?.tid);
    } else if (teacherUid === u.uid) setTid('');
    if (teacherUid === u.uid || myT) { becomeTeacher(); if (['home','join','teacher','class',''].includes(view())) location.hash = 'today'; }
  } else if (u && u.isAnonymous) {
    try { const s = await getSure('students/' + u.uid, u); if (joining) return; if (s.exists) { myStudent = s.data();
      if (myStudent.as) { const f = await getSure('students/' + myStudent.as, u); if (!f.exists) { try { await db.doc('students/' + u.uid).delete(); } catch(e){} myStudent = null; say('Please join your class again.'); booted = true; route(); return; } const x = f.data(); if (x.code !== myStudent.code || x.group !== myStudent.group || x.name !== myStudent.name) { myStudent = {...x, as: myStudent.as, bk: myStudent.bk}; try { await db.doc('students/' + u.uid).set(myStudent); } catch(e){} } }
      startStudent(); if ( !location.hash || (location.hash === '#home' && !booted)) location.hash = 'class'; } }
    catch(e){ return; }
  }
  booted = true;
  if (view() === 'level' && $('.lt') && !$('#go')) drawNav('level'); else route(); // don't restart a level test in progress
});

document.addEventListener('click', e => { document.querySelectorAll('details.menu[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.menu > div button:not([data-del])')) d.open = false; }); if (navEl.classList.contains('open') && !navEl.contains(e.target)) navEl.classList.remove('open'); });
