# English with Teacher Akin — class website

Live site: https://oloyemansa.github.io/

- Students join with their group's class code; the teacher sends a task to a group and marks it live.
- Data lives in Firebase Firestore (project `english-class-83b81`); access is controlled by `firestore.rules`
  (paste that file into Firebase console → Firestore → Rules after any change).

## Lesson library (`library.json`)
Exercises that Claude makes with each lesson are added to `library.json`. When the teacher opens the
website, any task in this file that hasn't been imported yet is copied into the Tasks list automatically
(once — deleting it on the site won't bring it back).

Format:
```json
{"tasks": [
  {"id": "a1-l10-1", "lesson": 10, "level": "A1", "title": "Lesson 10 · Review: days", "ins": "Choose the right answer.",
   "qs": [
     {"t": "mc",    "p": "Today ___ Monday.", "o": ["is", "are", "am"], "k": 0, "pts": 1},
     {"t": "gap",   "p": "My birthday is ___ the 9th of June.", "k": "on", "pts": 1},
     {"t": "write", "p": "Write 3 sentences about your week.", "pts": 3}
   ]}
]}
```
- `t`: `mc` (multiple choice; `o` options, `k` index of the right one), `gap` (`___` marks the gap;
  `k` = answer, alternatives separated by `/`), `write` (teacher marks).
- `id` must be unique and never reused. `level` is a CEFR level such as A1, A2, B1.

## Added December 2026

- Two more question types: `order` (`k` is the correct sentence; students get its words mixed up) and
  `listen` (`k` is a sentence the browser reads aloud; students type it). Other accepted answers are separated by `/`.
- `content.js`: practice words (10 per set, A1 to C1) and the level test (first option is the right one).
- `practice.js`: practice zone, level test, speech and word tiles. Progress is stored in `answers/{uid}.pr`
  for students and in the browser for visitors.
- `icons.js` (Lucide, ISC), `qrcode.js` (qrcode-generator, MIT), `fonts/` (Wix Madefor Display, Golos Text, Archivo, Caveat, Andika; OFL). `sig.svg` and `loops.svg` are traced from `logo.png`.
- After changing a `.js` or `.css` file, raise the `?v=33` number everywhere it appears, so phones load the new file.
- Privacy: `#privacy` in `app.js` (`renderPrivacy`) says what is stored. Change it whenever the site starts saving anything new.
  `erase()` deletes every document about one student; add any new collection there too.
- `audio/a/`: recordings of every practice word and sentence, made with `tools/record.py`. New words, and new `listen` questions, need a recording too; without one the phone's own voice is used.
- `audio/k/`: slower recordings (Kokoro speed about 0.7) for the ABC pages in `kids.js`. Same file names as `audio/a/`. Record short sentences after "Now listen." and cut that part off, or the voice adds an extra sound at the start.

## Other teachers (added 2026-12-25)
- The owner invites a teacher in Settings > Other teachers. The link (`#invite-<secret>`) works once, for 7 days. The teacher chooses a username and password. Firebase needs an email, so the username becomes `<username>@teachers.oloyemansa.github.io` (no email is ever sent).
- Each other teacher's data is in `t/<tid>/...` with the same collections as the owner's. `full()` in `app.js` adds that part to every path. Shared: `codes`, `teachers`, `invites`, `reviews`, `settings/site`, `settings/teacher`. A code with a `t` field belongs to that teacher.
- `library.json` tasks go only to the owner.
- Forgotten password: "New sign-in link" keeps the class. "Delete" removes the profile and all class data; the empty login stays in Firebase Authentication but opens nothing.
- `firestore.rules` has the same rules twice: once for the owner, once under `match /t/{tid}`. Change both.

## Marking (added 2026-12-25)
Live and homework marking show one student at a time (`deck()` in `app.js`).

## Game timing (changed 2026-12-25)
When everyone has answered, or time is up, the answer shows for 3 seconds (`REVEAL_MS`) and the next question opens by itself. Pause / Continue (or P) stops all clocks (`pausedAt`), for students too. The leaderboard stays until the teacher goes on.

## Video call and pictures (added 2026-12-25)
- Each group can have one call link (Telemost), saved in `live/<group>.call`. So change `live/<group>` with `patch()`, never `write()`.
- A question can have `img: {id, w, h}`. The picture is in `pics/<id>` (`d`: data URL, made small in the browser, location data removed). It is loaded only when shown. `gcPics()` deletes pictures nobody uses.

## Backup and level test mistakes (added 2026-12-26)
- Settings > Backup saves one JSON file. "Put back missing things" only adds missing documents.
- `pr.test.w` holds the wrong level test questions: `{q, a, k, l}`. The teacher sees them in the student's report.

## Hidden answers, own codes, rules (added 2026-12-26)
- `tasks/<id>` and `homework/<id>` have no right answers (`h: 1`); the full questions are in `keys/<id>` and `hwkeys/<id>`. `db.doc(path).set()` splits them and `unhide()` joins them, so the rest of the code sees normal questions. A student can open them only after the work is marked. In games the answer is in `game.key` only while it is shown.
- Own code: `back/<8 letters>` points to the student's first sign-up. A second device has `students/<uid>.as`; `mid()` gives the id whose work is used.
- `firestore.rules` is made by `tools/rules.py`. Change the template, never the result.
- `share/<code>`: progress page for parents. `lessons/`, `courses/`: see Lessons.

## Fun and new exercise types (added 2026-12-26)
- `fun.js`: faces (`face(mood)`: hi, happy, proud, oops, think, wow), sounds, confetti, notes (`toast`), levels and `BADGES`. Points and badges are in `pr` (`xp`, `bd`, `hi`, `win`, `bs`, `best`). Handing in a task gives 10 points once.
- `kinds.js`: question types `match`, `sort`, `lines`, `fix`, `label`. Library format: match `o: [{l, r}]` · sort `c: ["Food","Drink"], o: [{w, c}]` · lines `o: ["first line", …]` in the right order · fix `s` (wrong sentence), `k` (right one) · label needs `img`, so only the editor makes it. They give part points.
- Phones show one question at a time (`stepper`). Games in Practice: `#p-race`, `#p-memory`.

## Lessons, courses, calendar and parents (added 2026-12-26)
- **Courses**: `CNAMES` in `app.js` (beginner, think1 to think5). A task can have `course` and `unit`; without them `courseOf()` works it out. Each group has a course, `done` and `pos` in `groups/<id>`.
- **Lessons** (`lessons.js`): `library.json` can also have `"lessons": [{id, course, lesson or unit, level, title, slides: […]}]`. They are copied into `lessons/<id>` once, like tasks. Slides (`k`):
  - `title` h, t, e (emoji) · `text` h, t (lines; `- ` opens one by one; `**red words**`) · `words` h, w: [{e, w, m}] · `dialog` h, t (`A: …`) · `table` h, t (`# head | head`, then rows) · `pic`
  - `check` h, o, a (index of the right one), t (why) · `poll` h, o · `cloud` h · `bingo` h, w (9 or more; the clue is `m`)
  - `task` id · `game` id, m: `race` or `teams`. Any slide can have `note`, which only the teacher sees.
- The open slide is in `live/<group>.les`; students' answers are in `answers/<uid>.pl` and `.re`. A `check` answer is not sent before it is shown.
- **Calendar**: `groups/<id>.sch` = `{d: weekdays, h: time, z: time zone, x: ["YYYY-MM-DD=HH:MM", "YYYY-MM-DD=" (cancelled)]}`.
- **Parents**: `share/<code>` is a small copy of the report; it changes when the teacher's website is open. `settings/shares` keeps the codes.
- Exercises for Think are original. Never copy text from the books: this repository is public.

## Safer saving, private things, Think units (added 2026-12-29)
- **Answers** are saved one by one: `aq: {"0": answer, …}` in `answers/<id>.tasks.<task>` and `hwsubs/<id>`, always with `patch()`. `fillA()` turns them into the usual list `a` when they are read. Older documents still have `a`.
- **Unsent work** of a student is also in `localStorage` (`out:<uid>:<teacher>`) until the server has it, and is sent when the page opens again. A refused save fires `notsent`; the page says "Not sent" and keeps the answers.
- Unfinished work of the teacher is in `sessionStorage`: `draft` (task), `draftL` (lesson), `draftH` (homework), `marks`.
- A task older than 12 hours (`OLD`) or a game older than 6 hours no longer takes over the class page. Today lists what is still open.
- **Notes in lessons** are in `lnotes/<lesson id>` (teacher only). `db.doc('lessons/…').set()` splits them.
- `body.sharing` hides notes, names and marking until "Show…" is pressed (`localStorage.share`, on at the start).
- Rules: a student can't change a task that has a mark, or add other fields to `answers/`. New reviews wait for approval unless `settings/site.approveReviews` is `false`.
- **Corrections to old tasks**: `fixes` in `library.json`, `{f: unique id, id: task, p: old question, q: new question}` or `{f, id, ins, text}`. Each runs once, also on homework made from that task. If students already answered the homework, a question keeps its type.
- Course units: `unit` ("3" becomes "Unit 3") plus `lesson`. A unit is done when all its exercises are, or when the teacher ticks it (`groups/<id>.done.e_…`).
- A whole lesson can be pasted in the slide editor: `# Title`, then `## kind: heading`, lines, `Note: …` (`parseLesson()` in `lessons.js`).
- Beginner words have Russian (`RU` in `content.js`, in the order of the sets).

## Small movements (added 2026-12-30)
`motion.js` has seven: pen line under "English" in the headline, shrinking headline (small copy in the top bar), level step that opens into a card, hand-in button that becomes a tick (only on the `saved` event), soft shake (`@keyframes nope`), menu shape that glides, grey loading shapes (`skel()`). Each takes about half a second and all are off with `prefers-reduced-motion`. Don't add more: a few look elegant, many look cheap.
