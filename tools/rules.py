# Writes firestore.rules. The owner's classes and every other teacher's classes (t/<tid>) use the same block, so change it here once.
#   python3 tools/rules.py > firestore.rules
D = '/databases/$(database)/documents'
BLOCK = '''
    // the student's own sign-up; "as" means a second device that uses the work of the first one (own code, see back/)
    function me@() { return get(~/students/$(request.auth.uid)).data; }
    function codeOk@(code, group) {
      return exists(%/codes/$(code)) && get(%/codes/$(code)).data.group == group && get(%/codes/$(code)).data.get('t', '') == TID;
    }
    function dataId@() { return me@().get('as', request.auth.uid); }
    function mySid@() { return me@().get('pid', dataId@()); }
    function isMe@(uid) {
      return signedIn() && (request.auth.uid == uid || (exists(~/students/$(request.auth.uid)) && dataId@() == uid));
    }
    function isStudent@() {
      return signedIn() && exists(~/students/$(request.auth.uid))
        && me@().group is string && codeOk@(me@().code, me@().group)
        && me@().get('pid', '') == get(%/codes/$(me@().code)).data.get('pid', '');
    }
    function hwFor@(h) {
      let d = get(~/homework/$(h)).data;
      return me@().group in d.groups || me@().get('pid', '-none-') in d.pids;
    }
    function linkOk@(d) {
      return !('as' in d) || (get(%/back/$(d.bk)).data.uid == d.as && get(%/back/$(d.bk)).data.get('t', '') == TID);
    }
    // a student can't change a task that already has a mark
    function unmarked@(uid, was) {
      return !exists(~/grades/$(uid)) || !request.resource.data.get('tasks', {}).diff(was).affectedKeys().hasAny(get(~/grades/$(uid)).data.get('tasks', {}).keys());
    }
    match @@/students/{uid} {
      allow read: if BOSS || isMe@(uid);
      allow create, update: if BOSS || (isMe@(uid)
        && request.resource.data.code is string && request.resource.data.group is string
        && codeOk@(request.resource.data.code, request.resource.data.group)
        && request.resource.data.get('pid', '') == get(%/codes/$(request.resource.data.code)).data.get('pid', '')
        && request.resource.data.name is string
        && request.resource.data.name.size() > 0 && request.resource.data.name.size() <= 40
        && linkOk@(request.resource.data));
      allow delete: if BOSS || (signedIn() && request.auth.uid == uid);
    }
    match @@/tasks/{id} { allow read: if BOSS || isStudent@(); allow write: if BOSS; }
    // right answers: only after the teacher has marked the student's work
    match @@/keys/{id} {
      allow get: if BOSS || (isStudent@() && id in get(~/grades/$(dataId@())).data.tasks);
      allow list, write: if BOSS;
    }
    match @@/hwkeys/{h} {
      allow get: if BOSS || (isStudent@() && exists(~/hwgrades/$(h + '__' + mySid@())) && get(~/homework/$(h)).data.get('hideAns', false) != true);
      allow list, write: if BOSS;
    }
    match @@/live/{g} { allow read: if BOSS || (isStudent@() && me@().group == g); allow write: if BOSS; }
    match @@/lessons/{id} { allow get: if BOSS || isStudent@(); allow list, write: if BOSS; }
    match @@/lnotes/{id} { allow read, write: if BOSS; }
    match @@/courses/{id} { allow read, write: if BOSS; }
    match @@/answers/{uid} {
      allow read: if BOSS || isMe@(uid);
      allow create: if BOSS || (isStudent@() && isMe@(uid) && request.resource.data.keys().hasOnly(['seen', 'tasks', 'pr', 'pl', 're']) && unmarked@(uid, {}));
      allow update: if BOSS || (isStudent@() && isMe@(uid)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['seen', 'tasks', 'pr', 'pl', 're']) && unmarked@(uid, resource.data.get('tasks', {})));
      allow delete: if BOSS;
    }
    match @@/grades/{uid} { allow read: if BOSS || isMe@(uid); allow write: if BOSS; }
    match @@/profiles/{p} { allow read, write: if BOSS; }
    match @@/homework/{h} {
      allow read: if BOSS || (isStudent@() && (me@().group in resource.data.groups || me@().get('pid', '-none-') in resource.data.pids));
      allow write: if BOSS;
    }
    match @@/hwsubs/{sub} {
      allow read: if BOSS || (signedIn() && (resource == null || resource.data.owner == mySid@()));
      allow create, update: if BOSS || (isStudent@() && request.resource.data.owner == mySid@()
        && sub == request.resource.data.hw + '__' + mySid@()
        && hwFor@(request.resource.data.hw)
        && !exists(~/hwgrades/$(sub)));
      allow delete: if BOSS;
    }
    match @@/hwgrades/{sub} {
      allow read: if BOSS || (signedIn() && (resource == null || resource.data.owner == mySid@()));
      allow write: if BOSS;
    }
    match @@/pics/{p} { allow get: if BOSS || isStudent@(); allow list, write: if BOSS; }
    match @@/game/{g} { allow read: if BOSS || (isStudent@() && me@().group == g); allow write: if BOSS; }
    match @@/gameans/{id} {
      allow read: if BOSS || (signedIn() && (resource == null || isMe@(resource.data.owner)));
      allow create, update: if isStudent@() && request.resource.data.owner == dataId@()
        && id == me@().group + '__' + dataId@() && request.resource.data.gid == me@().group;
      allow delete: if BOSS;
    }
'''
def block(suffix, base, tid, boss):
    return BLOCK.replace('@@', '').replace('@', suffix).replace('~', D + base).replace('%', D).replace('TID', tid).replace('BOSS', boss)
