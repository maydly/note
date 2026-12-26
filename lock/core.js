/* 명진노트 잠금 — 함께 쓰는 부품 (문지기 note-sw.js · 로그인 화면 lock/gate.js · 앱 안에서 펼치기 lock/page.js · 허브 홈이 같이 쓴다)
   노트의 글·그림·찾기 자료는 모두 lock/b/ 안에 암호로 잠겨 있다. 여는 열쇠는 이 저장소 어디에도 없다.
   열쇠는 비공개 저장소(Firestore)에 있고, 허락된 구글 계정으로 로그인한 기기만 받아 간다. */
(function (g) {
  'use strict';
  if (g.MJLOCK) return;
  var tag = g.document && g.document.currentScript;
  var BASE = tag ? new URL('../', tag.src).href
    : g.document ? new URL('/note/', g.location.origin).href
    : new URL('./', g.location.href).href;
  var SCOPES = ['index.html', 'studies/', '07_장비비교자료/', '03_AI에이전트운영체계/'];   // 문지기가 서는 곳 — 노트가 아닌 다른 앱에는 서지 않는다
  var API = 'AIzaSyBfyRE7CNENjgSfe25xHAdr87gOllpYtvM';   // 공개 웹 키(비밀 아님 — 허브·사진맵과 같은 것)
  var LOGIN = 'firebase:authUser:' + API + ':';
  var SLOTS = ['[DEFAULT]', 'mjcal', 'saju', 'pmview'];   // maydly 통합 로그인 칸(260929) — maydly-office 는 넣지 않는다
  var OK_FP = ['4b92945e547a0ae243dd55d2f404251d5562c2dbacd965db5646ce7e551fa877', 'b3ab74436ca2504a4c522355e23ebc5c837c55291c37ddb9122945bfae799e47'];   // 허락된 계정(주소 대신 지문)
  var KEYDOC = 'https://firestore.googleapis.com/v1/projects/subin-routine/databases/(default)/documents/note_lock/keys';
  var CACHE = 'mjnote-lock';
  var te = new TextEncoder(), td = new TextDecoder();
  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  function late(p, ms, code) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(err(code || 'late')); }, ms); })]); }

  /* ── 이 기기에 둔 열쇠: {id, key(꺼내 볼 수 없는 꼴), who(로그인한 계정 번호)} ── */
  function box() {
    return new Promise(function (ok, no) {
      var q = indexedDB.open('mjnote-lock', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
      q.onsuccess = function () {
        var d = q.result, x; if (d.objectStoreNames.contains('kv')) return ok(d);
        d.close(); x = indexedDB.deleteDatabase('mjnote-lock');   // 사이트 데이터를 지운 뒤 빈 통만 남은 기기 → 새로 만든다
        x.onsuccess = function () { box().then(ok, no); }; x.onerror = function () { no(x.error); };
      };
      q.onerror = function () { no(q.error); };
      q.onblocked = function () { no(err('blocked')); };
    });
  }
  async function kv(mode, fn) {
    var d = await late(box(), 3000, 'box');
    try {
      return await late(new Promise(function (ok, no) {
        var t = d.transaction('kv', mode), q = fn(t.objectStore('kv')), v;
        q.onsuccess = function () { v = q.result; };
        t.oncomplete = function () { ok(v); };
        t.onerror = t.onabort = function () { no(t.error || err('box')); };
      }), 3000, 'box');
    } finally { d.close(); }
  }
  async function getKey() {   // 없으면 null · 기기가 대답하지 않으면 err('box') — «없음»과 «못 읽음»을 섞지 않는다
    for (var i = 0; i < 2; i++) {   // 아이폰이 잠들었다 깨면 첫 번이 끊길 때가 있다
      try {
        var r = await kv('readonly', function (s) { return s.get('key'); });
        if (r && !r.key && r.raw) r = { id: r.id, who: r.who, key: await asKey(r.raw) };
        return r && r.key ? r : null;
      } catch (e) {}
    }
    throw err('box');
  }
  function asKey(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']); }
  async function drop() {
    mem = null;
    try { await kv('readwrite', function (s) { return s.delete('key'); }); } catch (e) {}
    try { await caches.delete(CACHE); } catch (e) {}
  }

  /* ── 이 기기에 남은 로그인 기록. 읽기만 한다 — 로그인 부품(Firebase)을 켜면 기록을 다른 저장 칸으로 옮기거나 지우므로,
        허브와 함께 열릴 때 로그인이 풀릴 수 있다. 그래서 이미 로그인한 기기에서는 부품을 켜지 않고 기록에서 바로 증표를 얻는다 ── */
  function idbLogins() {
    return new Promise(function (ok) {
      var q, end = function (v) { ok(v || []); };
      setTimeout(end, 3000);
      try { q = indexedDB.open('firebaseLocalStorageDb'); } catch (e) { return end(); }
      q.onupgradeneeded = function () { try { q.transaction.abort(); } catch (e) {} };   // 없으면 만들지 않는다
      q.onerror = function (e) { try { e.preventDefault(); } catch (x) {} end(); };
      q.onblocked = function () { end(); };
      q.onsuccess = function () {
        var d = q.result;
        try {
          if (!d.objectStoreNames.contains('firebaseLocalStorage')) { d.close(); return end(); }
          var a = d.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAll();
          a.onsuccess = function () { d.close(); end(a.result.map(function (r) { return [String(r && r.fbase_key), r && r.value]; })); };
          a.onerror = function () { d.close(); end(); };
        } catch (e) { try { d.close(); } catch (x) {} end(); }
      };
    });
  }
  async function fp(s) {
    var h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(String(s || '').trim().toLowerCase())));
    return Array.from(h, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function mark(s) {   // 글 하나를 짧은 표시로 바꾼다(같은 글이면 늘 같고, 표시에서 글로는 되돌릴 수 없다)
    var a = 5381, b = 52711, i; s = String(s || ''); for (i = 0; i < s.length; i++) { a = Math.imul(a, 33) ^ s.charCodeAt(i); b = Math.imul(b, 31) ^ s.charCodeAt(i); }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36);
  }
  function outs() { try { return JSON.parse(localStorage.getItem('mjnote.out')) || []; } catch (e) { return []; } }   // 이 기기에서 로그아웃한 로그인들의 표시
  async function logins() {   // 허락된 계정의 로그인만: [{uid, id: 로그인마다 다른 값, token(): 증표}]
    var got = [], out = [], gone = outs();
    function put(n, u) {   // 같은 칸이라도 두 저장소에 서로 다른 로그인이 남아 있을 수 있다 → 모두 모아 차례로 써 본다
      try {
        if (typeof u === 'string') u = JSON.parse(u); if (!u || !u.uid || !u.email || SLOTS.indexOf(n) < 0) return;
        var id = (u.stsTokenManager || {}).refreshToken || n + u.uid;
        if (gone.indexOf(mark(id)) < 0 && !got.some(function (x) { return x.id === id; })) got.push({ at: SLOTS.indexOf(n), id: id, u: u });
      } catch (e) {}
    }
    function ls() { SLOTS.forEach(function (n) { try { put(n, g.localStorage && localStorage.getItem(LOGIN + n)); } catch (e) {} }); }
    ls();
    (await idbLogins()).forEach(function (r) { if (r[0].indexOf(LOGIN) === 0) put(r[0].slice(LOGIN.length), r[1]); });
    ls();   // 허브가 켜질 때는 기록이 두 저장 칸 사이를 옮겨 다닌다 → 그 틈에 놓치지 않게 한 번 더 본다
    got.sort(function (a, b) { return a.at - b.at; });
    for (var i = 0; i < got.length; i++) if (OK_FP.indexOf(await fp(got[i].u.email)) >= 0) out.push({ uid: got[i].u.uid, id: got[i].id, token: pass(got[i].u) });
    return out;
  }
  function pass(u) {   // 로그인 기록 → 저장소에 보일 증표. fresh 면 남은 것을 쓰지 않고 새로 받는다
    var t = u.stsTokenManager || {};
    return async function (fresh) {
      if (!fresh && t.accessToken && t.expirationTime > Date.now() + 60000) return t.accessToken;
      var r; try { r = await late(fetch('https://securetoken.googleapis.com/v1/token?key=' + API, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(t.refreshToken || '') }), 12000); } catch (e) { throw err('offline'); }
      if (!r.ok) throw err(r.status === 400 ? 'old' : 'net', '증표 ' + r.status);   // 400 = 로그인이 끝난 계정
      return (await r.json()).access_token;
    };
  }
  function wipe(slots) {   // IndexedDB 쪽 로그인 기록을 지운다
    return late(new Promise(function (ok) {
      var q = indexedDB.open('firebaseLocalStorageDb'); q.onerror = q.onblocked = function () { ok(); };
      q.onupgradeneeded = function () { try { q.transaction.abort(); } catch (e) {} };
      q.onsuccess = function () {
        var d = q.result, t; if (!d.objectStoreNames.contains('firebaseLocalStorage')) { d.close(); return ok(); }
        t = d.transaction('firebaseLocalStorage', 'readwrite'); slots.forEach(function (n) { t.objectStore('firebaseLocalStorage').delete(LOGIN + n); });
        t.oncomplete = t.onerror = t.onabort = function () { d.close(); ok(); };
      };
    }), 3000).catch(function () {});
  }
  function refresh(v) { try { if (typeof v === 'string') v = JSON.parse(v); return v.stsTokenManager.refreshToken || ''; } catch (e) { return ''; } }
  async function forget() {   // 로그아웃: 이 기기의 maydly 로그인 기록과 노트 열쇠를 지운다(인터넷에 이어져 있지 않아도 된다)
    var ids = SLOTS.map(function (n) { try { return refresh(localStorage.getItem(LOGIN + n)); } catch (e) { return ''; } });
    (await idbLogins()).forEach(function (r) { if (SLOTS.some(function (n) { return r[0] === LOGIN + n; })) ids.push(refresh(r[1])); });
    /* 다른 탭에 켜 둔 허브는 지운 기록을 되살려 놓을 때가 있다 → 로그아웃한 로그인을 표시해 두어, 되살아나도 노트는 열리지 않게 한다 */
    try { localStorage.setItem('mjnote.out', JSON.stringify(ids.filter(Boolean).map(mark).concat(outs()).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 24))); } catch (e) {}
    SLOTS.forEach(function (n) { try { localStorage.removeItem(LOGIN + n); } catch (e) {} });
    await wipe(SLOTS); await drop();
  }
  async function settle(id) {   // 방금 새로 로그인했다 → 허브와 같이 쓰는 칸에 남은 옛 기록을 치운다. 남겨 두면 허브가 켜질 때 옛것을 되살려 로그인이 도로 풀린다
    var now = ''; try { localStorage.removeItem('mjnote.out'); now = refresh(localStorage.getItem(LOGIN + SLOTS[0])); } catch (e) {}
    if (now && now === id) await wipe([SLOTS[0]]);   // 새 기록이 제대로 남았을 때만
  }

  /* ── 지금 올라가 있는 판 {k: 열쇠 번호, m: 목록 번호} ── */
  var VER = BASE + 'lock/ver.json';
  async function latest() {   // 인터넷에서. 못 받으면 null
    try { var r = await late(fetch(VER, { cache: 'no-store' }), 5000); return r.ok ? await r.json() : null; } catch (e) { return null; }
  }
  async function kept() {   // 이 기기에서 마지막으로 연 판
    try { var r = await (await caches.open(CACHE)).match(VER); return r ? await r.json() : null; } catch (e) { return null; }
  }
  async function keep(v) { try { await (await caches.open(CACHE)).put(VER, new Response(JSON.stringify(v))); } catch (e) {} }

  /* ── 열쇠 받기: 로그인한 계정의 증표로 비공개 저장소에서 읽는다. 허락된 계정이 아니면 저장소가 거절한다 ── */
  async function takeKey(login, easy) {   // login = {uid, token()} · easy: 기기에 못 넣어도 이번 한 번은 연다(문지기가 없는 곳)
    var v = await latest(), r, put = false, t, n;
    if (!v) throw err('offline');
    for (n = 0; n < 2 && (!r || r.status === 401); n++) {   // 401 = 증표가 낡았다(기기 시계가 틀린 때 등) → 새로 받아 한 번 더
      t = await login.token(n > 0);
      try { r = await late(fetch(KEYDOC, { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' }), 12000); } catch (e) { throw err('offline'); }
    }
    if (r.status === 401 || r.status === 403) throw err('denied');
    if (!r.ok) throw err('net', '열쇠 ' + r.status);
    var f = ((await r.json()).fields || {})[v.k];
    if (!f) throw err('nokey');
    var raw = Uint8Array.from(atob(f.stringValue), function (c) { return c.charCodeAt(0); });
    var rec = { id: v.k, who: login.uid, key: await asKey(raw) };
    for (var i = 0; i < 4 && !put; i++) {   // 앱 안의 웹 화면은 «꺼내 볼 수 없는 꼴»을 못 넣을 때가 있다 → 그때만 값으로 넣는다
      try { await kv('readwrite', function (s) { return s.put(i < 2 ? rec : { id: rec.id, who: rec.who, raw: raw }, 'key'); }); put = !!(await getKey()); } catch (e) {}
    }
    if (!put && !easy) throw err('box');
    return rec;
  }

  /* ── 잠긴 파일 풀기 ── */
  async function open_(rec, path, f) {
    var u = BASE + 'lock/b/' + f[0] + '.bin', c = null, r = null;
    try { c = await caches.open(CACHE); r = await c.match(u); } catch (e) {}
    if (!r) {
      try { r = await late(fetch(u), 25000, 'offline'); } catch (e) { throw err('offline'); }
      if (!r.ok) throw err('net', '파일 ' + r.status);
      if (c) await c.put(u, r.clone()).catch(function () {});
    }
    var buf = await r.arrayBuffer(), out;
    try { out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12), additionalData: te.encode(path) }, rec.key, buf.slice(12)); }
    catch (e) { if (c) c.delete(u).catch(function () {}); throw err('bad'); }
    return f[1] ? new Response(new Blob([out]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : out;
  }
  var mem = null, loading = null;   // {m, files}
  async function files(rec, fresh) {   // 잠긴 파일 목록. 열쇠가 옛것이면 null
    if (mem && !fresh) return mem.files;
    if (loading && !fresh) return loading;
    var p = (async function () {
      var old = await kept(), v = (fresh || !old) && await latest() || old, list;
      if (!v) throw err('offline');
      if (v.k !== rec.id) { v = await latest() || v; if (v.k !== rec.id) { await drop(); return null; } }
      if (mem && mem.m === v.m) return mem.files;
      try { list = JSON.parse(td.decode(await open_(rec, 'map', [v.m, 1]))); }
      catch (e) {   // 새 판이 아직 덜 올라왔거나 받다가 끊겼다 → 보던 판으로 연다
        if (e.code === 'bad' || !old || old.m === v.m || old.k !== rec.id) throw e;
        v = old; if (mem && mem.m === v.m) return mem.files;
        list = JSON.parse(td.decode(await open_(rec, 'map', [v.m, 1])));
      }
      mem = { m: v.m, files: list };
      await keep(v); tidy(v.m, list);
      return list;
    })();
    loading = p;
    try { return await p; } finally { if (loading === p) loading = null; }
  }
  async function tidy(m, list) {   // 옛 판의 잠긴 파일은 기기에서 치운다
    try {
      var live = {}; live[m] = 1; for (var k in list) live[list[k][0]] = 1;
      var c = await caches.open(CACHE), ks = await c.keys();
      for (var i = 0; i < ks.length; i++) { var x = ks[i].url.match(/\/lock\/b\/([0-9a-f]+)\.bin$/); if (x && !live[x[1]]) await c.delete(ks[i]); }
    } catch (e) {}
  }

  /* ── 허브가 노트 한 장을 글로 읽을 때. login = {uid, token()} · 로그인하지 않았으면 null ── */
  async function readText(path, login) {
    if (!login) return null;
    var rec = await getKey().catch(function () { return null; });
    if (!rec || rec.who !== login.uid) rec = await takeKey(login, true);
    var list = await files(rec, true);
    if (!list) { rec = await takeKey(login, true); list = await files(rec, true); }
    return list && list[path] ? td.decode(await open_(rec, path, list[path])) : null;
  }

  /* ── 펼친 노트에 붙이는 것(문지기 note-sw.js 와 lock/page.js 가 같이 쓴다) ── */
  function alone(p, type, body, src) {   // 그림·글 파일을 주소로 바로 열었을 때의 껍데기
    var esc = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); };
    return '<!DOCTYPE html><html lang="ko"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(p.split('/').pop()) + '</title><style>body{margin:0;padding:16px;background:#fff;color:#1d1d1f}img{display:block;max-width:100%;margin:0 auto}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.6 ui-monospace,monospace}</style></head><body>'
      + (type.indexOf('image/') === 0 ? '<img alt="" src="' + esc(src || encodeURI(BASE + p)) + '">' : '<pre>' + esc(td.decode(body)) + '</pre>') + '</body></html>';
  }

  /* 펼친 노트에 붙는 확인 한 줄: 이 기기에서 로그아웃했으면 열쇠를 버리고 로그인 화면으로 돌아간다 */
  function guard(html, who, more) {
    var s = '<script>' + (more || '') + '(function () {' + mark + outs + '(' + watch + ')(' + JSON.stringify([who, LOGIN, SLOTS, BASE]).replace(/</g, '\\u003c') + ') })()</' + 'script>';
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, function (m) { return m + s; }) : s + html;
  }
  function watch(a) {   // mark · outs 와 함께 노트 안에 글로 옮겨 적힌다 → 이 밖의 것은 쓰지 않는다
    var d = document.documentElement, who = a[0], pre = a[1], slots = a[2], base = a[3], gone = false, spot = '';
    try { spot = sessionStorage.getItem('mjnote.spot') || ''; ['mjnote.try', 'mjnote.spot', 'mjnote.back'].forEach(function (k) { sessionStorage.removeItem(k); }); } catch (e) {}
    if (spot) addEventListener('load', function () { setTimeout(function () { var el = location.hash.length > 1 && document.getElementById(spot); if (el) el.scrollIntoView({ behavior: 'instant' }); }, 60); });   // 첫 로그인 직후에도 주소 끝의 #자리로
    function mine(v) { try { if (typeof v === 'string') v = JSON.parse(v); return !!v && v.uid === who && outs().indexOf(mark((v.stsTokenManager || {}).refreshToken)) < 0; } catch (e) { return false; } }
    function quick() { try { return slots.some(function (n) { return mine(localStorage.getItem(pre + n)); }); } catch (e) { return false; } }
    function slow(cb) {
      var once = function (v) { if (cb) { var f = cb; cb = null; f(v); } }, q;
      setTimeout(function () { once(null); }, 3000);
      try { q = indexedDB.open('firebaseLocalStorageDb'); } catch (e) { return once(null); }
      q.onupgradeneeded = function () { try { q.transaction.abort(); } catch (e) {} };
      q.onerror = function (e) { try { e.preventDefault(); } catch (x) {} once(false); };
      q.onsuccess = function () {
        var b = q.result;
        try {
          if (!b.objectStoreNames.contains('firebaseLocalStorage')) { b.close(); return once(false); }
          var g = b.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAll();
          g.onsuccess = function () { b.close(); once(g.result.some(function (r) { return r && slots.some(function (n) { return r.fbase_key === pre + n; }) && mine(r.value); })); };
          g.onerror = function () { b.close(); once(null); };
        } catch (e) { once(null); }
      };
    }
    function lock() {
      if (gone) return; gone = true; d.style.visibility = 'hidden';
      var go = function () { location.reload(); }, q = indexedDB.open('mjnote-lock', 1);
      setTimeout(go, 1500);
      q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
      q.onsuccess = function () { var t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').delete('key'); t.oncomplete = function () { q.result.close(); go(); }; };
    }
    function check() {
      if (quick()) { d.style.visibility = ''; return; }
      d.style.visibility = 'hidden';
      slow(function (v) {   // null = 확인하지 못함(기기가 바쁨) → 막지 않는다
        if (v !== false) { d.style.visibility = ''; return; }
        setTimeout(function () {   // 허브가 켜질 때 로그인 기록이 잠깐 자리를 옮긴다 → 한 번 더 보고 정한다
          if (quick()) { d.style.visibility = ''; return; }
          slow(function (w) { if (w === false) lock(); else d.style.visibility = ''; });
        }, 700);
      });
    }
    check();
    addEventListener('pageshow', function (e) { if (e.persisted) check(); });
    addEventListener('storage', function (e) { if (e.key === null || e.key === 'mjnote.out' || e.key.indexOf(pre) === 0) check(); });   // mjnote.out: 로그인 기록이 IndexedDB 에만 있던 기기에서도 로그아웃을 알아챈다
    document.addEventListener('DOMContentLoaded', function () {   // 첫 화면 맨 아래에 로그아웃
      var f = document.querySelector('.foot__inner'); if (!f || document.getElementById('mjnoteOut')) return;
      var x = document.createElement('a'); x.id = 'mjnoteOut'; x.href = base + '?out'; x.textContent = '이 기기에서 로그아웃';
      x.style.cssText = 'font-size:13px;color:inherit;opacity:.62;text-decoration:underline;text-underline-offset:3px;padding:8px 0';
      x.addEventListener('click', function (e) { if (!confirm('이 기기의 maydly 로그인을 모두 풉니다. 허브와 캘린더도 다시 로그인해야 합니다. 로그아웃할까요?')) e.preventDefault(); });
      f.appendChild(x);
    });
  }

  g.MJLOCK = { BASE: BASE, SCOPES: SCOPES, API: API, LOGIN: LOGIN, SLOTS: SLOTS, getKey: getKey, drop: drop, logins: logins, forget: forget, settle: settle, takeKey: takeKey, files: files, open: open_, readText: readText, alone: alone, guard: guard, late: late, err: err };
})(self);
