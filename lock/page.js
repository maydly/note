/* 명진노트 — 문지기(note-sw.js)를 세울 수 없는 곳에서 여는 법. 명진허브 아이폰·맥 앱 안이 그렇다.
   로그인 화면이 떠 있던 그 자리에 노트를 바로 펼친다. 스타일·스크립트·그림은 하나씩 풀어 이 화면에서만 쓰는 임시 주소(blob)로 바꿔 끼운다.
   로그인·열쇠·로그아웃 확인은 문지기와 같은 것(lock/core.js)을 쓴다. */
(function () {
  'use strict';
  var L = self.MJLOCK, ROOT = new URL(L.BASE), rec = null, list = null, now = '', made = {}, once = false, turn = 0;   // turn: 마지막에 누른 것만 펼친다
  var MARK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#mj:';   // 아직 풀지 않은 그림 자리(투명한 점) + 파일 이름
  var URLS = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)/g;

  function inside(u, base) {   // 잠긴 파일을 가리키는 주소면 그 이름, 아니면 ''
    try {
      var x = new URL(u, base || document.baseURI); if (x.origin !== ROOT.origin || x.pathname.indexOf(ROOT.pathname) !== 0) return '';
      var p = decodeURIComponent(x.pathname.slice(ROOT.pathname.length)).normalize('NFC'); return list[p] ? p : '';
    } catch (e) { return ''; }
  }
  function again(im, near) {   // 인터넷이 끊겨 못 받은 그림: 몇 번 더 해 보고, 다시 이어지면 또 한다
    var n = im.mjTry = (im.mjTry || 0) + 1;
    if (n <= 4) setTimeout(function () { if (im.isConnected && im.hasAttribute('data-mj')) near.observe(im); }, 3000 * n);
  }
  function hasGate(p) { return /\.html$/.test(p) && p !== 'studies/template.html'; }   // 제 주소에 로그인 화면이 있는 쪽
  function bytes(p) { return L.open(rec, p, list[p]); }
  function text(p) { return bytes(p).then(function (b) { return new TextDecoder().decode(b); }); }
  function url(p) {   // 파일 하나를 풀어 임시 주소로. 같은 파일은 한 번만
    return made[p] || (made[p] = bytes(p).then(function (b) { return URL.createObjectURL(new Blob([b], { type: list[p][2] })); }, function (e) { delete made[p]; throw e; }));
  }
  function css(t, base) {   // 잠긴 그림은 자리만 남기고, 나머지 주소는 온전한 주소로
    return t.replace(URLS, function (m, a, b, c) {
      var u = a || b || c || ''; if (!u || /^(data:|blob:|#|https?:)/.test(u)) return m;
      var p = inside(u, base); try { return 'url("' + (p ? MARK + encodeURIComponent(p) : new URL(u, base).href) + '")'; } catch (e) { return m; }
    });
  }
  function marks(t) { var out = []; t.replace(/#mj:([^")]+)/g, function (m, p) { p = decodeURIComponent(p); if (out.indexOf(p) < 0) out.push(p); }); return out; }
  async function paint(t) {   // 비워 둔 그림 자리를 채운 글
    var ps = marks(t), us = await Promise.all(ps.map(function (p) { return url(p).catch(function () { return ''; }); }));
    ps.forEach(function (p, i) { if (us[i]) t = t.split(MARK + encodeURIComponent(p)).join(us[i]); });
    return t;
  }
  function size(im) {   // 그림이 오기 전에도 자리를 지킨다
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + (parseInt(im.getAttribute('width'), 10) || 4) + '" height="' + (parseInt(im.getAttribute('height'), 10) || 3) + '"/>');
  }
  function hold(im, p) { im.mjTry = 0; im.setAttribute('data-mj', p); im.setAttribute('src', size(im)); }

  /* ── 노트 한 장을 풀어 지금 화면에 펼친다 ── */
  async function open(r, l, path, step) {   // step: 노트 안에서 눌러 온 것 → 펼치는 순간에 «뒤로 가기» 한 칸을 남긴다
    var my = ++turn; rec = r; list = l;
    var base = L.BASE + encodeURI(path), type = l[path][2], html;
    if (/^text\/html/.test(type)) html = await text(path);
    else html = type.indexOf('image/') === 0 ? L.alone(path, type, null, await url(path)) : L.alone(path, type, await bytes(path));
    var doc = new DOMParser().parseFromString(html, 'text/html'), all = function (q) { return Array.from(doc.querySelectorAll(q)); }, jobs = [], home = doc.querySelector('base[href]');
    if (home) base = new URL(home.getAttribute('href'), base).href;   // 옛 판 가운데 <base> 로 기준 자리를 옮겨 적은 것이 있다
    all('style').forEach(function (s) { if (/url\(/.test(s.textContent)) s.textContent = css(s.textContent, base); });
    all('[style*="url("]').forEach(function (e) { e.setAttribute('style', css(e.getAttribute('style'), base)); });
    all('link[href]').forEach(function (k) {
      var p = inside(k.getAttribute('href'), base); if (!p) return;
      if (!/(^|\s)stylesheet(\s|$)/i.test(k.rel)) { jobs.push(url(p).then(function (u) { k.setAttribute('href', u); })); return; }
      jobs.push(text(p).then(function (t) { var s = doc.createElement('style'); if (k.media) s.media = k.media; s.textContent = css(t, L.BASE + encodeURI(p)); k.replaceWith(s); }));
    });
    all('script[src]').forEach(function (s) { var p = inside(s.getAttribute('src'), base); if (p) jobs.push(url(p).then(function (u) { s.setAttribute('src', u); })); });
    all('img[src]').forEach(function (im) { var p = inside(im.getAttribute('src'), base); if (p) { hold(im, p); if (!im.hasAttribute('width')) url(p).catch(function () {}); } });
    await Promise.all(jobs); if (my !== turn) return;   // 받는 사이에 다른 것을 눌렀다
    now = path; if (step) history.pushState({ mj: path }, '', location.pathname + location.search);
    html = L.guard((doc.doctype ? '<!DOCTYPE html>' : '') + doc.documentElement.outerHTML, rec.who, 'MJPAGE.live();');
    document.open(); document.write(html); document.close();
  }

  function go(p, step) {   // 못 받으면 다시 연다. 인터넷이 끊겨 못 받은 것이면 보던 노트를 그대로 둔다
    var my = turn + 1; open(rec, list, p, step).catch(function (e) { if (my === turn && !(step && e.code === 'offline')) location.reload(); });
  }

  /* ── 펼친 노트 안에서: 스크립트가 만드는 것과 화면 가까이 온 그림을 풀어 끼운다 ── */
  function live() {
    var near = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { near.unobserve(e.target); fill(e.target); } }); }, { rootMargin: '1200px 600px' });
    function fill(im) {
      var p = im.getAttribute('data-mj'); if (!p) return;
      url(p).then(function (u) { if (im.getAttribute('data-mj') === p) { im.removeAttribute('data-mj'); im.setAttribute('src', u); } }, function () { again(im, near); });
    }
    addEventListener('online', function () { document.querySelectorAll('img[data-mj]').forEach(function (im) { im.mjTry = 0; near.unobserve(im); near.observe(im); }); });
    function dress(st) {   // 태그에 바로 적힌 바탕 그림: 다른 모양은 건드리지 않고 그 칸만 바꾼다
      Array.from(st).forEach(function (k) {
        var v = st.getPropertyValue(k), t = v.indexOf('url(') >= 0 ? css(v, document.baseURI) : '';
        if (t.indexOf('#mj:') >= 0) paint(t).then(function (x) { if (st.getPropertyValue(k) === v) st.setProperty(k, x, st.getPropertyPriority(k)); });
      });
    }
    function look(e) {   // 새로 생긴 것 하나
      if (e.tagName === 'IMG') {
        var p = inside(e.getAttribute('src') || '');   // 앞 그림을 받는 사이에 스크립트가 다음 그림으로 바꾸면 새것이 먼저다
        if (p) hold(e, p); if (p || e.hasAttribute('data-mj')) near.observe(e);
      }
      if ((e.getAttribute('style') || '').indexOf('url(') >= 0) dress(e.style);
      if (e.tagName === 'STYLE' && e.textContent.indexOf('#mj:') >= 0) paint(e.textContent).then(function (x) { e.textContent = x; });
    }
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'attributes') { if (m.attributeName === 'style' ? (m.target.getAttribute('style') || '').indexOf('url(') >= 0 : m.target.tagName === 'IMG' && inside(m.target.getAttribute('src') || '')) look(m.target); return; }
        m.addedNodes.forEach(function (n) { if (n.nodeType !== 1) return; look(n); n.querySelectorAll('img,style,[style*="url("]').forEach(look); });
      });
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] });

    var moved = false, mine = now, spot = 'mjnote.y:' + now, back = 0, tick = 0, inplace = once;   // 새로고침하거나 앱이 잠들었다 깨면 읽던 자리로, 아니면 주소 끝의 #자리로
    try { if (!once && /reload|back_forward/.test((performance.getEntriesByType('navigation')[0] || {}).type)) back = +sessionStorage.getItem(spot) || 0; } catch (e) {}
    var there = function () { try { var id = decodeURIComponent(location.hash.slice(1)); return document.getElementById(id) || document.getElementsByName(id)[0]; } catch (e) { return null; } };
    var jump = function () {
      if (moved) return; if (back) return scrollTo({ top: back, behavior: 'instant' });
      var el = location.hash.length > 1 && there();   // 그 자리가 이 노트에 있을 때만 — 옛 주소를 새 주소로 넘기는 노트를 막지 않게
      if (el) { location.replace(location.href); el.scrollIntoView({ behavior: 'instant' }); }   // 부드럽게 내려가는 노트에서는 움직임이 도중에 끊기기도 한다 → 바로 그 자리로
      if (location.hash.length > 1) return;
      if (inplace) scrollTo({ top: 0, behavior: 'instant' });
    };
    var save = function () { tick = 0; if (now === mine) try { sessionStorage.setItem(spot, Math.round(scrollY)); } catch (e) {} };
    addEventListener('scroll', function () { if (!tick) tick = setTimeout(save, 200); }, { passive: true }); addEventListener('pagehide', save);
    ['wheel', 'touchstart', 'keydown'].forEach(function (t) { addEventListener(t, function () { moved = true; }, { once: true, passive: true }); });
    document.addEventListener('DOMContentLoaded', function () { setTimeout(jump, 0); }); addEventListener('load', function () { setTimeout(jump, 0); });

    document.addEventListener('click', function (e) {   // 제 주소에 로그인 화면이 없는 것(그림·글 파일)은 여기서 바로 펼친다. 주소는 보던 노트 그대로 두어 새로고침해도 «없는 쪽»이 되지 않는다
      var a = e.target.closest && e.target.closest('a[href]'), p = a && inside(a.getAttribute('href')); if (!a || e.defaultPrevented) return;
      turn++; if (!p || hasGate(p)) return;   // 다른 곳으로 가는 링크면, 앞서 누른 느린 그림이 늦게 와서 가로채지 않게 한다
      e.preventDefault(); save(); go(p, true);
    });
    addEventListener('popstate', function (e) {
      var s = e.state && e.state.mj, p = s || inside(location.pathname.slice(-1) === '/' ? location.pathname + 'index.html' : location.pathname);
      turn++; if (p !== now) { if (s) go(s); else location.reload(); }
    });

    if (once) return; once = true;   // 아래는 창 하나에 한 번이면 된다
    var D = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');   // 스크립트가 나중에 부르는 스크립트(찾기 자료)
    Object.defineProperty(HTMLScriptElement.prototype, 'src', { configurable: true, enumerable: true, get: D.get, set: function (v) {
      var me = this, p = inside(v); if (!p) return D.set.call(me, v);
      url(p).then(function (u) { D.set.call(me, u); }, function () { me.dispatchEvent(new Event('error')); });
    } });
    var f0 = self.fetch; self.fetch = function (u, o) { var p = inside(String(u && u.url || u)); return p ? url(p).then(function (b) { return f0.call(self, b); }) : f0.call(self, u, o); };
  }

  self.MJPAGE = { open: open, live: live };
})();
