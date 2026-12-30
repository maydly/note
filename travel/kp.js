/* ═══════════ 알아 둔 곳 (261206 명진 요청) ═══════════
   «내 지도가 지금 활용성이 너무 떨어져» · «극 대문자 P라서 알아두고 기분이 맞고 시간이 맞으면 가는 거라».
   예전 내 지도는 전국이 한 화면에 열려 핀만 뭉치고, 목록이 없어 «이 동네에 내가 알아 둔 곳»을 볼 수 없었다.
   → 지역을 고르면(또는 지금 내 근처) 그 화면 안의 알아 둔 곳을 가까운 순 목록으로 보여 준다.
   자료 = 내 장소(네이버·구글 저장, 이 기기에서 고친 것 포함) + data/known.js(숙소 장부·오사카 여행 정리·연말 명소).
   일정표·꼭 갈 곳 순위는 만들지 않는다. 다녀옴 표시는 누르고 싶을 때만(이 기기에 저장).
   예전 화면(촬영지·추천지 겹쳐 보기 등)은 «더보기»에서 그대로 열 수 있다. */
(function(){
'use strict';
var KP={on:false, dom:false, cat:'all', items:[], layer:null, lbl:null, hi:null, rend:null, sel:null, vis:[], timer:null, went:{}};
/* 261206 ?r=지역 으로 열면(예: 허브 «지난 여행 · 오사카 10월») 내 위치보다 그 지역을 먼저 보여 준다 */
KP.rq=new URLSearchParams(location.search).get('r')||''; KP.rqHold=false;
/* 261230 ?p=번호 로 열면 그 장소를 골라 놓은 채로 연다 */
KP.rp=new URLSearchParams(location.search).get('p')||'';
window.KP=KP;
var CATROW=[['all','전체'],['photo','촬영지'],['stay','숙소'],['rice','밥'],['cafe','카페'],['drink','술'],['see','볼 것'],['shop','쇼핑']];
var CATNAME={stay:'숙소',rice:'밥',cafe:'카페',drink:'술',see:'볼 것',todo:'할 것',shop:'쇼핑',photo:'촬영지',studio:'촬영장'};
var STRONG=/고른|찜|묵었|좋다고|보내 준|가고 싶다고|점수|다녀옴|가 본/;
function grp(c){ return c==='todo'?'see':(c==='studio'?'photo':c); }
function col(c){ var x=(window.CATS||{})[c]; return x? x.c : '#7d7566'; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]; }); }
function km(a,b,c,d){ var r=Math.PI/180, x=(d-b)*r*Math.cos((a+c)/2*r), y=(c-a)*r; return 6371*Math.sqrt(x*x+y*y); }
function fmtD(k){ return k<1? Math.max(10,Math.round(k*1000/10)*10)+'m' : (k<10? k.toFixed(1)+'km' : Math.round(k)+'km'); }
function ls(k,v){ try{ if(v===undefined) return JSON.parse(localStorage.getItem(k)||'null'); localStorage.setItem(k,JSON.stringify(v)); }catch(e){ return null; } }
function srcLabel(p){
  if(p.live) return '구글 내 지도';
  var s=String(p.source||'').split(':')[0];
  return {naver:'네이버 저장',google:'구글 저장',manual:'직접 저장',import:'가져온 곳',mymaps:'구글 내 지도'}[s]||'내 저장';
}

/* 네이버에서 새로 가져온 장소가, 이 기기에서 내 장소를 고친 적이 있어도 들어오게 한다.
   (예전엔 이 기기에 고친 기록이 있으면 새 장소가 영영 안 보였다.) 지운 곳은 되살리지 않는다. */
function seedMerge(){
  var seed=window.SEED_PLACES||[]; if(!seed.length || !window.MYPLACES) return;
  var key=function(p){ return (p.name||'')+'|'+(+p.lat).toFixed(4)+'|'+(+p.lng).toFixed(4); };
  var known=ls('maydly_kp_seedkeys'), hasLocal=false;
  try{ hasLocal=!!localStorage.getItem('maydly_travel_places'); }catch(e){}
  var cur=seed.map(key);
  if(hasLocal && known){
    var kn={}, have={}; known.forEach(function(k){ kn[k]=1; }); MYPLACES.forEach(function(p){ have[key(p)]=1; });
    var add=seed.filter(function(p){ var k=key(p); return !kn[k] && !have[k]; });
    if(add.length){ add.forEach(function(p){ MYPLACES.push(Object.assign({},p)); }); if(window.saveMP) saveMP(); KP.added=add.length; }
  }
  ls('maydly_kp_seedkeys',cur);
}

