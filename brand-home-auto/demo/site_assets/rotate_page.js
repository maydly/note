/* 대문 사진 돌리기(시안) — 첫 화면 · 촬영 미리보기 작은 사진 · 브랜드 사진. 작업 · 연속 컷은 원래대로.
   맨 처음엔 가장 최신 사진 → 7초마다 칸별로 엇갈려 천천히 겹쳐 바뀜 · 화면에 보일 때만 · 동작 줄이기 설정이면 안 돌림 · 마우스를 올리면 멈춤 */
(function(){
  var G = window.MAYDLY_IG, H = G && G.home; if (!H || !window.MaydlyRot) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var by = {}; G.posts.forEach(function(p){ by[p.code] = p; });
  var INT = 7000, FADE = 1600;
  function dot(t){ return String(t || '').replace(/-/g, '.'); }
  function slotOf(sel, pool, group, extra){
    var el = document.querySelector(sel); if (!el) return null;
    var s = {el: el, pool: H.pools[pool] || [], group: group, hist: [el.getAttribute('data-code')], busy: false};
    s.cur = s.pool.filter(function(x){ return x.c === el.getAttribute('data-code'); })[0] || {c: el.getAttribute('data-code'), n: +el.getAttribute('data-n'), cat: null};
    s.filter = function(){ return true; };
    if (extra) extra(s);
    return s;
  }
  var S = [
    slotOf('.hero .big', 'hero', 'h'), slotOf('.hero .pr.a', 'hero', 'h'), slotOf('.hero .pr.b', 'hero', 'h'),
    slotOf('.pv .st .p:nth-child(1)', 'pvS', 'pv'), slotOf('.pv .st .p:nth-child(2)', 'pvS', 'pv'), slotOf('.pv .st .p:nth-child(3)', 'pvO', 'pv'),
    slotOf('#fbpics .big', 'bLook', 'b'), slotOf('#fbpics .s1', 'bScene', 'b'), slotOf('#fbpics .s2', 'bLoc', 'b')
  ].filter(Boolean);
  var hs = S.filter(function(s){ return s.group === 'h'; });
  if (hs.length === 3){
    hs[1].prefer = function(x){ return x.cat && x.cat !== hs[0].cur.cat && x.cat !== hs[2].cur.cat; };
    hs[2].prefer = function(x){ return x.cat && x.cat !== hs[0].cur.cat && x.cat !== hs[1].cur.cat; };
  }
  function swap(s, nx){
    var p = by[nx.c], x = p && p.slides[nx.n - 1]; if (!x || !x.src) return;
    var box = s.el.querySelector('.ph'), old = box && box.querySelector('img'); if (!box) return;
    var small = s.el.hasAttribute('data-small') && x.t;
    s.cur = nx; s.hist = [nx.c];   // 고르는 순간 차지(불러오는 사이 다른 칸이 같은 게시물을 못 고르게)
    var im = new Image(); im.decoding = 'async';
    im.className = 'rot'; im.alt = 'maydly 촬영 — ' + String(p.title || '').replace(/\s+/g, ' ').trim();
    im.onload = function(){
      box.appendChild(im);
      requestAnimationFrame(function(){ requestAnimationFrame(function(){ im.classList.add('on'); }); });
      setTimeout(function(){ if (old && old.parentNode) old.parentNode.removeChild(old); im.classList.remove('rot', 'on'); }, FADE + 200);
      if (s.el.tagName === 'A') s.el.setAttribute('href', (window.MAYDLY_GAL || 'gallery.html') + '#p=' + encodeURIComponent(nx.c) + (nx.n > 1 ? '&s=' + nx.n : ''));
      var d = s.el.querySelector('[data-date]'); if (d) d.textContent = dot(p.time);
      if (s === hs[0]){ var vd = document.querySelector('.hero [data-datefor]'); if (vd) vd.textContent = dot(p.time); }
    };
    im.src = 'site_assets/' + (small ? x.t : x.src);
  }
  function tick(s){
    if (document.hidden || s.paused || !s.seen) return;
    var busy = S.filter(function(o){ return o !== s && o.group === s.group; }).map(function(o){ return o.cur.c; });
    var nx = MaydlyRot.pickNext(s, s.pool, busy, Math.random);
    if (nx && !(nx.c === s.cur.c && nx.n === s.cur.n)) swap(s, nx);
  }
  S.forEach(function(s, i){
    s.el.addEventListener('mouseenter', function(){ s.paused = true; });
    s.el.addEventListener('mouseleave', function(){ s.paused = false; });
    if ('IntersectionObserver' in window) new IntersectionObserver(function(es){ s.seen = es[0].isIntersecting; }).observe(s.el); else s.seen = true;
    setTimeout(function(){ tick(s); setInterval(function(){ tick(s); }, INT); }, INT + (i % 3) * 2400);   // 같은 묶음 세 칸이 한꺼번에 안 바뀌게 엇갈림
  });
})();