HEAD = '''rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function isTeacher() {
      return signedIn() && exists(%/settings/teacher) && get(%/settings/teacher).data.uid == request.auth.uid;
    }
    function teachesFor(tid) {
      return signedIn() && exists(%/teachers/$(request.auth.uid)) && get(%/teachers/$(request.auth.uid)).data.tid == tid;
    }
    // a shared document with "t" belongs to another teacher's classes
    function mayWrite() {
      return isTeacher() || (teachesFor(request.resource.data.t) && (resource == null || resource.data.t == request.resource.data.t));
    }
    match /settings/site { allow read: if true; allow write: if isTeacher(); }
    match /settings/teacher {
      allow read: if signedIn();
      allow create: if signedIn() && request.auth.token.firebase.sign_in_provider == 'google.com'
        && request.resource.data.uid == request.auth.uid;
      allow update, delete: if false;
    }
    match /settings/{other} { allow read, write: if isTeacher(); }
    match /groups/{g} { allow read, write: if isTeacher(); }
    match /codes/{code} {
      allow get: if signedIn();
      allow list: if isTeacher();
      allow create, update: if isTeacher() || (mayWrite() && request.resource.data.keys().hasOnly(['group', 'pid', 't']));
      allow delete: if isTeacher() || teachesFor(resource.data.t);
    }
    // a student's own code: lets them open their work on another phone. It can be opened only by someone who knows it.
    match /back/{code} {
      allow get: if signedIn();
      allow list: if isTeacher();
      allow create: if mayWrite() || (signedIn() && request.resource.data.uid == request.auth.uid
        && request.resource.data.keys().hasOnly(['uid', 'group', 'code', 'name', 't']));
      allow update: if mayWrite() || (signedIn() && resource.data.uid == request.resource.data.uid
        && request.resource.data.keys().hasOnly(['uid', 'group', 'code', 'name', 't'])
        && resource.data.get('t', '') == request.resource.data.get('t', ''));
      allow delete: if isTeacher() || teachesFor(resource.data.t) || (signedIn() && resource.data.uid == request.auth.uid);
    }
    // a progress page for parents: only someone with the link can open it
    match /share/{code} {
      allow get: if true;
      allow list: if isTeacher();
      allow create, update: if mayWrite();
      allow delete: if isTeacher() || teachesFor(resource.data.t);
    }
    match /teachers/{uid} {
      allow get: if isTeacher() || (signedIn() && request.auth.uid == uid);
      allow list, delete: if isTeacher();
      allow create: if signedIn() && request.auth.uid == uid
        && request.auth.token.firebase.sign_in_provider == 'password'
        && request.resource.data.keys().hasOnly(['tid', 'name', 'username', 'created', 'inv'])
        && request.resource.data.username is string && request.resource.data.username.size() <= 20
        && get(%/invites/$(request.resource.data.inv)).data.tid == request.resource.data.tid
        && get(%/invites/$(request.resource.data.inv)).data.name == request.resource.data.name
        && get(%/invites/$(request.resource.data.inv)).data.exp > request.time.toMillis()
        && !existsAfter(%/invites/$(request.resource.data.inv));
    }
    match /invites/{inv} {
      allow get: if true;
      allow list, create, update: if isTeacher();
      allow delete: if isTeacher() || (signedIn() && getAfter(%/teachers/$(request.auth.uid)).data.inv == inv);
    }
REVIEWS'''
import re, sys, os
here = os.path.dirname(os.path.abspath(__file__))
REVIEWS = open(os.path.join(here, 'reviews.rules')).read()
nested = '\n'.join(('  ' + l if l.strip() else l) for l in ('''
    function boss() { return teachesFor(tid) || isTeacher(); }
    match /settings/{x} { allow read, write: if boss(); }
    match /groups/{g} { allow read, write: if boss(); }''' + block('T', '/t/$(tid)', 'tid', 'boss()')).split('\n'))
print(HEAD.replace('%', D).replace('REVIEWS', REVIEWS) + block('', '', "''", 'isTeacher()') + '\n    // every other teacher: a separate part of the database with the same rules\n    match /t/{tid} {' + nested + '\n    }\n  }\n}')