/* 261230 묵을 집은 공개 자료(known.js)에 넣지 않는다. 주소 뒤 #home=[…] 으로 받아 이 기기에만 적어 둔다
   (# 뒤는 서버로 보내지지 않는다). 지우기는 그 집을 눌러 «이 기기에서 지우기». */
function takeHomes(){
  var m=/^#home=(.+)$/.exec(location.hash||''); if(!m) return;
  try{
    var a=JSON.parse(decodeURIComponent(m[1])), have=ls('maydly_kp_home')||[], out={};
    if(!Array.isArray(a)) return;
    have.concat(a.slice(0,10)).forEach(function(h){
      var la=+h.la, ln=+h.ln; if(!isFinite(la)||!isFinite(ln)||!h.n) return;
      out[String(h.n).slice(0,40)]={n:String(h.n).slice(0,40),la:la,ln:ln,m:String(h.m||'').slice(0,120),u:/^https:\/\//.test(h.u||'')?h.u:''};
    });
    ls('maydly_kp_home',Object.keys(out).map(function(k){ return out[k]; }));
  }catch(e){}
  try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){}
}

function build(){
  var arr=[], byId={};
  (window.MYPLACES||[]).concat(window.LIVEPLACES||[]).forEach(function(p,i){
    var la=+p.lat, ln=+p.lng; if(!isFinite(la)||!isFinite(ln)) return;
    var o={k:'M'+(p.id||('v'+i)), n:p.name||'(이름 없음)', la:la, ln:ln, c:p.cat||'photo', t:[srcLabel(p)], m:'', a:p.memo||'', u:'', mp:p};
    arr.push(o); byId[la.toFixed(5)+','+ln.toFixed(5)]=o;
  });
  (window.KNOWN_PLACES||[]).forEach(function(q){
    var o=q.sm && byId[q.sm];
    if(o){ q.t.forEach(function(t){ if(o.t.indexOf(t)<0) o.t.push(t); }); if(q.m && !o.m) o.m=q.m; if(q.u && !o.u) o.u=q.u; return; }
    arr.push({k:q.k, n:q.n, la:q.la, ln:q.ln, c:q.c, t:q.t.slice(), m:q.m||'', a:q.a||'', u:q.u||''});
  });
  (ls('maydly_kp_home')||[]).forEach(function(h){
    arr.push({k:'H'+h.n, n:h.n, la:h.la, ln:h.ln, c:'stay', t:['묵는 집','이 기기에만 보여요'], m:h.m||'', a:'', u:h.u||'', home:1});
  });
  arr.forEach(function(o){ var r=regionOf(o.la,o.ln); o.rg=r? r.n : ''; });
  KP.items=arr;
  KP.went=ls('maydly_kp_went')||{};
}

function regionOf(la,ln){
  var R=(window.KNOWN_META||{}).regions||[], best=null;
  R.forEach(function(r){ var d=km(la,ln,r.la,r.ln); if(d<=r.r && (!best||d<best.d)) best={d:d,r:r}; });
  return best? best.r : null;
}

/* ── 화면 만들기 ── */
function mkDom(){
  var bar=document.createElement('div'); bar.id='kpBar';
  bar.innerHTML='<div class="kp-top"><b class="kp-ttl">알아 둔 곳</b><button id="kpReg" class="kp-reg" type="button">지역 고르기</button></div><div class="kp-cats" id="kpCats"></div>';
  document.body.appendChild(bar);
  var cats=bar.querySelector('#kpCats');
  CATROW.forEach(function(c){
    var b=document.createElement('button'); b.type='button'; b.setAttribute('data-c',c[0]);
    b.innerHTML=(c[0]==='all'?'':'<i style="background:'+col(c[0])+'"></i>')+c[1]+'<span class="n"></span>';
    b.onclick=function(){ KP.cat=c[0]; KP.sel=null; refresh(true); };
    cats.appendChild(b);
  });
  bar.querySelector('#kpReg').onclick=openRegions;

  var sh=document.createElement('div'); sh.id='kpSheet'; sh.className='low';
  var seen=(ls('maydly_kp_seen')||0)+1; ls('maydly_kp_seen',seen);
  sh.innerHTML='<div class="kp-grab" id="kpGrab"><span></span>'+(seen<=3?'<em class="kp-hint">위로 끌면 목록이 커져요</em>':'')+'</div>'
    +'<div class="kp-head" id="kpHead"><div class="kp-sum" id="kpSum"></div><div class="kp-hbtn"><button id="kpMe" type="button">내 위치</button><button id="kpMore" type="button">더보기</button></div></div>'
    +'<div class="kp-body" id="kpBody"></div>';
  document.body.appendChild(sh);
  sh.querySelector('#kpMe').onclick=goMe;
  sh.querySelector('#kpMore').onclick=openMore;
  sh.querySelector('#kpBody').addEventListener('click',function(e){
    var r=e.target.closest('[data-k]'); if(!r) return;
    var o=find(r.getAttribute('data-k')); if(o) select(o,true);
  });
  dragSheet(sh);

  ['kpRegM','kpMoreM'].forEach(function(id){
    var m=document.createElement('div'); m.id=id; m.className='kp-modal';
    m.innerHTML='<div class="kp-mbox"></div>';
    m.addEventListener('click',function(e){ if(e.target===m) m.classList.remove('on'); });
    document.body.appendChild(m);
  });
  KP.dom=true;
}

