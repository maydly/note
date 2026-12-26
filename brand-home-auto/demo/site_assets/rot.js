/* 대문 사진 돌리기 — 칸마다 최근 사진 묶음에서, 최근일수록 자주 고른다(페이지·시뮬레이션 같이 씀) */
(function(root){
  function pickNext(slot, pool, busy, rnd){
    // slot: {filter, cur, hist} · busy: 같은 묶음 다른 칸에 지금 떠 있는 게시물 코드
    var c = pool.filter(function(x){ return slot.filter(x) && busy.indexOf(x.c) < 0 && slot.hist.indexOf(x.c) < 0; });
    if (!c.length) return null;
    function wt(x){ return x.w * (slot.prefer && slot.prefer(x) ? 1.5 : 1); }   // 성격이 다른 사진을 조금 더(막지는 않음)
    var tot = 0; c.forEach(function(x){ tot += wt(x); });
    var r = rnd() * tot;
    for (var i = 0; i < c.length; i++){ r -= wt(c[i]); if (r <= 0) return c[i]; }
    return c[c.length - 1];
  }
  root.MaydlyRot = {pickNext: pickNext};
})(typeof window !== 'undefined' ? window : global);
