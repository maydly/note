/* 명진노트 문지기 — 로그인한 기기에서만 잠긴 노트를 풀어 보여 준다.
   열쇠가 없는 기기에서는 아무것도 하지 않고 그대로 통과시킨다(그러면 로그인 화면이 나온다).
   노트 네 곳(lock/core.js 의 SCOPES)에만 서고, 같은 주소 아래의 다른 앱에는 서지 않는다. */
importScripts('lock/core.js');
var L = self.MJLOCK, ROOT = new URL(L.BASE);

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url), p;
  if (r.method !== 'GET' || u.origin !== ROOT.origin || u.pathname.indexOf(ROOT.pathname) !== 0) return;
  try { p = decodeURIComponent(u.pathname.slice(ROOT.pathname.length)).normalize('NFC'); } catch (x) { return; }
  if (p === 'note-sw.js' || p.indexOf('lock/') === 0) return;
  if (r.mode === 'navigate' && (p === '' || p.slice(-1) === '/')) p += 'index.html';
  e.respondWith(serve(r, p));
});

async function serve(r, p) {
  var nav = r.mode === 'navigate', rec;
  try { rec = await L.getKey(); } catch (x) { return nav ? sorry('기기의 저장소가 대답하지 않아 노트를 열지 못했습니다', '아래 단추를 눌러 다시 열어 주세요.') : Response.error(); }
  if (!rec) return fetch(r);
  try {
    var list = await L.files(rec, nav), f = list && list[p];
    if (!list) return fetch(r);   // 옛 열쇠 → 로그인 화면이 새 열쇠를 받아 온다
    if (!f) {   // 목록에 없는 것: 노트가 아니면 그대로, 새로 올라오는 중인 노트면(로그인 화면만 먼저 온 것) 그렇게 알린다
      var x0 = await fetch(r); if (!nav || !x0.ok || !/text\/html/.test(x0.headers.get('content-type') || '')) return x0;
      return (await x0.clone().text()).indexOf('이 파일은 로그인 화면이고') > 0 ? sorry('새 판이 올라오는 중입니다', '잠시 뒤 다시 열어 주세요.') : x0;
    }
    var body = await L.open(rec, p, f), type = f[2];
    if (/^text\/html/.test(type)) body = L.guard(new TextDecoder().decode(body), rec.who);
    else if (nav) { body = L.guard(L.alone(p, type, body), rec.who); type = 'text/html; charset=utf-8'; }   // 그림·글 파일을 주소로 바로 열어도 로그인 확인을 거친다
    return new Response(body, { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' } });
  } catch (x) {
    if (x.code === 'bad' && nav) { await L.drop(); return fetch(r); }   // 맞지 않는 열쇠 → 버리고 로그인 화면으로
    if (!nav) return Response.error();
    return x.code === 'net' ? sorry('새 판이 올라오는 중입니다', '잠시 뒤 다시 열어 주세요.') : sorry('인터넷에 연결되지 않아 노트를 열지 못했습니다', '연결한 뒤 다시 열어 주세요.');
  }
}
function sorry(head, line) {
  return new Response('<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>명진노트</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#1d1d1f;font:16px/1.7 -apple-system,"Apple SD Gothic Neo",Pretendard,"Noto Sans KR",sans-serif;text-align:center;word-break:keep-all}b{display:block;font-size:20px}button{margin-top:18px;border:0;border-radius:14px;padding:13px 24px;background:#4f9a6a;color:#fff;font-family:inherit;font-weight:700;font-size:15px}</style></head><body><div><b>' + head + '</b>' + line + '<br><button onclick="location.reload()">다시 열기</button></div></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