/* 목록 판 끌어 올리기·내리기 — 손잡이(또는 머리줄)를 끌거나 누르면 낮게/높게 */
function dragSheet(sh){
  var y0=0, h0=0, moved=false, active=false;
  function start(e){ if(innerWidth>=900) return; if(e.target.closest('button')) return; active=true; moved=false; y0=(e.touches?e.touches[0]:e).clientY; h0=sh.getBoundingClientRect().height; sh.classList.add('drag'); }
  function move(e){ if(!active) return; var y=(e.touches?e.touches[0]:e).clientY, d=y0-y; if(Math.abs(d)>6) moved=true; if(moved){ sh.style.height=Math.max(80,Math.min(innerHeight-120,h0+d))+'px'; if(e.cancelable) e.preventDefault(); } }
  function end(){ if(!active) return; active=false; sh.classList.remove('drag');
    if(!moved){ setSheet(sh.classList.contains('high')?'low':(sh.classList.contains('min')?'low':'high')); return; }
    var h=sh.getBoundingClientRect().height; sh.style.height='';
    setSheet(h<innerHeight*0.25?'min':(h>innerHeight*0.58?'high':'low'));
  }
  [sh.querySelector('#kpGrab'),sh.querySelector('#kpHead')].forEach(function(el){
    el.addEventListener('touchstart',start,{passive:true}); el.addEventListener('mousedown',start);
  });
  window.addEventListener('touchmove',move,{passive:false}); window.addEventListener('mousemove',move);
  window.addEventListener('touchend',end); window.addEventListener('mouseup',end);
}
function setSheet(s){ var sh=document.getElementById('kpSheet'); if(!sh) return; sh.classList.remove('min','low','high'); sh.classList.add(s); KP.sheet=s; }

