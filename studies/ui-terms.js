/* 앱 움직임·디자인 210 — 보일 때만 움직이기 · 문장 복사 · 이름 찾기 · 글자 바뀌는 예시 (mvRun) */
(function () {
  var cards = [].slice.call(document.querySelectorAll('.mv'));
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('on', e.isIntersecting); });
    }, { rootMargin: '120px 0px' });
    cards.forEach(function (c) { io.observe(c); });
  } else { cards.forEach(function (c) { c.classList.add('on'); }); }

  function copyText(txt, done) {
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(txt).then(done, fb); } else { fb(); }
    function fb() { var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} document.body.removeChild(ta); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.mv-copy'); if (!b) return;
    var q = b.parentNode.querySelector('.mv-q').textContent.replace(/^“|”$/g, '');
    copyText(q, function () { b.textContent = '복사했어요'; b.classList.add('is-done'); setTimeout(function () { b.textContent = '문장 복사'; b.classList.remove('is-done'); }, 1600); });
  });

  var inp = document.getElementById('mv-q'), none = document.querySelector('.mv-none');
  if (inp) inp.addEventListener('input', function () {
    var v = inp.value.trim().toLowerCase().replace(/\s+/g, ''), any = false;
    cards.forEach(function (c) { var ok = !v || c.getAttribute('data-q').replace(/\s+/g, '').indexOf(v) > -1 || c.id === 'm' + v; c.hidden = !ok; if (ok) any = true; });
    document.querySelectorAll('.mv-g').forEach(function (g) { g.hidden = !g.querySelector('.mv:not([hidden])'); });
    none.hidden = any;
  });

  /* 글자·숫자가 바뀌는 예시들 */
  function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
  var R = {
    pct: function (el) { var T = +(el.getAttribute('data-t') || 4000), f = el.querySelector('[data-f]'), r = el.querySelector('[data-r]'), n = el.querySelector('[data-n]'), end = el.getAttribute('data-end') || '';
      return function (t) { var x = (t % T) / T, p = Math.min(1, x / 0.72); if (f) f.style.width = (p * 100) + '%'; if (r) r.style.strokeDashoffset = 1 - p; if (n) n.textContent = (p >= 1 && end) ? end : Math.round(p * 100) + '%'; }; },
    count: function (el) { var to = +el.getAttribute('data-to'), T = 3600, suf = el.getAttribute('data-suf') || '';
      return function (t) { var x = (t % T) / T, p = Math.min(1, x / 0.5), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e).toLocaleString('ko-KR') + suf; }; },
    type: function (el) { var s = el.getAttribute('data-s'), T = +(el.getAttribute('data-t') || 4200), sp = +(el.getAttribute('data-sp') || 110), tx = el.querySelector('[data-x]') || el;
      return function (t) { var x = t % T, k = Math.min(s.length, Math.floor(x / sp)); tx.textContent = s.slice(0, k); }; },
    scr: function (el) { var W = el.getAttribute('data-w').split('|'), C = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&*', T = 2600;
      return function (t) { var i = Math.floor(t / T) % W.length, w = W[i], x = (t % T) / T, out = '';
        for (var k = 0; k < w.length; k++) { out += (x > 0.15 + k * 0.06 || w[k] === ' ') ? w[k] : rnd(C.split('')); } el.textContent = out; }; },
    ac: function (el) { var s = '호쿠사이', inp = el.querySelector('[data-x]'), list = el.querySelector('.acl'), T = 4400;
      return function (t) { var x = t % T, k = Math.min(s.length, Math.floor(x / 260)); inp.textContent = s.slice(0, k); list.style.opacity = (k >= 2 && x < T - 400) ? 1 : 0; list.classList.toggle('hi', x > 2400 && x < T - 400); }; },
    flap: function (el) { var W = el.getAttribute('data-w').split('|'), cells = [].slice.call(el.querySelectorAll('b')), T = 2400, last = -1;
      return function (t) { var i = Math.floor(t / T) % W.length; if (i === last) return; last = i; var w = W[i];
        cells.forEach(function (c, k) { setTimeout(function () { c.textContent = w[k] || ' '; c.classList.remove('fl'); void c.offsetWidth; c.classList.add('fl'); }, k * 70); }); }; },
    range: function (el) { var a = el.querySelector('[data-a]'), b = el.querySelector('[data-b]'), fill = el.querySelector('[data-f]'), n = el.querySelector('[data-n]'), T = 4000;
      return function (t) { var x = (t % T) / T, s = Math.sin(x * Math.PI * 2), lo = 20 - 12 * s, hi = 70 + 18 * s; a.style.left = lo + '%'; b.style.left = hi + '%'; fill.style.left = lo + '%'; fill.style.width = (hi - lo) + '%';
        n.textContent = Math.round(lo / 10) + '만 ~ ' + Math.round(hi / 10) + '만 원'; }; },
    slider: function (el) { var k = el.querySelector('[data-a]'), fill = el.querySelector('[data-f]'), n = el.querySelector('[data-n]'), img = el.querySelector('[data-i]'), T = 4000;
      return function (t) { var x = (t % T) / T, v = 50 + 38 * Math.sin(x * Math.PI * 2); k.style.left = v + '%'; fill.style.width = v + '%'; n.textContent = Math.round(v); if (img) img.style.filter = 'brightness(' + (0.45 + v / 90) + ')'; }; }
  };
  var runs = [];
  document.querySelectorAll('[data-js]').forEach(function (el) { var f = R[el.getAttribute('data-js')]; if (f) runs.push({ card: el.closest('.mv') || el.closest('.how'), fn: f(el), t0: null }); });
  var lastT = 0;
  function loop(now) {
    if (now - lastT > 45) { lastT = now; runs.forEach(function (r) { if (r.card && !r.card.classList.contains('on') && !r.card.classList.contains('how')) return; if (r.t0 === null) r.t0 = now; r.fn(now - r.t0); }); }
    requestAnimationFrame(loop);
  }
  if (runs.length) requestAnimationFrame(loop);
  window.mvRun = runs.length;
})();

