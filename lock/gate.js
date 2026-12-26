/* 명진노트 로그인 화면. 로그인이 확인되면 열쇠를 이 기기에 두고, 문지기(note-sw.js)를 세운 뒤 같은 주소를 다시 연다. */
(function () {
  'use strict';
  var L = self.MJLOCK, $ = function (id) { return document.getElementById(id); };
  var here = new URL(location.href), root = new URL(L.BASE).pathname;
  var rel = decodeURIComponent(here.pathname).normalize('NFC').slice(root.length);
  var FB = 'https://www.gstatic.com/firebasejs/10.12.0/';
  var CFG = { apiKey: L.API, authDomain: 'subin-routine.firebaseapp.com', projectId: 'subin-routine' };
  var APP = !!self.__mhNativeApp || /MaydlyHubApp\//.test(navigator.userAgent);   // 명진허브 아이폰·맥 앱 안
  var BARE = !('serviceWorker' in navigator);   // 문지기를 세울 수 없는 곳(앱 안의 웹 화면) → lock/page.js 가 이 자리에 바로 펼친다
  var sdk = null, main = null, dead = false;   // dead: 로그인 부품을 받다 끊김 — 브라우저가 그 실패를 기억하므로 화면을 새로 열어야 한다
  var seen = [], dull = {};   // seen: 이 화면이 이미 아는 로그인 · dull: 써 봤더니 노트를 볼 수 없는 로그인

  /* 화면: wait 여는 중 · login 로그인 단추 · stop 열 수 없음 */
  function show(state, text, bad) {
    if (!$('say')) return;   // 노트가 이미 펼쳐졌다
    document.body.dataset.s = state;
    $('say').textContent = text || ''; $('say').className = 'say' + (bad ? ' bad' : '');
    if (state === 'login' && !text) $('say').textContent = '한 번 로그인하면 이 기기에서는 바로 열립니다.';
  }
  function press(on) { var b = $('go'); if (b) b.disabled = !on; }
  function waiting() { var b = document.body; return !!b && b.dataset.s === 'login'; }
  var WHY = {
    denied: '이 계정으로는 볼 수 없습니다. 허락된 계정으로 다시 로그인해 주세요.',
    old: '로그인한 지 오래돼 풀렸습니다. 다시 로그인해 주세요.',
    offline: '인터넷 연결을 확인하고 다시 눌러 주세요.',
    nokey: '노트를 새로 잠그는 중입니다. 몇 분 뒤에 다시 열어 주세요.',
    late: '새 판이 올라오는 중입니다. 잠시 뒤 다시 열어 주세요.',
    popup: '로그인 창이 막혔습니다. 이 사이트의 팝업을 허용하고 다시 누르거나, 허브에서 먼저 로그인해 주세요.',
    box: '이 브라우저가 저장을 막고 있습니다. 비공개 창이 아닌 보통 창에서 열어 주세요.'
  };
  function why(e) { console.warn('[명진노트]', e && (e.code || e.message)); return WHY[e && e.code] || '열지 못했습니다. 다시 눌러 주세요.'; }

  function fire() {
    return sdk || (sdk = L.late(Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js')]), 15000, 'offline')
      .then(function (m) { return Object.assign({}, m[0], m[1]); }, function () { sdk = null; dead = true; throw L.err('offline'); }));
  }
  addEventListener('online', function () { if (dead || (seen.length && waiting() && onceMore())) location.reload(); });   // 끊겼다 이어지면 스스로 다시 연다
  /* 다른 탭이나 허브에서 로그인하면 이 화면도 저절로 연다(뒤로 가기로 돌아온 때도). 이미 아는 로그인이면 다시 열지 않는다 */
  function peek() { if (!document.hidden && waiting()) L.logins().then(function (l) { if (l.some(function (x) { return !seen.some(function (y) { return y.id === x.id; }); }) && waiting() && onceMore()) location.reload(); }); }
  addEventListener('storage', function (e) { if (e.key && e.key.indexOf(L.LOGIN) === 0 && e.newValue) peek(); });
  addEventListener('pageshow', function (e) { if (e.persisted) peek(); });
  document.addEventListener('visibilitychange', peek);
  function onceMore() {   // 스스로 다시 여는 것은 두 번까지만(노트가 열리면 다시 센다)
    try { var n = +sessionStorage.getItem('mjnote.back') || 0; if (n >= 2) { sessionStorage.removeItem('mjnote.back'); return false; } sessionStorage.setItem('mjnote.back', n + 1); return true; } catch (e) { return false; }
  }
  function mine(u) { return { uid: u.uid, id: u.refreshToken, just: true, token: function (fresh) { return u.getIdToken(!!fresh); } }; }   // 방금 로그인한 계정

  /* 문지기를 세우고 다시 연다 */
  function awake(reg) {
    return new Promise(function (ok, no) {
      if (reg.active && reg.active.state === 'activated') return ok();
      var w = reg.installing || reg.waiting || reg.active;
      w.addEventListener('statechange', function () { if (w.state === 'activated') ok(); else if (w.state === 'redundant') no(L.err('sw')); });
      setTimeout(function () { if (reg.active) ok(); else no(L.err('sw')); }, 10000);
    });
  }
  async function door(rec) {   // false = 이 기기의 열쇠가 옛것이라 새로 받아야 함
    show('wait');
    if (BARE) return spread(rec);
    try { if (here.hash.length > 1) sessionStorage.setItem('mjnote.spot', decodeURIComponent(here.hash.slice(1))); } catch (e) {}
    var n = 0; try { n = +sessionStorage.getItem('mjnote.try') || 0; sessionStorage.setItem('mjnote.try', n + 1); } catch (e) {}
    if (n >= 3) {   // 세 번 다시 열어도 로그인 화면이면 멈춘다
      try { sessionStorage.removeItem('mjnote.try'); } catch (e) {}
      await L.drop(); throw L.err('sw');
    }
    var regs = await Promise.all(L.SCOPES.map(function (s) { return navigator.serviceWorker.register(L.BASE + 'note-sw.js', { scope: L.BASE + encodeURI(s), updateViaCache: 'none' }); }));
    var to = L.BASE + (rel === '' ? 'index.html' : encodeURI(rel)) + (here.searchParams.has('out') ? '' : here.search) + here.hash;   // 한글 주소가 어떤 꼴로 와도 같은 주소로 맞춘다
    var reg = regs.find(function (r) { return to.indexOf(r.scope) === 0; });
    if (!reg) { location.replace(L.BASE + 'index.html'); return; }
    await awake(reg);
    if (to.split('#')[0] === location.href.split('#')[0]) location.reload(); else location.replace(to);
  }

  async function spread(rec) {
    if (!self.MJPAGE) await L.late(new Promise(function (ok, no) { var s = document.createElement('script'); s.src = L.BASE + 'lock/page.js'; s.onload = ok; s.onerror = function () { no(L.err('offline')); }; document.head.appendChild(s); }), 15000, 'offline');
    var list = await L.files(rec, true), p = rel === '' || rel.slice(-1) === '/' ? rel + 'index.html' : rel;
    if (!list) return false;
    if (!list[p]) return again(WHY.late);
    var s = history.state && history.state.mj; if (s && list[s]) p = s;   // 그림을 크게 보다가 새로고침한 때
    try { await self.MJPAGE.open(rec, list, p); }
    catch (e) { if (e.code !== 'bad') throw e; await L.drop(); return false; }
  }

  async function enter(login) {
    try { var rec = await L.takeKey(login, BARE); if (login.just) await L.settle(login.id); if (await door(rec) === false) throw L.err('nokey'); }
    catch (e) { if (e.code === 'denied' || e.code === 'old') dull[login.id] = 1; throw e; }
  }

  async function admit(login) {   // 단추를 누른 뒤 열기. 허락된 계정이 아니면 방금 한 로그인을 남기지 않는다
    show('wait');
    try { await enter(login); }
    catch (e) {
      if (e.code === 'denied' && main && main.currentUser) { try { await (await fire()).signOut(main); } catch (x) {} }
      show('login', why(e), true); press(true);
    }
  }

  /* 명진허브 앱은 구글 로그인 창을 앱이 대신 띄우고, 끝나면 이 화면의 로그인만 바꿔 준다 → 바뀌면 이어서 연다 */
  var follow = false;
  function followApp(F) {
    if (!APP || follow) return; follow = true; var first = true;
    F.onIdTokenChanged(main, function (u) { if (first) { first = false; return; } if (u && waiting()) admit(mine(u)); });   // 같은 계정으로 다시 로그인해도 알려 준다
  }

  async function ready() {   // 로그인 단추를 누르기 전에 미리 준비해 둔다(사파리는 누른 순간 창을 열어야 막지 않는다)
    var F = await fire(), a = F.getApps().find(function (x) { return x.name === '[DEFAULT]'; }) || F.initializeApp(CFG), au;
    try { au = F.initializeAuth(a, { persistence: F.inMemoryPersistence, popupRedirectResolver: F.browserPopupRedirectResolver }); } catch (e) { au = F.getAuth(a); }
    await L.late(au.authStateReady(), 12000, 'offline');
    /* 켤 때는 저장 칸을 보지 않고(다른 앱의 기록을 옮기거나 지우지 않게), 누가 로그인하면 그때 허브와 같은 칸에 남긴다 */
    try { localStorage.setItem('mjnote.t', '1'); localStorage.removeItem('mjnote.t'); await F.setPersistence(au, F.browserLocalPersistence); } catch (e) {}
    main = au; followApp(F);
    return main.currentUser;   // 구글 화면으로 넘어갔다가 로그인하고 돌아온 경우
  }

  /* 로그인 창이 실제로 뜬 뒤에 단추를 살린다(실수로 창을 닫아도 바로 다시 누를 수 있게) */
  var open0 = window.open;
  function wake() {
    var on = function () { setTimeout(function () { press(true); }, 1200); };
    if (APP) return on();   // 앱은 창을 제 화면으로 띄운다
    window.open = function () { window.open = open0; on(); return open0.apply(window, arguments); };
  }
  var turn = 0;
  async function login() {
    var F, user, my = ++turn;   // 창을 닫고 바로 다시 누를 수 있다 — 마지막에 누른 것만 화면에 쓴다
    var has = [main && main.currentUser && mine(main.currentUser)].concat(seen).find(function (x) { return x && !dull[x.id]; });
    if (has) return admit(has);   // 로그인은 돼 있고 노트만 못 받았던 때 → 창을 띄우지 않고 그 로그인으로 연다
    if (dead) { if (navigator.onLine === false) show('login', WHY.offline, true); else location.reload(); return; }
    press(false); wake();
    show('login', '구글 로그인 창을 확인해 주세요.');
    try {
      if (!main) await ready();
      F = await fire();
      var p = new F.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
      try { user = (await F.signInWithPopup(main, p)).user; }
      catch (e) {
        if (my !== turn) return;
        if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request' || e.code === 'auth/user-cancelled') {
          if ((await L.logins()).some(function (x) { return !dull[x.id]; })) location.reload(); else show('login');   // 앞서 연 창에서 이미 로그인했으면 그것으로 연다
          return;
        }
        if (e.code === 'auth/network-request-failed') throw L.err('offline');
        if (e.code !== 'auth/popup-blocked' && e.code !== 'auth/operation-not-supported-in-this-environment') throw e;
        if (self !== top) throw L.err('popup');   // 허브 안의 창에서는 구글 화면이 뜨지 않는다
        try { sessionStorage.setItem('mjnote.went', '1'); } catch (x) {}
        await F.signInWithRedirect(main, p); return;   // 창이 막히면 이 화면에서 로그인으로 넘어간다
      }
      await admit(mine(user));
    } catch (e) { show('login', why(e), true); press(true); window.open = open0; }
  }

  async function out() {   // 이 기기의 maydly 로그인을 모두 푼다
    show('wait', '로그아웃하는 중입니다.');
    await L.forget();
    history.replaceState(null, '', L.BASE); here = new URL(L.BASE);
    seen = await L.logins();
    show('login', seen.length ? '로그아웃을 끝내지 못했습니다. 열어 둔 허브를 닫고 다시 해 주세요.' : '로그아웃했습니다. 열어 둔 허브나 캘린더가 있으면 그 창도 닫아 주세요.', seen.length > 0);
    ready().catch(function () {});
  }

  function again(text) { $('copy').textContent = '다시 열기'; $('copy').onclick = function () { location.reload(); }; show('stop', text, true); }   // 로그인은 돼 있는데 노트를 못 받은 때

  async function start() {
    var ua = navigator.userAgent, other = /KAKAOTALK|Instagram|NAVER\(inapp|FBAN|FBAV|Line\/|; wv\)/i.test(ua) || (BARE && !APP && /iPhone|iPad/.test(ua) && !/Safari\//.test(ua));   // 다른 앱 안의 웹 화면
    if (!self.indexedDB || !self.caches || !(self.crypto && crypto.subtle) || !self.DecompressionStream || other) {
      $('copy').onclick = function () { navigator.clipboard.writeText(location.href).then(function () { $('copy').textContent = '주소를 복사했습니다'; }, function () { prompt('이 주소를 복사해 주세요', location.href); }); };
      return show('stop', '이 앱 안에서는 구글 로그인이 막혀 있습니다. 주소를 복사해 사파리나 크롬에서 열어 주세요.');
    }
    $('go').onclick = login;
    if (here.searchParams.has('out')) return out();
    var rec = null, list = await L.logins(), went = false;
    try { rec = await L.getKey(); } catch (e) {}
    if (rec && !list.length) { await new Promise(function (ok) { setTimeout(ok, 800); }); list = await L.logins(); }   // 허브가 켜질 때 로그인 기록이 잠깐 자리를 옮긴다
    seen = list;
    try { went = !!sessionStorage.getItem('mjnote.went'); sessionStorage.removeItem('mjnote.went'); } catch (e) {}
    try {
      if (rec && list.some(function (x) { return x.uid === rec.who; })) { if (await door(rec) !== false) return; }   // 이미 열쇠가 있는 기기
      else if (rec) await L.drop();                                                                               // 로그아웃한 기기
    } catch (e) { return BARE ? again(why(e)) : show('login', why(e), true); }
    var last = null;
    for (var i = 0; i < list.length; i++) {   // 허브·캘린더·명진앱·사진맵에 로그인해 둔 기기는 묻지 않고 연다
      try { await enter(list[i]); return; } catch (e) { last = e; if (e.code === 'offline') break; }
    }
    try { var back = await ready(); if (back) return await admit(mine(back)); } catch (e) { last = last || e; }
    if (!last && (await L.logins()).length && onceMore()) { setTimeout(function () { location.reload(); }, 500); return; }   // 허브가 켜지면서 로그인 기록을 옮기는 틈에 읽었다 → 다시 본다
    if (!last && went) return show('login', '로그인 결과를 돌려받지 못했습니다. 이 사이트의 팝업을 허용하고 다시 누르거나, 허브에서 먼저 로그인해 주세요.', true);
    show('login', last ? why(last) : '', !!last);
  }
  start().catch(function (e) { show('login', why(e), true); });
})();