function fitTop(){
  var b=document.getElementById('kpBar'); if(!b) return;
  var t=108+Math.round(b.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--kptop',t+'px');
  setTimeout(function(){ map.invalidateSize(); },60);
}

/* 지도에서 실제로 보이는 칸(폰은 목록 판 위, PC는 목록 오른쪽) */
function visRect(){
  var sz=map.getSize(), x0=0, y0=0, x1=sz.x, y1=sz.y;
  if(innerWidth>=900){ x0=Math.min(sz.x-120, 404); }
  else { y1=Math.max(120, sz.y-Math.round(innerHeight*0.42)); }
  return {x0:x0,y0:y0,x1:x1,y1:y1};
}
function visBounds(){ var r=visRect(); return L.latLngBounds(map.containerPointToLatLng([r.x0,r.y1]), map.containerPointToLatLng([r.x1,r.y0])); }
function visCenter(){ var r=visRect(); return map.containerPointToLatLng([(r.x0+r.x1)/2,(r.y0+r.y1)/2]); }
/* 보이는 칸 가운데에 그 자리가 오도록 옮긴다 */
function showAt(la,ln,z){
  z=z==null? map.getZoom() : z;
  var r=visRect(), sz=map.getSize();
  var dx=(r.x0+r.x1)/2-sz.x/2, dy=(r.y0+r.y1)/2-sz.y/2;
  var p=map.project([la,ln],z).subtract([dx,dy]);
  map.setView(map.unproject(p,z),z,{animate:false});
}
function fitItems(list){
  if(!list.length) return;
  /* 멀리 떨어진 몇 곳 때문에 너무 넓게 잡히지 않게 — 가운데에서 가까운 85%만으로 맞춘다 */
  if(list.length>=8){
    var la=list.map(function(o){return o.la;}).sort(function(a,b){return a-b;}), ln=list.map(function(o){return o.ln;}).sort(function(a,b){return a-b;});
    var mla=la[la.length>>1], mln=ln[ln.length>>1];
    list=list.map(function(o){ return {o:o,d:km(mla,mln,o.la,o.ln)}; }).sort(function(a,b){return a.d-b.d;}).slice(0,Math.ceil(list.length*0.85)).map(function(x){return x.o;});
  }
  var b=L.latLngBounds(list.map(function(o){ return [o.la,o.ln]; }));
  var r=visRect(), sz=map.getSize();
  map.fitBounds(b,{paddingTopLeft:[r.x0+30,r.y0+30],paddingBottomRight:[sz.x-r.x1+30,sz.y-r.y1+30],maxZoom:15,animate:false});
}

/* ── 지도 위 점 ── */
function mkLayer(){
  if(KP.layer){ map.removeLayer(KP.layer); }
  if(!KP.rend) KP.rend=L.canvas({padding:.4});
  KP.layer=L.layerGroup();
  KP.items.forEach(function(o){
    var st=o.c==='stay';
    var m=L.circleMarker([o.la,o.ln],{renderer:KP.rend,radius:st?8:6.5,color:st?'#3d3550':'#fff',weight:st?2:1.5,fillColor:col(o.c),fillOpacity:.95});
    m.on('click',function(){ select(o,false); });
    o.mk=m;
  });
  map.addLayer(KP.layer);
  KP.lbl=L.layerGroup().addTo(map);
  paint();
}
function paint(){
  if(!KP.layer) return;
  KP.items.forEach(function(o){
    var show=KP.cat==='all'||grp(o.c)===KP.cat;
    var has=KP.layer.hasLayer(o.mk);
    if(show && !has) KP.layer.addLayer(o.mk); else if(!show && has) KP.layer.removeLayer(o.mk);
  });
}
function labels(){
  if(!KP.lbl) return;
  KP.lbl.clearLayers();
  if(map.getZoom()<14) return;
  /* 이름표끼리 겹치면 읽을 수 없으니, 가까운 곳부터 놓고 겹치는 것은 건너뛴다(눌러 보면 목록에 다 있음) */
  var placed=[], n=0, sz=map.getSize();
  KP.vis.forEach(function(v){
    if(n>=36) return;
    var o=v.o, nm=o.n.length>13? o.n.slice(0,12)+'…' : o.n;
    var p=map.latLngToContainerPoint([o.la,o.ln]);
    var w=0; for(var i=0;i<nm.length;i++) w+= nm.charCodeAt(i)>255? 11.6 : 6.6;
    var r={x:p.x+6, y:p.y-11, w:w+14, h:22};
    if(r.x+r.w>sz.x || r.y<0) return;
    for(var j=0;j<placed.length;j++){ var q=placed[j]; if(r.x<q.x+q.w && q.x<r.x+r.w && r.y<q.y+q.h && q.y<r.y+r.h) return; }
    placed.push(r); n++;
    KP.lbl.addLayer(L.tooltip({permanent:true,direction:'right',offset:[8,0],className:'kp-lbl',interactive:false}).setLatLng([o.la,o.ln]).setContent(esc(nm)));
  });
}
function highlight(o){
  if(KP.hi){ map.removeLayer(KP.hi); KP.hi=null; }
  if(!o) return;
  KP.hi=L.circleMarker([o.la,o.ln],{radius:13,color:'#2c332e',weight:2.5,fill:false,interactive:false}).addTo(map);
}

/* ── 목록 ── */
function find(k){ for(var i=0;i<KP.items.length;i++) if(KP.items[i].k===k) return KP.items[i]; return null; }
function tagsHTML(o){
  var t=o.t.slice(); if(KP.went[o.k] && t.indexOf('다녀옴')<0) t.push('다녀옴');
  return (CATNAME[o.c]||'')+(t.length?' · ':'')+t.map(function(x){ return STRONG.test(x)?'<em>'+esc(x)+'</em>':esc(x); }).join(' · ');
}
function refresh(force){
  if(!KP.on) return;
  var b=visBounds(), c=visCenter();
  var me=window._meLL, useMe=me && b.pad(0.5).contains([me.lat,me.lng]);
  var from=useMe? me : {lat:c.lat,lng:c.lng};
  var counts={all:0}, vis=[], rgc={};
  KP.items.forEach(function(o){
    if(!b.contains([o.la,o.ln])) return;
    var g=grp(o.c); counts.all++; counts[g]=(counts[g]||0)+1;
    if(o.rg) rgc[o.rg]=(rgc[o.rg]||0)+1;
    if(KP.cat!=='all' && g!==KP.cat) return;
    vis.push({o:o,d:km(from.lat,from.lng,o.la,o.ln)});
  });
  vis.sort(function(a,b2){ return a.d-b2.d; });
  KP.vis=vis; KP.useMe=useMe;
  document.querySelectorAll('#kpCats button').forEach(function(btn){
    var k=btn.getAttribute('data-c'); btn.classList.toggle('on',k===KP.cat);
    btn.querySelector('.n').textContent=counts[k]? ' '+counts[k] : '';
  });
  /* 이름표는 화면 안 장소가 가장 많은 지역(가운데 점만 보면 서울을 보는데 강원으로 나왔다) */
  var top='', tn=0; Object.keys(rgc).forEach(function(n){ if(rgc[n]>tn){ tn=rgc[n]; top=n; } });
  var rb=document.getElementById('kpReg');
  rb.textContent=map.getZoom()<6? '전체 지도' : (top || '지역 고르기');
  paint(); labels();
  if(force || !KP.sel) renderList();
  /* 처음 자리를 잡기 전(켜지는 순간)의 화면은 기억하지 않는다 — 그걸 적어 두면 서울로 옮기는 단계가 밀렸다 */
  if(KP.ready) ls('maydly_kp_view',{la:+c.lat.toFixed(5),ln:+c.lng.toFixed(5),z:map.getZoom(),c:KP.cat});
}
function renderList(){
  var body=document.getElementById('kpBody'), sum=document.getElementById('kpSum');
  KP.sel=null; highlight(null);
  var v=KP.vis, n=v.length, cn=KP.cat==='all'?'':CATROW.filter(function(c){return c[0]===KP.cat;})[0][1]+' ';
  sum.innerHTML='<b>'+cn+n+'곳</b>이 화면 안'+(n?'<br><span class="kp-basis">'+(KP.useMe?'거리는 내 위치에서 잰 것':'거리는 지도 가운데에서 잰 것 · 내 위치를 누르면 내 둘레로')+'</span>':'');
  if(!n){
    body.innerHTML='<div class="kp-empty">이 화면엔 알아 둔 '+(cn?cn.trim()+'이(가) ':'곳이 ')+'없어요.<br>위의 지역 고르기를 누르거나, 지도를 줄여서 넓게 보세요.</div>';
    return;
  }
  var max=150, h='';
  v.slice(0,max).forEach(function(x){
    var o=x.o, note=o.m||o.a||'';
    h+='<button type="button" class="kp-row" data-k="'+esc(o.k)+'"><i class="kp-dot" style="background:'+col(o.c)+'"></i>'
      +'<span class="kp-main"><b>'+esc(o.n)+'</b>'+(note?'<span class="kp-note">'+esc(note)+'</span>':'')+'<span class="kp-sub">'+tagsHTML(o)+'</span></span>'
      +'<span class="kp-dist">'+fmtD(x.d)+'</span></button>';
  });
  if(n>max) h+='<div class="kp-more-note">가까운 '+max+'곳까지 보여요. 나머지는 지도를 키우거나 종류를 고르면 보여요.</div>';
  body.innerHTML=h; body.scrollTop=0;
}
function select(o,fromList){
  KP.sel=o; highlight(o);
  var body=document.getElementById('kpBody'), sum=document.getElementById('kpSum');
  var isKR=(o.la>=33 && o.la<=38.8 && o.ln>=124.5 && o.ln<=130.0);
  var me=window._meLL, dTxt=me? ' · 내 위치에서 '+fmtD(km(me.lat,me.lng,o.la,o.ln)) : '';
  sum.innerHTML='<b>'+esc(CATNAME[o.c]||'')+'</b>'+esc(dTxt.replace(/^ · /,''));
  var h='<div class="kp-det"><button type="button" class="kp-back" id="kpBack">목록으로</button>'
    +'<h3><i class="kp-dot" style="background:'+col(o.c)+'"></i><span>'+esc(o.n)+'</span></h3>'
    +'<div class="kp-sub">'+tagsHTML(o)+'</div>'
    +(o.m?'<p>'+esc(o.m)+'</p>':'')+(o.a?'<p class="kp-addr">'+esc(o.a)+'</p>':'')
    +'<div class="kp-acts">'
    +'<button type="button" class="main" id="kpGo">여기로 가는 길</button>'
    +(isKR?'<button type="button" id="kpNv">네이버지도</button>':'')
    +'<button type="button" id="kpGg">구글맵</button>'
    +(o.u?'<a href="'+esc(o.u)+'" target="_blank" rel="noopener">'+(o.c==='stay'?'숙소 페이지':'가게 정보')+'</a>':'')
    +'<button type="button" id="kpWent" class="'+(KP.went[o.k]?'went-on':'')+'">'+(KP.went[o.k]?'다녀옴 지우기':'다녀옴 표시')+'</button>'
    +(o.home?'<button type="button" id="kpHx">이 기기에서 지우기</button>':'')
    +(o.mp && o.mp.id && !o.mp.live?'<button type="button" id="kpEd">이름·메모 고치기</button>':'')
    +'</div></div>';
  body.innerHTML=h; body.scrollTop=0;
  body.querySelector('#kpBack').onclick=function(){ renderList(); };
  body.querySelector('#kpGo').onclick=function(){ setSheet('min'); if(window.ppRoute) ppRoute(o.la,o.ln,o.n); };
  var nv=body.querySelector('#kpNv'); if(nv) nv.onclick=function(){ openNaver(o.la,o.ln,o.n); };
  body.querySelector('#kpGg').onclick=function(){ openGoogle(o.la,o.ln,o.n); };
  body.querySelector('#kpWent').onclick=function(){
    if(KP.went[o.k]) delete KP.went[o.k]; else KP.went[o.k]=Date.now();
    ls('maydly_kp_went',KP.went); select(o,true);
  };
  var hx=body.querySelector('#kpHx'); if(hx) hx.onclick=function(){
    ls('maydly_kp_home',(ls('maydly_kp_home')||[]).filter(function(h){ return h.n!==o.n; })); KP.sel=null; build(); mkLayer(); refresh(true);
  };
  var ed=body.querySelector('#kpEd'); if(ed) ed.onclick=function(){ if(window.openPModal) openPModal(o.mp); };
  if(KP.sheet==='min') setSheet('low');
  if(!fromList || !visBounds().pad(-0.08).contains([o.la,o.ln])) showAt(o.la,o.ln,Math.max(map.getZoom(), fromList?15:map.getZoom()));
}

/* ── 지역 고르기 ── */
function openRegions(){
  var m=document.getElementById('kpRegM'), box=m.querySelector('.kp-mbox');
  var R=(window.KNOWN_META||{}).regions||[], cnt={}, other={kr:0,jp:0,etc:0};
  KP.items.forEach(function(o){
    var r=regionOf(o.la,o.ln);
    if(r) cnt[r.n]=(cnt[r.n]||0)+1;
    else { var kr=(o.la>=33&&o.la<=38.8&&o.ln>=124.5&&o.ln<=131); var jp=!kr&&(o.la>=24&&o.la<=46&&o.ln>=122&&o.ln<=146); other[kr?'kr':(jp?'jp':'etc')]++; }
  });
  var cur={n:document.getElementById('kpReg').textContent};
  var h='<div class="kp-mhead"><b>어디를 볼까요</b><button type="button" data-x>닫기</button></div>';
  h+='<button type="button" class="kp-mrow" data-me>지금 내 근처<small>위치를 허용하면 내 둘레를 보여요</small></button>';
  [['kr','한국'],['jp','일본']].forEach(function(g){
    var rows=R.filter(function(r){ return r.cc===g[0] && cnt[r.n]; });
    if(!rows.length && !other[g[0]]) return;
    h+='<div class="kp-mgrp">'+g[1]+'</div>';
    rows.forEach(function(r){ h+='<button type="button" class="kp-mrow'+(cur&&cur.n===r.n?' cur':'')+'" data-r="'+esc(r.n)+'">'+esc(r.n)+'<span>'+cnt[r.n]+'곳</span></button>'; });
    if(other[g[0]]) h+='<button type="button" class="kp-mrow" data-o="'+g[0]+'">그 밖의 '+g[1]+'<span>'+other[g[0]]+'곳</span></button>';
  });
  h+='<div class="kp-mgrp">한 번에</div><button type="button" class="kp-mrow" data-all>전체 지도<span>'+KP.items.length+'곳</span></button>';
  box.innerHTML=h; m.classList.add('on');
  box.onclick=function(e){
    var b=e.target.closest('button'); if(!b) return;
    if(b.hasAttribute('data-x')){ m.classList.remove('on'); return; }
    m.classList.remove('on');
    if(b.hasAttribute('data-me')){ goMe(); return; }
    var list;
    if(b.hasAttribute('data-all')) list=KP.items;
    else if(b.getAttribute('data-r')){ var n=b.getAttribute('data-r'); list=KP.items.filter(function(o){ var r=regionOf(o.la,o.ln); return r&&r.n===n; }); }
    else { var g=b.getAttribute('data-o'); list=KP.items.filter(function(o){ if(regionOf(o.la,o.ln)) return false; var kr=(o.la>=33&&o.la<=38.8&&o.ln>=124.5&&o.ln<=131); return g==='kr'?kr:(!kr&&o.la>=24&&o.la<=46&&o.ln>=122&&o.ln<=146); }); }
    KP.sel=null; fitItems(list); refresh(true);
  };
}

/* ── 더보기: 예전 단추들 + 자료가 언제 반영됐는지 ── */
function openMore(){
  var m=document.getElementById('kpMoreM'), box=m.querySelector('.kp-mbox'), meta=window.KNOWN_META||{};
  var nMine=(window.MYPLACES||[]).length+(window.LIVEPLACES||[]).length, nKnown=(window.KNOWN_PLACES||[]).length;
  function d(s){ var p=String(s||'').split('-'); return p.length===3? (+p[0])+'년 '+(+p[1])+'월 '+(+p[2])+'일' : s; }
  var h='<div class="kp-mhead"><b>더보기</b><button type="button" data-x>닫기</button></div>'
    +'<button type="button" class="kp-mrow" data-a="add">장소 하나 추가하기<small>이름으로 찾거나 지도에서 찍기</small></button>'
    +'<button type="button" class="kp-mrow" data-a="list">내 장소 목록 고치기·지우기</button>'
    +'<button type="button" class="kp-mrow" data-a="sync">구글 내 지도 연동</button>'
    +'<button type="button" class="kp-mrow" data-a="old">촬영지·추천지 겹쳐 보기<small>예전 내 지도 화면으로 바꿔요</small></button>'
    +'<button type="button" class="kp-mrow" data-a="gev">이 자리를 3D 지구본으로</button>'
    +'<button type="button" class="kp-mrow" data-a="osk">지난 여행 · 오사카 10월<small>장소는 여기 «오사카·교토·고베»에 들어 있어요 · 누르면 그때 일정·날씨·항공 페이지</small></button>'
    +'<div class="kp-info">네이버·구글 저장 '+nMine+'곳 · 네이버에 저장하면 매일 아침 자동으로 들어와요(마지막으로 새로 들어온 날 '+d(window.SEED_AT||meta.myplacesAt)+')<br>'
    +'숙소 장부·여행 때 정리한 곳 '+nKnown+'곳 · '+d(meta.made)+' 반영'
    +(KP.added?'<br>이번에 새로 들어온 네이버 저장 '+KP.added+'곳':'')
    +'<br>다녀옴 표시는 이 기기에만 남아요.</div>';
  box.innerHTML=h; m.classList.add('on');
  box.onclick=function(e){
    var b=e.target.closest('button'); if(!b) return;
    m.classList.remove('on');
    var a=b.getAttribute('data-a');
    if(a==='add' && window.openAddModal) openAddModal();
    else if(a==='list' && window.openPList) openPList();
    else if(a==='sync' && window.openSync) openSync();
    else if(a==='old') toOld();
    else if(a==='osk') location.href='https://maydly.github.io/note/osaka-trip/';
    else if(a==='gev' && window.gevHref){ var c=visCenter(); window.open(gevHref(c.lat,c.lng,1500),'_blank','noopener'); }
  };
}

function goMe(){
  if(!window.goMyLocation) return;
  goMyLocation(function(){
    var me=window._meLL; if(!me) return;
    if(window._meMarker) _meMarker.closePopup();
    showAt(me.lat,me.lng,14); KP.sel=null; refresh(true);
  });
}

/* ── 켜고 끄기 ── */
function restoreView(){ restoreView0(); KP.ready=true; }
function restoreView0(){
  var q=KP.rq, one=KP.rp && find(KP.rp); KP.rq=''; KP.rp='';
  if(one){ KP.rqHold=true; showAt(one.la,one.ln,16); refresh(true); select(one,true); return; }
  if(q){
    var list=KP.items.filter(function(o){ var r=regionOf(o.la,o.ln); return r && r.n.indexOf(q)>=0; });
    if(list.length){ KP.rqHold=true; fitItems(list); return; }
  }
  var v=ls('maydly_kp_view');
  /* 적어 둔 점은 «보이는 칸 가운데»라서 다시 열 때도 보이는 칸 가운데에 놓는다(지도 가운데에 놓으면 열 때마다 북쪽으로 밀렸다) */
  if(v && isFinite(v.la) && isFinite(v.ln)){ if(v.c) KP.cat=v.c; showAt(v.la,v.ln,v.z||12); return; }
  var first=KP.items.filter(function(o){ var r=regionOf(o.la,o.ln); return r && r.n==='서울·경기'; });
  fitItems(first.length?first:KP.items);
}
function kpOn(){
  if(!KP.dom) mkDom();
  window.KP_OLD=false;
  KP.on=true; document.body.classList.add('kp-on');
  if(window.MY_ST){ MY_ST.mine=false; if(window.renderMyPlaces) renderMyPlaces(); }
  if(window.SC_CL && map.hasLayer(SC_CL)) map.removeLayer(SC_CL);
  if(window.SP_CL && map.hasLayer(SP_CL)) map.removeLayer(SP_CL);
  build(); mkLayer(); fitTop();
  var z0=map.getZoom(), c0=map.getCenter(), again=KP.started; KP.started=true;
  setTimeout(function(){ map.invalidateSize();
    if(again && z0>=9){ showAt(c0.lat,c0.lng,Math.max(z0,11)); KP.ready=true; }
    else if(window._meLL && !KP.rq && !KP.rp){ showAt(_meLL.lat,_meLL.lng,13); KP.ready=true; }
    else restoreView();
    refresh(!KP.sel); },80);
}
function kpOff(){
  if(!KP.on) return;
  try{ window._kpLastC=visCenter(); }catch(e){}
  KP.on=false; document.body.classList.remove('kp-on');
  if(KP.layer){ map.removeLayer(KP.layer); KP.layer=null; }
  if(KP.lbl){ map.removeLayer(KP.lbl); KP.lbl=null; }
  highlight(null);
  ['kpRegM','kpMoreM'].forEach(function(id){ var m=document.getElementById(id); if(m) m.classList.remove('on'); });
}
function toOld(){
  kpOff(); window.KP_OLD=true;
  if(!window.MY_INIT && window.myChips){ myChips(); window.MY_INIT=true; }
  if(window.MY_ST){ MY_ST.mine=true; renderMyPlaces(); if(window.myStat) myStat(); }
  var r0=document.getElementById('myRow0');
  if(r0 && !document.getElementById('kpBackChip')){
    var b=document.createElement('button'); b.id='kpBackChip'; b.type='button'; b.className='sc-chip';
    b.textContent='알아 둔 곳 화면으로'; b.style.fontWeight='750';
    b.onclick=function(){ kpOn(); };
    r0.insertBefore(b,r0.firstChild);
  }
  if(window.fitFilterHeight) fitFilterHeight();
  if(window.fitMyPlaces) fitMyPlaces();
}
function rebuild(){ if(!KP.on) return; build(); mkLayer(); refresh(!KP.sel); }

map.on('moveend zoomend',function(){ if(!KP.on) return; clearTimeout(KP.timer); KP.timer=setTimeout(function(){ refresh(false); },120); });
window.addEventListener('resize',function(){ if(KP.on){ fitTop(); } });
window.kpOn=kpOn; window.kpOff=kpOff; window.kpRebuild=rebuild;

/* 내 장소를 고치거나 지우면 목록도 다시 */
['savePlace','delPlace'].forEach(function(fn){
  var orig=window[fn]; if(typeof orig!=='function') return;
  window[fn]=function(){ var r=orig.apply(this,arguments); setTimeout(rebuild,30); return r; };
});

/* ── 열 때 내 위치부터 (261206 명진 «내지도나 여행지도 둘다 내위치를 기반해서 먼저 보여주면 안되나?») ──
   위치를 허용하면 내 지도는 내 둘레(13), 여행지도는 내 둘레 도시들(8)로 연다. 거부·실패면 예전처럼(마지막 자리·전체).
   위치를 받기 전에 지도를 손으로 움직였으면 그 자리를 빼앗지 않는다. */
var GEO={moved:false};
['touchstart','mousedown','wheel'].forEach(function(ev){ map.getContainer().addEventListener(ev,function(){ GEO.moved=true; },{passive:true}); });
function drawMe(lat,lng){
  try{ if(window._meMarker) map.removeLayer(_meMarker); }catch(e){}
  window._meMarker=L.marker([lat,lng],{icon:L.divIcon({className:'',html:'<div class="medot"></div>',iconSize:[16,16],iconAnchor:[8,8]}),interactive:false,zIndexOffset:2000}).addTo(map);
}
function locateOnOpen(){
  if(!navigator.geolocation) return;
  var go=function(){
    navigator.geolocation.getCurrentPosition(function(pos){
      var la=pos.coords.latitude, ln=pos.coords.longitude;
      window._meLL={lat:la,lng:ln}; drawMe(la,ln);
      if(GEO.moved || KP.rq || KP.rp || KP.rqHold){ if(KP.on) refresh(!KP.sel); return; }
      if(window.COUNTRY==='my' && KP.on){ showAt(la,ln,13); KP.sel=null; KP.ready=true; refresh(true); }
      else if(window.COUNTRY==='tv'){ map.setView([la,ln],8); }
    },function(){},{enableHighAccuracy:false,timeout:10000,maximumAge:600000});
  };
  if(navigator.permissions && navigator.permissions.query){
    navigator.permissions.query({name:'geolocation'}).then(function(st){ if(st.state!=='denied') go(); }).catch(go);
  } else go();
}

seedMerge(); takeHomes();
if(window._KP_INIT_MY){ window._KP_INIT_MY=false; renderCountry('my'); }
else if(window.COUNTRY==='my' && !window.KP_OLD) kpOn();
window.kpLocate=locateOnOpen;
locateOnOpen();
})();