/* 묶음 목차: 지금 보는 묶음·카드 표시 · PC 왼쪽 목차가 따라오게 · 폰 «목차» 서랍 (261217) */
(function () {
  var groups = [].slice.call(document.querySelectorAll('.mv-g')); if (!groups.length) return;
  var lis = [].slice.call(document.querySelectorAll('.mv-tocl li[data-g]'));
  var side = document.querySelector('.topbar'), pc = document.querySelector('.mv-toc'), cur = null, curA = [], lock = 0;
  function keepVisible(id) {
    if (!pc || !side || getComputedStyle(pc).display === 'none' || !id) return;
    var li = pc.querySelector('li[data-g="' + id + '"]'); if (!li) return;
    var r = li.getBoundingClientRect(), s = side.getBoundingClientRect();
    if (r.top < s.top + 30 || r.top > s.top + s.height * 0.55) side.scrollTo({ top: side.scrollTop + (r.top - s.top) - 140, behavior: 'smooth' });
  }
  function setCur(id) {
    if (id === cur) return; cur = id;
    lis.forEach(function (li) { li.classList.toggle('is-cur', li.getAttribute('data-g') === id); });
    keepVisible(id);
  }
  function setCard(id) {
    curA.forEach(function (a) { a.classList.remove('is-cur'); });
    curA = id ? [].slice.call(document.querySelectorAll('.mv-tocl .mv-ti a[href="#' + id + '"]')) : [];
    curA.forEach(function (a) { a.classList.add('is-cur'); });
  }
  if ('IntersectionObserver' in window) {
    var band = { rootMargin: '-38% 0px -58% 0px' };
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) setCur(e.target.id); }); }, band);
    groups.forEach(function (g) { io.observe(g); });
    var io2 = new IntersectionObserver(function (es) { if (Date.now() < lock) return; es.forEach(function (e) { if (e.isIntersecting) setCard(e.target.id); }); }, band);
    document.querySelectorAll('.mv').forEach(function (c) { io2.observe(c); });
    var sec = document.getElementById('terms') || document.getElementById('motion');
    if (sec) new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) { setCur(null); setCard(null); } }); }, band).observe(sec);
  }
  function close() { document.body.classList.remove('mv-open'); }
  document.querySelectorAll('.mv-tocl a, .mv-pg a, .mv-toch a').forEach(function (a) {
    a.addEventListener('click', function () {
      var q = document.getElementById('mv-q');
      if (q && q.value && /^#[gm]\d/.test(a.getAttribute('href'))) { q.value = ''; q.dispatchEvent(new Event('input')); }
      var h = a.getAttribute('href'); if (/^#m\d/.test(h)) { setCard(h.slice(1)); lock = Date.now() + 1500; }
      close();
    });
  });
  var fab = document.querySelector('.mv-fab'), dim = document.querySelector('.mv-dim2'), x = document.querySelector('.mv-x'), ds = document.querySelector('.mv-ds');
  if (fab) {
    var onS = function () { fab.classList.toggle('show', window.scrollY > 500); };
    window.addEventListener('scroll', onS, { passive: true }); onS();
    fab.addEventListener('click', function () {
      document.body.classList.add('mv-open');
      var li = ds.querySelector('li.is-cur'); ds.scrollTop = li ? li.offsetTop - 70 : 0;
    });
    dim.addEventListener('click', close); x.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }
})();
