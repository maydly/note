// ─────────────────────────────────────────────────────────────
// maydly 홈 대시보드 — 읽기 전용 어댑터 (v2.1, 260925 실데이터 연결)
//
// 원칙 (운영-018)
//  1) 쓰기 코드 0줄. Firestore 에 쓰지 않고, localStorage 에도 쓰지 않는다.
//  2) 읽기에 실패하면 0이 아니라 null 을 돌려준다. 화면은 '—' 로 표시한다.
//     (진짜 0 과 "못 읽음" 을 구분하지 못하면 틀린 숫자를 맞는 것처럼 보여주게 된다)
//  3) 각 앱의 데이터 모양·계산 규칙이 바뀌면 이 파일만 고친다.
//     아래 상수·계산은 전부 원래 앱 코드에서 «그대로» 옮겼다(출처 주석 참고).
//     원래 앱에서 값이 바뀌면 여기도 같이 바꿔야 숫자가 맞는다.
//
// 데이터 출처 3가지
//  A. Firestore (구글 로그인 필요) — mjApp/{kind}, mj_cal/events, 문의 컬렉션 2개,
//     수빈 goals/logs, maydly_docs/prep
//  B. localStorage (같은 출처라 로그인 불필요) — 필름·여행지도·조명셋업·독립준비 체크
//  C. 정적 파일 — hub/governance/data.json · note/index.html · 조명셋업 결정표 · 여행 기본 장소
// ─────────────────────────────────────────────────────────────

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
         signOut, onAuthStateChanged, setPersistence, browserLocalPersistence }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, getDocs, query, orderBy, limit, where }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const CFG = {
  apiKey: "AIzaSyBfyRE7CNENjgSfe25xHAdr87gOllpYtvM",
  authDomain: "subin-routine.firebaseapp.com",
  projectId: "subin-routine",
  appId: "1:102755018689:web:2927e3b73fb5391db17140"
};

const app  = initializeApp(CFG);
const auth = getAuth(app);
const db   = getFirestore(app);
try { setPersistence(auth, browserLocalPersistence); } catch (e) {}

// ═════════════════════════════════════════════════════════════
// maydly 통합 로그인 (260929) — 시작
//  명진 260929: "통합해서 하나로 쓸 땐 한 번만 로그인해야지".
//  같은 Firebase 프로젝트(subin-routine)를 여러 앱이 쓰지만 로그인 칸(앱 이름)이 앱마다 다르다
//  (홈·설문 = 기본[DEFAULT] · 관리자 캘린더 = "mjcal" · 명진앱 = "saju" · 사진맵 = "pmview").
//  그래서 다른 앱에서 로그인해 둬도 홈은 로그아웃으로 떴다.
//  → 홈이 로그인 안 된 채로 뜨면, 이 기기의 다른 칸에 저장된 로그인을 찾아 홈 칸(기본)으로 복사한다.
//  · 쓰기: Firebase SDK updateCurrentUser 가 홈 칸에 로그인을 저장하는 것(SDK 로그인 유지 동작)뿐.
//    이 블록은 localStorage·IndexedDB 에 직접 쓰지 않는다(읽기만).
//  · 다른 칸은 «기록이 있는 저장소 하나만» 지정해 연다. getAuth() 기본값(IndexedDB·local·session 셋)으로 열면
//    SDK 가 그 칸 기록을 IndexedDB 로 옮기고 localStorage 원본을 지워, 열려 있는 관리자 캘린더 등이 로그아웃된다(검증함).
//  · 허용 계정(명진·수빈)만 복사한다. 데이터를 볼 수 있는지는 여전히 Firestore 규칙이 정한다.
//  · 홈 칸에 이미 누가 로그인돼 있으면 아무것도 하지 않는다(덮어쓰지 않음).
//  · 2초 안에 못 끝나면 기다리지 않고 화면을 그린다. 늦게 끝나도 그때 로그인 상태로 바뀐다.
//  · 되돌리기: 이 블록 전체를 지우고 아래 원래 두 줄로 바꾸면 된다.
//      // ── 로그인 ──
//      export function onUser(cb) { return onAuthStateChanged(auth, cb); }
// ═════════════════════════════════════════════════════════════
import { getApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { initializeAuth, indexedDBLocalPersistence, updateCurrentUser }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

/* 지문 비교(261225) — 공개 코드에 이메일을 글자로 두지 않으려고, 로그인 이메일을 SHA-256 «지문»으로 바꿔 비교한다. 앞뒤 공백·대소문자는 무시한다(지메일 주소는 대소문자를 가리지 않아 같은 계정만 통과). 이상한 글자가 오면 통과시키지 않는다. */
const mdFp = function(s){var K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2],H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],t,L,n,b=[],w=[],i,j;try{t=unescape(encodeURIComponent(String(s==null?'':s).trim().toLowerCase()))}catch(e){t=''}L=t.length;n=(((L+8)>>6)+1)*16;for(i=0;i<n;i++)b[i]=0;for(i=0;i<L;i++)b[i>>2]|=(t.charCodeAt(i)&255)<<(24-(i%4)*8);b[L>>2]|=0x80<<(24-(L%4)*8);b[n-1]=(L*8)|0;b[n-2]=Math.floor(L*8/4294967296)|0;function r(x,k){return(x>>>k)|(x<<(32-k));}for(i=0;i<n;i+=16){var a=H[0],c=H[1],d=H[2],e=H[3],f=H[4],g=H[5],h=H[6],m=H[7];for(j=0;j<64;j++){if(j<16)w[j]=b[i+j]|0;else{var x=w[j-15],y=w[j-2];w[j]=(w[j-16]+(r(x,7)^r(x,18)^(x>>>3))+w[j-7]+(r(y,17)^r(y,19)^(y>>>10)))|0;}var t1=(m+(r(f,6)^r(f,11)^r(f,25))+((f&g)^(~f&h))+K[j]+w[j])|0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&c)^(a&d)^(c&d)))|0;m=h;h=g;g=f;f=(e+t1)|0;e=d;d=c;c=a;a=(t1+t2)|0;}H[0]=(H[0]+a)|0;H[1]=(H[1]+c)|0;H[2]=(H[2]+d)|0;H[3]=(H[3]+e)|0;H[4]=(H[4]+f)|0;H[5]=(H[5]+g)|0;H[6]=(H[6]+h)|0;H[7]=(H[7]+m)|0;}var o='';for(i=0;i<8;i++)o+=('00000000'+(H[i]>>>0).toString(16)).slice(-8);return o;};
const SSO_ALLOWED_FP = ["4b92945e547a0ae243dd55d2f404251d5562c2dbacd965db5646ce7e551fa877", "b3ab74436ca2504a4c522355e23ebc5c837c55291c37ddb9122945bfae799e47"];   // 명진 · 수빈 (주소 대신 지문 — 261225)
const SSO_SLOTS = ["mjcal", "saju", "pmview"];                           // 찾는 순서 (maydly-office 는 넣지 않는다)
const SSO_WAIT_MS = 2000;
const ssoKey = (name) => "firebase:authUser:" + CFG.apiKey + ":" + name;
const ssoOk = (email) => SSO_ALLOWED_FP.indexOf(mdFp(email)) >= 0;

// IndexedDB 의 Firebase 로그인 기록을 «읽기만» 한다. DB 가 없으면 만들지 않는다(업그레이드를 취소).
function ssoIdbGet(key) {
  return new Promise((resolve) => {
    let req;
    try { req = indexedDB.open("firebaseLocalStorageDb"); } catch (e) { resolve(null); return; }
    req.onupgradeneeded = () => { try { req.transaction.abort(); } catch (e) {} };
    req.onerror = (ev) => { try { ev.preventDefault(); } catch (e) {} resolve(null); };
    req.onsuccess = () => {
      const idb = req.result;
      const done = (v) => { try { idb.close(); } catch (e) {} resolve(v); };
      try {
        if (!idb.objectStoreNames.contains("firebaseLocalStorage")) { done(null); return; }
        const g = idb.transaction(["firebaseLocalStorage"], "readonly").objectStore("firebaseLocalStorage").get(key);
        g.onsuccess = () => done(g.result && g.result.value ? g.result.value : null);
        g.onerror = () => done(null);
      } catch (e) { done(null); }
    };
  });
}

// 그 칸의 로그인 기록이 어느 저장소에 있는지(허용 계정일 때만) — 없거나 허용 계정이 아니면 null
async function ssoWhere(name) {
  const key = ssoKey(name);
  let raw = null;
  try { raw = localStorage.getItem(key); } catch (e) {}
  if (raw) {
    let u = null;
    try { u = JSON.parse(raw); } catch (e) {}
    return u && ssoOk(u.email) ? browserLocalPersistence : null;
  }
  const v = await ssoIdbGet(key);
  return v && ssoOk(v.email) ? indexedDBLocalPersistence : null;
}

async function ssoBridge() {
  if (typeof auth.authStateReady === "function") await auth.authStateReady();
  else await new Promise((r) => { const off = onAuthStateChanged(auth, () => { off(); r(); }); });
  if (auth.currentUser) return;                       // 홈 칸에 이미 로그인 — 손대지 않는다
  for (const name of SSO_SLOTS) {
    if (auth.currentUser) return;                     // 그사이 홈에서 직접 로그인했으면 멈춘다
    let per = null;
    try { per = await ssoWhere(name); } catch (e) {}
    if (!per) continue;
    let made = false, oApp = null;
    try {
      made = !getApps().some((a) => a.name === name);
      oApp = made ? initializeApp(CFG, name) : getApp(name);
      let oAuth;
      try { oAuth = initializeAuth(oApp, { persistence: per }); }   // 저장소 하나만 — 기록을 옮기거나 지우지 않는다
      catch (e) { if (e && e.code === "auth/already-initialized") oAuth = getAuth(oApp); else throw e; }
      await oAuth.authStateReady();
      const other = oAuth.currentUser;
      if (other && ssoOk(other.email) && !auth.currentUser) {
        await updateCurrentUser(auth, other);         // 홈 칸(기본)에 복사 → onAuthStateChanged 가 로그인으로 알린다
        return;
      }
    } catch (e) {
      // 이 칸은 건너뛴다(홈은 원래처럼 로그인 버튼을 보여준다)
    } finally {
      if (made && oApp) deleteApp(oApp).catch(() => {});   // 이 페이지에서 잠깐 연 칸만 닫는다(저장된 기록은 그대로)
    }
  }
}
const ssoReady = Promise.race([
  ssoBridge().catch(() => {}),
  new Promise((r) => setTimeout(r, SSO_WAIT_MS))
]);

// ── 로그인 ────────────────────────────────────────────────────
// 다리가 끝난 뒤(최대 2초) 로그인 상태를 알린다 — 로그아웃 화면이 잠깐 떴다가 바뀌는 깜빡임을 막는다.
export function onUser(cb) {
  let off = null, stop = false;
  ssoReady.then(() => { if (!stop) off = onAuthStateChanged(auth, cb); });
  return () => { stop = true; if (off) off(); };
}
// maydly 통합 로그인 (260929) — 끝
// ═════════════════════════════════════════════════════════════

// 리다이렉트로 로그인하고 돌아온 경우를 먼저 받아준다(폰에서 이 경로를 탄다)
getRedirectResult(auth).catch(() => {});

/**
 * 구글 로그인.
 * 폰(특히 사파리·인앱 브라우저)은 팝업을 막는 경우가 많다.
 * 팝업이 막히면 전체화면 리다이렉트로 자동 전환한다. (설문데이터 페이지와 같은 방식)
 */
export async function login() {
  const provider = new GoogleAuthProvider();
  try {
    return await signInWithPopup(auth, provider);
  } catch (e) {
    try {
      return await signInWithRedirect(auth, provider);
    } catch (e2) {
      throw new Error('로그인에 실패했어요. 주소창 옆 쿠키 설정에서 이 사이트를 허용하거나 사파리로 열어보세요.');
    }
  }
}
export function logout() {   // 로그아웃하면 이 기기에 둔 명진노트 열쇠도 버린다(261226)
  import("../../lock/core.js").then(() => globalThis.MJLOCK.drop()).catch(() => {});
  return signOut(auth);
}
export function currentUser() { return auth.currentUser; }

// ── 읽기 결과 기억 (한 번 그릴 때 같은 문서를 여러 번 읽지 않게) ──
// 로그인 계정이 바뀌면 resetCache() 로 비운다. (메모리 안의 변수만 — 저장소에 쓰지 않는다)
let _memo = {};
export function resetCache() { _memo = {}; }
function once(key, fn) {
  if (!(key in _memo)) {
    const p = Promise.resolve(fn());
    _memo[key] = p;
    // 못 읽음(null)·오류는 기억하지 않는다 — 일시적 실패가 새로고침 전까지 '—' 로 굳지 않게, 다음 그리기에서 다시 읽는다
    p.then((v) => { if (v === null && _memo[key] === p) delete _memo[key]; },
           () => { if (_memo[key] === p) delete _memo[key]; });
  }
  return _memo[key];
}

// ── 날짜 도우미 (기기 시계 기준, 'YYYY-MM-DD') ─────────────────
const pad2 = (n) => String(n).padStart(2, "0");
const fd = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const parseDS = (ds) => { const a = String(ds).split("-").map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const todayISO = () => fd(new Date());
const monthPrefix = () => todayISO().slice(0, 7);          // 'YYYY-MM'
const addDays = (iso, n) => { const d = parseDS(iso); d.setDate(d.getDate() + n); return fd(d); };
const dDiff = (from, to) => Math.round((parseDS(to) - parseDS(from)) / 86400000);
const addMonthKey = (mk, n) => { const a = mk.split("-").map(Number); const d = new Date(a[0], a[1] - 1 + n, 1); return d.getFullYear() + "-" + pad2(d.getMonth() + 1); };

// 못 읽으면 null. 빈 배열([])과 못 읽음(null)은 다른 뜻이다.
function mjDoc(kind) {
  return once("mj:" + kind, async () => {
    try {
      const s = await getDoc(doc(db, "mjApp", kind));
      if (!s.exists()) return null;
      const j = s.data().json;
      if (!j) return null;
      return JSON.parse(j);
    } catch (e) { return null; }
  });
}

function lsJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) { return null; }
}

// ══════════════════════════════════════════════════════════════
// A-1. 예약 캘린더 (mj_cal/events) — 관리자 캘린더 규칙을 그대로 옮김
//      출처: maydly-cal/admin.html
// ══════════════════════════════════════════════════════════════

// 라벨 이름 (admin.html:668-680 LABELS)
const CAL_LABEL_NAME = {
  studio_m: "남스튜디오", studio_f: "여스튜디오", outdoor: "야외",
  studio_pay: "스튜디오페이", outdoor_pay: "야외페이", pa_shoot: "PA촬영",
  rest: "휴무", brand: "브랜드/상업", personal: "개인", suvin: "수빈"
};
export const labelName = (k) => CAL_LABEL_NAME[k] || (k ? String(k) : "라벨 없음");
export const isPayLabel = (k) => k === "studio_pay" || k === "outdoor_pay";

// 촬영으로 세는 라벨 (admin.html:1656 DASH_SHOOT = 745 DELIV_LABELS 와 같은 목록)
const SHOOT_LABELS = ["studio_m", "studio_f", "outdoor", "studio_pay", "outdoor_pay", "brand"];
const EXT_LABELS = ["suvin"];                                     // admin.html:684
// 노쇼·취소만 '실제 예약 아님' (admin.html:704-717 STATUS.active)
const stActive = (s) => s !== "nosh" && s !== "cancel";
const isExt = (e) => !!e && (!!e.ext || EXT_LABELS.includes(e.label));
/** 관리자 대시보드가 '촬영'으로 세는 일정 (admin.html:1660 isShootEv) */
export const isShootEv = (e) => !!e && SHOOT_LABELS.includes(e.label) && stActive(e.status);

// 목표 기준 (admin.html:1658-1659 — 관리자 캘린더에서 바꾸면 여기도 바꿀 것)
export const WEEK_TARGET = 10;          // 이번 주 촬영 10명
export const MONTH_TARGET = 3200000;    // 이번 달 수익 320만원

// 촬영 금액 (admin.html PRICE_TABLE · evAmount) — 금액은 소스에 적지 않는다(공개 저장소, 운영-003 17)
//  관리자 캘린더와 같은 금액표(mj_cal/prices)를 로그인해서 읽는다(calEvents 가 일정과 함께 읽음).
//  같은 주소라 관리자 캘린더가 이 기기에 기억해 둔 금액표(maydly_prices_v1)로 먼저 시작한다.
const PRICE_TABLE = [
  { from: "2025-01-01", p: { studio_f: "studio", studio_m: "studio" } },  // (261221 명진 «2025년도 같아») 2025년 예약비도 같은 금액표 값
  { from: "2026-01-01", p: { studio_f: "studio", studio_m: "studio" } }   // 값 = 금액표 이름
];
const PRICE_KEYS = ["studio", "buy_raw", "buy_color", "ret", "wm"];
function cleanPrices(o) {
  if (!o || typeof o !== "object") return null;
  const n = (v) => { v = Number(v); return Number.isFinite(v) && v >= 1000 && v <= 100000000 ? Math.round(v) : null; };
  const p = {};
  PRICE_KEYS.forEach((k) => { const v = n(o[k]); if (v != null) p[k] = v; });
  const sel = (Array.isArray(o.sel) ? o.sel : []).map(n).filter((v) => v != null);
  if (sel.length) p.sel = sel.slice(0, 2);
  return Object.keys(p).length ? p : null;
}
let PRICES = cleanPrices(lsJSON("maydly_prices_v1"));
function fixedPriceOf(label, ds) {
  let hit = null;
  PRICE_TABLE.forEach((r) => { if (String(ds) >= r.from) hit = r; });
  const k = hit && hit.p[label];
  return k && PRICES && PRICES[k] != null ? PRICES[k] : null;
}
/** 일정에 적은 금액 > 고정 단가(½ 반값) > 미입력(null) */
export function evAmount(e) {
  if (!e) return null;
  if (e.amount != null && e.amount !== "") {
    const n = Number(e.amount);
    return Number.isFinite(n) ? n : null;
  }
  const p = fixedPriceOf(e.label, e.date);
  if (p == null) return null;
  return e.half ? Math.round(p / 2) : p;
}
/** 사진 구매 · 추가 요청 (admin.html evMoney 와 같은 계산) — 금액표가 없으면 0.
 *  2번 색보정은 일정마다 고른 금액(buyAmt), 워터마크 제거는 유료로 고른 것(wmPay)만 센다. 안 고른 건 «확인 필요». */
export function evMoney(e) {
  const r = { buy: 0, buyPending: false, wmPending: false, extra: 0 };
  if (!e || !PRICES) return r;
  const pr = (k) => (PRICES[k] != null ? PRICES[k] : 0);
  if (e.status === "buy_select") { const v = Number(e.buyAmt) || 0; if (v > 0) r.buy = v; else r.buyPending = true; }
  else if (e.status === "buy_raw" || e.status === "buy_color") r.buy = pr(e.status);
  const ret = Math.max(0, parseInt(e.extraRet, 10) || 0) * pr("ret");
  let wm = 0;
  if (e.wm) { if (e.wmPay === "paid") wm = pr("wm"); else if (e.wmPay !== "free") r.wmPending = true; }
  r.extra = ret + wm + Math.max(0, Number(e.rushAmt) || 0);
  return r;
}
/** 노쇼 예약비 (admin.html noshKeep 과 같은 계산) — 노쇼 사유로 정한다:
 *  환불 사유(고객·내 사유)의 «80%» = 예약비 20%가 수익 · «100%» = 0원 · 그 밖의 사유 = 예약비 전부(환불 없음). */
const NOSH_REFUND = { "고객 사유 환불(80%)": 0.8, "고객 사유 환불(100%)": 1, "내 사유 환불(80%)": 0.8, "내 사유 환불(100%)": 1 };
export function noshKeep(e) {
  if (!e || e.status !== "nosh") return null;
  const fee = evAmount(e), reason = String(e.noshReason || "").split(" — ")[0], rf = NOSH_REFUND[reason] || 0;
  return { fee, keep: fee == null ? null : Math.round(fee * (1 - rf)), rule: rf >= 1 ? "full" : rf > 0 ? "80" : "none", reason };
}

// 전달 기한 (admin.html:744-805)
const DELIV_SINCE = "2026-07-14";   // 이 날짜 이전 촬영은 이미 전달한 것으로 본다
const ALERT_LEAD = 3;               // 기한 며칠 전부터 급한 일로 볼지
const OUTFIT_LEAD = 3;              // 의상확인 — 촬영 며칠 전부터
const BASIC_DUE = { m: 1 };
const BUY_DUE = { buy_select: { w: 2 }, buy_raw: { w: 2 }, buy_color: { m: 1 } };
// (261229 운영-043) 관리자 캘린더와 같게 — DUE2_FROM 부터 찍은 촬영: 기본 보정본(10장) 2주 · 2번 색보정 1주 / 그날부터 받은 «10장 셀렉»: 받은 날 + 2주
const DUE2_FROM = "2026-12-30", BASIC_DUE2 = { w: 2 }, BUY_DUE2 = { buy_select: { w: 1 } }, PICK_DUE = { w: 2 };
const dueNew = (e) => String(e.date || "") >= DUE2_FROM;
const basicDue = (e) => (e.pickWait ? (e.pickGot && String(e.pickGot) >= DUE2_FROM ? addDue(e.pickGot, PICK_DUE) : null) : addDue(e.date, dueNew(e) ? BASIC_DUE2 : BASIC_DUE));   // null = 기한 없음(셀렉 기다림 · 예전에 받은 셀렉)
const buyDue = (e) => { const r = (dueNew(e) && BUY_DUE2[e.status]) || BUY_DUE[e.status]; return r ? addDue(e.date, r) : null; };
const earlyDaysOf = (e, kind) => (kind === "buy" && e.status === "buy_select" && dueNew(e) ? 3 : SEND_EARLY_DAYS);   // 새 2번 색보정만 3일 전(7일 전이면 촬영 당일)
const DLV_TITLE = { basic: "기본 보정본", buy_select: "2번 색보정", buy_raw: "전체 원본",
                    buy_color: "전체 색보정", rush: "긴급 보정본", outfit: "의상확인" };
function addDue(ds, due) {
  const d = parseDS(ds);
  if (due.m) {
    const day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + due.m);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
  }
  if (due.w) d.setDate(d.getDate() + due.w * 7);
  return fd(d);
}
export function dueText(n) { return n < 0 ? `${-n}일 지남` : n === 0 ? "오늘까지" : `${n}일 남음`; }
function isDelivTarget(e) {
  return !!e && !isExt(e) && stActive(e.status) && SHOOT_LABELS.includes(e.label) && e.date >= DELIV_SINCE;
}
// (261103) 관리자 캘린더 운영-003 18번과 같게 — 수빈이 보내는 기본 보정본·구매분은 고객 기한 7일 전이 «보낼 날»(admin.html sendDayOf).
// 규칙을 정한 날(11/3)부터 이어지게: 보낼 날 = max(고객 기한 − 7일, min(고객 기한, 11/9)). 긴급·명진 «보낼 계획»·고객 10장 셀렉 기다림은 그대로.
const SEND_EARLY_DAYS = 7, SEND_EARLY_FROM = "2026-11-03";
const SEND_EARLY_CAP = addDays(SEND_EARLY_FROM, SEND_EARLY_DAYS - 1);   // 2026-11-09
function sendDayOf(due, n = SEND_EARLY_DAYS) {
  if (!due) return due;
  const a = addDays(due, -n), b = due < SEND_EARLY_CAP ? due : SEND_EARLY_CAP;
  return a > b ? a : b;
}
// 줄 세우기도 관리자와 같게(admin.html alertCmp) — ① 고객 기한(긴급은 약속 기한, 상담 고객은 원래 기한)까지 이미 지난 건(많이 지난 순)
//  ② 보낼 날만 지난 건 ③ 나머지 — ②③은 보낼 날 순
const alertCustOf = (a) => a.cust || a.orig || a.due;
const alertTier = (a, today) => (dDiff(today, alertCustOf(a)) < 0 ? 0 : a.left < 0 ? 1 : 2);
const alertCmp = (today) => (a, b) => {
  const ta = alertTier(a, today), tb = alertTier(b, today);
  if (ta !== tb) return ta - tb;
  if (ta === 0) { const d = dDiff(today, alertCustOf(a)) - dDiff(today, alertCustOf(b)); if (d) return d; }
  return a.left - b.left || String(alertCustOf(a)).localeCompare(String(alertCustOf(b))) || String(a.due).localeCompare(String(b.due));
};

/**
 * 지금 챙겨야 할 일 — 관리자 캘린더 buildAlerts 를 읽기만 하도록 옮긴 것.
 * kind: outfit(의상확인) · rush(긴급 보정본) · basic(기본 보정본) · buy(구매분)
 * 결과: [{kind, title, e, due, left, urgent, cust?, early?, plan?}] — 고객 쪽 날짜가 급한 순(관리자 alertCmp)
 * (261103) 기본 보정본·구매분의 due/left 는 «보낼 날»(고객 기한 7일 전) 기준, cust = 고객 기한. 상담 고객 «보낼 계획»은 계획일, 셀렉 기다림은 뺌.
 */
export function buildAlerts(evs, today = todayISO()) {
  const out = [];
  (evs || []).forEach((e) => {
    if (!e || isExt(e) || !stActive(e.status)) return;
    if (e.status === "booked" && SHOOT_LABELS.includes(e.label)) {
      const left = dDiff(today, e.date);
      if (left >= 0 && left <= OUTFIT_LEAD) out.push({ kind: "outfit", title: DLV_TITLE.outfit, e, due: e.date, left, urgent: true });
    }
    if (e.dlvRush && !e.dlvRushDone) {
      const left = dDiff(today, e.dlvRush);
      out.push({ kind: "rush", title: DLV_TITLE.rush, e, due: e.dlvRush, left, urgent: left <= ALERT_LEAD });
    }
    if (!isDelivTarget(e) || e.date > today) return;
    if (!e.dlvBasic) {
      if (e.planBasic) {   // (261103) 16번 상담 고객 «보낼 계획»(명진) — 계획일 기준, 7일 앞당기지 않음
        const left = dDiff(today, e.planBasic);
        out.push({ kind: "basic", title: DLV_TITLE.basic + " (내 계획)", e, due: e.planBasic, left, urgent: left <= ALERT_LEAD, plan: true, orig: basicDue(e) });
      } else if (basicDue(e)) {   // 고객 10장 셀렉 기다림은 기한 없음(admin.html basicDueOf 와 같게)
        const cust = basicDue(e), due = sendDayOf(cust, earlyDaysOf(e, "basic")), left = dDiff(today, due);
        out.push({ kind: "basic", title: DLV_TITLE.basic + (due !== cust ? " (보낼 날)" : ""), e, due, left, urgent: left <= ALERT_LEAD, cust, early: due !== cust });
      }
    }
    const bd = buyDue(e);
    if (bd && !e.dlvBuy) {
      const t = DLV_TITLE[e.status] || "구매분";
      if (e.planBuy) {   // (261103) 16번 상담 고객 «보낼 계획»(명진)
        const left = dDiff(today, e.planBuy);
        out.push({ kind: "buy", title: t + " (내 계획)", e, due: e.planBuy, left, urgent: left <= ALERT_LEAD, plan: true, orig: bd });
      } else {
        const due = sendDayOf(bd, earlyDaysOf(e, "buy")), left = dDiff(today, due);
        out.push({ kind: "buy", title: t + (due !== bd ? " (보낼 날)" : ""), e, due, left, urgent: left <= ALERT_LEAD, cust: bd, early: due !== bd });
      }
    }
  });
  return out.sort(alertCmp(today));
}
/** 납품(보정본 전달)만 — 의상확인은 뺀다 */
export const isDelivery = (a) => a && (a.kind === "basic" || a.kind === "buy" || a.kind === "rush");

// ── 알림 단계 (v2.3, 명진 260929 「긴급은 안 됐으면 일주일·3일 전에 알림」) ──
// 기한 있는 일이 아직 안 됐으면, 기한까지 남은 날로 단계를 매긴다. 읽기만 한다.
//  over = 기한 지남 · d3 = 오늘~3일 남음(관리자 캘린더 ALERT_LEAD 와 같은 선) · d7 = 4~7일 남음
export const STAGE_URGENT = ALERT_LEAD;   // 3
export const STAGE_WARN = 7;
export function stageOf(left) {
  if (typeof left !== "number" || !Number.isFinite(left)) return null;
  return left < 0 ? "over" : left <= STAGE_URGENT ? "d3" : left <= STAGE_WARN ? "d7" : null;
}
/**
 * 단계별로 묶은 «기한 있는 일» — 보정본 전달(기본·구매분·긴급) · 의상 확인(촬영일이 기한) · 명진앱 할 일(기한 있는 것).
 * 기한 계산은 buildAlerts 그대로. 의상 확인만 창을 넓힌다 — 관리자 캘린더는 촬영 3일 전부터 알리고(OUTFIT_LEAD),
 * 홈은 같은 조건(예약완료·촬영 라벨·아직 안 지난 촬영)으로 7일 전부터 «주의»에 미리 보여 준다.
 * evs: calEvents() 결과 · tod: todos() 결과 — 못 읽었으면(null) 그쪽은 빠지고 calOk/todoOk 가 false.
 * 결과: {over:[], d3:[], d7:[], calOk, todoOk} — 각 항목 {kind, title, due, left, stage, e?(일정), todo?(할 일)}, 급한 순
 */
export function stageItems(evs, tod, today = todayISO()) {
  const S = { over: [], d3: [], d7: [], calOk: !!evs, todoOk: !!tod };
  const add = (a) => { const s = stageOf(a.left); if (s) S[s].push(Object.assign({ stage: s }, a)); };
  if (evs) {
    buildAlerts(evs, today).forEach((a) => { if (a.kind !== "outfit") add(a); });
    evs.forEach((e) => {
      if (!e || isExt(e) || !stActive(e.status)) return;
      if (e.status === "booked" && SHOOT_LABELS.includes(e.label)) {
        const left = dDiff(today, e.date);
        if (left >= 0 && left <= STAGE_WARN) add({ kind: "outfit", title: DLV_TITLE.outfit, e, due: e.date, left, urgent: left <= OUTFIT_LEAD });
      }
    });
  }
  if (tod && Array.isArray(tod.dated)) {
    tod.dated.forEach((x) => add({ kind: "todo", title: String(x.text || "").trim() || "할 일", todo: x, due: x.due, left: dDiff(today, x.due) }));
  }
  const ord = alertCmp(today);   // (261103) 관리자와 같은 줄 세우기
  S.over.sort(ord); S.d3.sort(ord); S.d7.sort(ord);
  return S;
}

/** 예약 이벤트 전체. 관리자 캘린더가 쓰는 mj_cal/events 를 «읽기만» 한다. */
export function calEvents() {
  return once("cal", async () => {
    try {
      const s = await getDoc(doc(db, "mj_cal", "events"));
      if (!s.exists()) return null;
      const b = s.data().blob;
      if (!b) return null;
      const j = JSON.parse(b);
      const list = Array.isArray(j) ? j : j.events;
      if (!Array.isArray(list)) return null;
      // 금액표도 같이 읽는다(운영-003 17) — 없으면 금액표 없음, 못 읽으면 이 기기에 기억된 것 그대로
      try {
        const ps = await getDoc(doc(db, "mj_cal", "prices"));
        PRICES = ps.exists() && ps.data().blob ? cleanPrices(JSON.parse(ps.data().blob)) : null;
      } catch (e) { /* 그대로 */ }
      // 블랙 목록도 같이 읽는다(운영-003 26 — 관리자 캘린더 «블랙으로 두기», mj_cal/black). 못 읽으면 지난번 것 그대로
      try {
        const bs = await getDoc(doc(db, "mj_cal", "black"));
        const bo = bs.exists() && bs.data().blob ? JSON.parse(bs.data().blob) : null;
        BLACK = bo && Array.isArray(bo.list) ? bo.list.filter((b) => b && b.on) : [];
      } catch (e) { /* 그대로 */ }
      // 관리자 캘린더가 불러올 때와 같게(admin.html:1361, 685):
      //  id 90000 이상(구글 캘린더에서 온 임시 일정)은 빼고, 옛 라벨(holiday→rest, nopay→studio_f)은 바꿔 읽는다.
      //  원본은 건드리지 않고 복사본만 바꾼다.
      return list.filter((e) => e && !(e.id >= 90000)).map((e) => {
        const c = Object.assign({}, e);
        if (c.label === "holiday") c.label = "rest";
        if (c.label === "nopay") c.label = "studio_f";
        return c;
      });
    } catch (e) { return null; }
  });
}

// 일정의 시작·끝 시각(ms). 시간 없는 일정은 그날 하루 전체로 본다.
export function evStartMs(e) {
  const d = parseDS(e.date);
  if (e.time && !e.allDay) {
    const t = String(e.time).split(":").map(Number);
    d.setHours(t[0] || 0, t[1] || 0, 0, 0);
  }
  return d.getTime();
}
export function evEndMs(e) {
  if (e.time && !e.allDay) return evStartMs(e) + (Number(e.dur) || 2) * 3600000;
  const d = parseDS(e.date);
  d.setDate(d.getDate() + Math.max(1, Math.round((Number(e.dur) || 24) / 24)));
  return d.getTime();
}

/** 다음 촬영 — 지금 이후(진행 중 포함) 가장 가까운 촬영, 앞으로 days 일 안에서 */
export function nextShoot(evs, now = new Date(), days = 14) {
  const t = fd(now), to = addDays(t, days), nowMs = now.getTime();
  const list = evs.filter((e) => isShootEv(e) && e.date >= t && e.date <= to && evEndMs(e) > nowMs)
                  .sort((a, b) => evStartMs(a) - evStartMs(b));
  return {
    next: list[0] || null,
    upcoming: list.length,
    todayCount: evs.filter((e) => isShootEv(e) && e.date === t).length
  };
}

/** 아직 시작 안 한 촬영(남은 촬영) — 내일 이후 + 오늘인데 시작 시각 전. 오늘 저녁 촬영을 '지난 촬영'으로 세지 않기 위함 */
export const isLaterShoot = (e, now = new Date()) =>
  e.date > fd(now) || (e.date === fd(now) && evStartMs(e) > now.getTime());

/** 이번 주(일~토) 촬영 수 · 이번 달 수익 — 관리자 대시보드 dashData 와 같은 계산 (admin.html:1700-1719) */
export function calStats(evs, now = new Date()) {
  const today = fd(now);
  const sun = new Date(now); sun.setHours(0, 0, 0, 0); sun.setDate(sun.getDate() - sun.getDay());
  const wkFrom = fd(sun), wkTo = addDays(wkFrom, 6);
  const mk = today.slice(0, 7);
  const week = evs.filter((e) => isShootEv(e) && e.date >= wkFrom && e.date <= wkTo);
  const month = evs.filter((e) => isShootEv(e) && String(e.date).slice(0, 7) === mk);
  let sum = 0, noAmt = 0, planSum = 0, planNoAmt = 0, planN = 0, doneN = 0;
  month.forEach((e) => {
    const a = evAmount(e), mo = evMoney(e);
    if (a == null) noAmt++; else sum += a;
    sum += mo.buy + mo.extra;                          // (운영-003 17) 사진 구매·추가 요청도 — 관리자 «이번 달 수익»과 같게
    if (mo.buyPending) noAmt++;                        // 관리자: 미입력 = 금액 미입력 + 2번 금액·워터마크 확인 필요
    if (mo.wmPending) noAmt++;
    if (isLaterShoot(e, now)) { planN++; if (a == null) planNoAmt++; else planSum += a; }
    else doneN++;
  });
  // (운영-003 17) 노쇼 예약비 — 촬영 건수엔 안 넣고 남는 예약비만 이번 달 수익에(관리자와 같게)
  evs.forEach((e) => {
    if (!e || !SHOOT_LABELS.includes(e.label) || String(e.date).slice(0, 7) !== mk) return;
    const k = noshKeep(e); if (k && k.keep) sum += k.keep;
  });
  return {
    today, wkFrom, wkTo, weekCount: week.length, weekTarget: WEEK_TARGET,
    monthKey: mk, monthN: month.length, monthSum: sum, monthNoAmt: noAmt, monthTarget: MONTH_TARGET,
    doneN, planN, planSum, planNoAmt
  };
}

/** 최근 n개월 캘린더 예상 수익 — 달마다 calStats 와 같은 계산(관리자 대시보드 달별 수익과 같은 값).
 *  돈 › 수입·지출 그래프의 «예상 수입(캘린더)» 막대. 가계부(입금 확인)와 따로 본다.
 *  pending = 금액 미입력 + 2번 구매 금액·워터마크 확인 필요(예상에서 빠진 건수). */
export function calMonthly(evs, n = 6, mk = monthPrefix()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addMonthKey(mk, -i), ym = k.split("-").map(Number);
    const s = calStats(evs, new Date(ym[0], ym[1] - 1, 15, 12));   // 그 달 한가운데 — 달 합계는 날짜와 무관
    out.push({ mk: k, month: ym[1], sum: s.monthSum, n: s.monthN, pending: s.monthNoAmt });
  }
  return out;
}

// 사람 묶기 기준 (admin.html:1739 — 띄어쓰기·괄호·끝의 '님' 을 뗀다)
export const personKey = (s) => String(s || "").replace(/\s+/g, "").replace(/\(.*?\)/g, "").replace(/(님)+$/, "");

/** 노쇼 이력 — 사람별 {name, cnt, last, reasons[]} · «내 사유 환불»은 거르는 기준이 아니라 뺀다(운영-003 26, 관리자 캘린더와 같게) */
export function noshHistory(evs) {
  const map = Object.create(null);   // 이름이 constructor·toString 같은 내부 단어여도 안전하게(상속값 없음)
  evs.forEach((e) => {
    if (!e || e.status !== "nosh") return;
    if (/^내 사유 환불/.test(String(e.noshReason || ""))) return;
    const k = personKey(e.client); if (!k) return;
    const o = map[k] || (map[k] = { name: e.client, cnt: 0, last: "", reasons: [] });
    o.cnt++;
    if (e.date > o.last) o.last = e.date;
    const r = String(e.noshReason || "").split(" — ")[0];
    if (r && o.reasons.indexOf(r) < 0) o.reasons.push(r);
  });
  return map;
}

// 블랙 (운영-003 26 — admin.html r26Same 과 같은 기준)
//  인스타·전화가 같거나 블랙으로 둔 그 일정이면 같은 분(lv 2) · 이름만 같으면 «같은 분인지 확인»(lv 1) · 둘 다 적혀 있는데 다르면 다른 분
let BLACK = [];
const bkPhone = (s) => { let d = String(s || "").replace(/\D/g, ""); if (/^82/.test(d)) d = "0" + d.slice(2); return d.length >= 9 && d.length <= 12 ? d : ""; };
const bkNum = (s) => /^[\d\s\-+().]+$/.test(String(s || "").trim());
const bkInsta = (s) => {
  s = String(s || "").trim().toLowerCase(); if (!s || bkNum(s)) return ""; s = s.replace(/^https?:\/\//, "");
  const m = s.match(/^((www|m)\.)?(instagram\.com|instagr\.am)(\/+(.*))?$/);
  if (m) { const seg = (m[5] || "").split(/[\/?#]/).filter(Boolean); if (seg[0] === "stories") seg.shift(); if (!seg.length || /^(p|reel|reels|tv|explore|accounts|direct)$/.test(seg[0])) return ""; s = seg[0]; }
  return s.replace(/^@+/, "").replace(/[\/?#].*$/, "").replace(/[^a-z0-9._]/g, "");
};
const bkId = (name, insta, phone) => ({ name: personKey(name), insta: bkInsta(insta), phone: bkPhone(phone) || (bkNum(insta) ? bkPhone(insta) : "") });
function bkSame(a, b) {
  if ((a.insta && b.insta && a.insta === b.insta) || (a.phone && b.phone && a.phone === b.phone)) return 2;
  if ((a.insta && b.insta) || (a.phone && b.phone)) return 0;
  return a.name && a.name.length >= 2 && a.name === b.name ? 1 : 0;
}
/** 이 일정의 분이 블랙인지 — {lv:2|1} 또는 null */
export function blackOf(e) {
  if (!e || !BLACK.length) return null;
  const id = bkId(e.client, e.insta, e.phone); let lv = 0;
  BLACK.forEach((b) => { let s = bkSame(bkId(b.name, b.insta, b.phone), id); if (b.ev != null && b.ev === e.id) s = 2; if (s > lv) lv = s; });   // 블랙으로 둔 바로 그 일정도
  return lv ? { lv } : null;
}

// ══════════════════════════════════════════════════════════════
// A-2. 명진앱 (mjApp/{kind}) — 출처: note/myapp/index.html · parse.js
// ══════════════════════════════════════════════════════════════

// 가계부 합계 규칙 (myapp/index.html:1457 MOVE · 1767 sumReal)
//  이체·충전·ATM 분류는 수입/지출 합계에서 뺀다.
//  → 고수빈 입금(이체·지인정산)·OTT쉐어 입금(이체·OTT쉐어)·본인계좌 이동이 여기서 빠진다(parse.js:40,50).
//  → 노쇼 예약금은 '수입·촬영/사업'으로 남는다(노쇼 = 수입).
const MOVE = /이체|충전|ATM|현금·ATM/;
export const isMove = (t) => MOVE.test(String((t && t.cat) || ""));
const isUnclassified = (t) => String((t && t.cat) || "").indexOf("미분류") === 0;   // parse.js:121

/** 가계부 전체 배열 (못 읽으면 null) */
export async function ledgerAll() {
  const arr = await mjDoc("ledger");
  return Array.isArray(arr) ? arr.filter((x) => x && typeof x.date === "string") : null;
}

/** 이번달 가계부 — 수입/지출(이체 제외)·건수·미분류 건수(전체 기간) */
export function ledgerThisMonth(arr, mk = monthPrefix()) {
  const cur = arr.filter((x) => x.date.slice(0, 7) === mk);
  let income = 0, expense = 0;
  cur.forEach((t) => {
    if (isMove(t)) return;
    const a = Number(t.amt) || 0;
    if (t.type === "in") income += a; else expense += a;
  });
  const unc = arr.filter(isUnclassified);
  return { monthKey: mk, income, expense, count: cur.length, unclassified: unc.length };
}

/** 최근 n개월 달별 수입/지출 — 그 달 거래가 하나도 없으면 in/out 이 null(가져오기 전) */
export function ledgerMonthly(arr, n = 6, mk = monthPrefix()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addMonthKey(mk, -i);
    const list = arr.filter((t) => t.date.slice(0, 7) === k);
    let inc = 0, exp = 0;
    list.forEach((t) => {
      if (isMove(t)) return;
      const a = Number(t.amt) || 0;
      if (t.type === "in") inc += a; else exp += a;
    });
    out.push({ mk: k, month: Number(k.slice(5)), count: list.length,
               in: list.length ? inc : null, out: list.length ? exp : null });
  }
  return out;
}

/** 이번달 지출을 분류별로 (이체·충전 제외) */
export function expenseByCat(arr, mk = monthPrefix()) {
  const by = Object.create(null);
  let total = 0, count = 0;
  arr.forEach((t) => {
    if (t.date.slice(0, 7) !== mk || t.type !== "out" || isMove(t)) return;
    const a = Number(t.amt) || 0;
    const c = t.cat || "기타";
    by[c] = (by[c] || 0) + a; total += a; count++;
  });
  const cats = Object.keys(by).map((c) => ({ cat: c, amt: by[c] })).sort((a, b) => b.amt - a.amt);
  return { monthKey: mk, total, count, cats };
}

/** 미분류 거래 — 최근 날짜 순 */
export function unclassifiedList(arr) {
  return arr.filter(isUnclassified)
            .sort((a, b) => ((b.date || "") + (b.time || "")).localeCompare((a.date || "") + (a.time || "")));
}

// 캘린더 대조 (myapp/index.html:1981-1983, 2073-2117 matchCalendar 를 읽기만 하도록 옮김)
const CAL_DAYS = 60;                       // 입금일 앞뒤 60일
const CAL_TARGET = /수입·촬영|미분류/;       // 대조할 입금 분류
const calNorm = (s) => String(s || "").normalize("NFC").replace(/\s+/g, "").replace(/(님|씨)$/, "").trim();
export function calRawName(desc) {
  const s = calNorm(String(desc || "").replace(/^\d{1,2}월/, "").replace(/\(.*$/, ""));
  return /^[가-힣]{2,4}$/.test(s) ? s : null;
}
const calDay = (d) => Math.round(new Date(d + "T00:00:00").getTime() / 86400000);
const NOT_SHOOT_ALIAS = "(촬영 아님)";     // myapp/index.html:2197 — 「촬영비 아님」 버튼이 별칭에 넣는 값

/** 명진앱 별칭(입금자명 → 실제 예약자명). 못 읽으면 빈 별칭으로 대조한다(쓰지 않음). */
export async function calAlias() {
  const a = await mjDoc("alias");
  return (a && typeof a === "object" && !Array.isArray(a)) ? a : {};
}

/**
 * 입금 ↔ 예약 대조. 결과 R = {ok, bad(노쇼·취소 — 예약금은 수입), far(60일 밖), none(짝 없음), skip(이름 아님), notShoot(명진이 촬영비 아님으로 지정)}
 * used = 어떤 입금과든 짝지어진 예약 id
 */
export function matchLedgerCal(ledger, evs, alias) {
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const nameOf = (desc) => { const n = calRawName(desc); if (!n) return null; return (own(alias, n) && alias[n]) || n; };
  const byName = Object.create(null);   // 일정 이름이 내부 단어(constructor 등)여도 안전하게
  evs.forEach((e) => { const n = calNorm(e.client); if (n && e.date) (byName[n] = byName[n] || []).push(e); });
  const ins = ledger.filter((t) => t.type === "in" && CAL_TARGET.test(t.cat || ""));
  const R = { ok: [], bad: [], far: [], none: [], skip: [], notShoot: [] };
  ins.forEach((t) => {
    const n = nameOf(t.desc);
    if (!n) { R.skip.push({ t }); return; }
    // 명진이 명진앱에서 「촬영비 아님」으로 짝지어 둔 입금자 (myapp doCalMatch(-1) → 별칭 값 '(촬영 아님)').
    // 명진앱은 이걸 다시 '이름 없음'에 넣지만, 홈에서 '짝 없는 입금(긴급)'으로 올리면 명진 결정과 어긋나므로 따로 둔다.
    if (n === NOT_SHOOT_ALIAS) { R.notShoot.push({ t, n: calRawName(t.desc) }); return; }
    const L = byName[n];
    if (!L) { R.none.push({ t, n }); return; }
    const d0 = calDay(t.date);
    const near = L.map((e) => ({ e, gap: calDay(e.date) - d0 }))
                  .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
    const inR = near.filter((x) => Math.abs(x.gap) <= CAL_DAYS);
    if (!inR.length) { R.far.push({ t, n, near: near[0] }); return; }
    const good = inR.filter((x) => !/nosh|cancel/.test(x.e.status || ""));
    if (good.length) R.ok.push({ t, n, near: good[0] });
    else R.bad.push({ t, n, near: inR[0] });
  });
  const used = {};
  ["ok", "bad", "far"].forEach((k) => R[k].forEach((x) => { if (x.near && x.near.e) used[x.near.e.id] = 1; }));
  return { R, used };
}

/** 할 일 — 명진앱 '오늘 할 일' 정의(오늘 마감 + 날짜 없는 미완, myapp/index.html:989-991) */
export async function todos() {
  const arr = await mjDoc("todos");
  if (!Array.isArray(arr)) return null;
  const t = todayISO();
  const list = arr.filter(Boolean);
  const dueToday = list.filter((x) => !x.done && x.due === t);
  const noDue = list.filter((x) => !x.done && !x.due);
  const overdue = list.filter((x) => !x.done && x.due && x.due < t);
  // 기한 있는 미완 할 일 전부(기한 순) — 홈 「지금 처리할 것」 알림 단계(stageItems)가 쓴다
  const dated = list.filter((x) => !x.done && /^\d{4}-\d{2}-\d{2}$/.test(String(x.due || ""))).sort((a, b) => String(a.due).localeCompare(String(b.due)));
  return {
    total: list.length,
    open: list.filter((x) => !x.done).length,
    dueToday, noDue, overdue, dated,
    todayLeft: dueToday.length + noDue.length,
    doneToday: list.filter((x) => x.done && x.doneAt === t).length
  };
}

/** 구매계획 — {items:[{name,cat,best,avg,max,memo,rank}], del} · 가격 단위 만원 (myapp/index.html:571,633,1359) */
export async function buys() {
  const raw = await mjDoc("buys");
  if (!raw) return null;
  const arr = Array.isArray(raw) ? raw : (Array.isArray(raw.items) ? raw.items : null);
  if (!arr) return null;
  const list = arr.filter(Boolean).slice().sort((a, b) => (a.rank || 99) - (b.rank || 99));
  let best = 0, avg = 0, max = 0;
  list.forEach((b) => { best += +b.best || 0; avg += +b.avg || 0; max += (+b.max || +b.cap || 0); });
  return { count: list.length, list, sumBest: best, sumAvg: avg, sumMax: max };
}

/** 보유 장비 — 분류별 개수·시세 (myapp/index.html:1409-1415) */
export async function owns() {
  const arr = await mjDoc("owns");
  if (!Array.isArray(arr)) return null;
  const by = Object.create(null);
  let price = 0;
  arr.filter(Boolean).forEach((o) => {
    const c = o.cat || "기타";
    const b = by[c] || (by[c] = { cat: c, n: 0, price: 0 });
    b.n++; b.price += (+o.price || 0); price += (+o.price || 0);
  });
  const cats = Object.keys(by).map((k) => by[k]).sort((a, b) => b.n - a.n);
  return { count: arr.length, cats, price };
}

/** 촬영 기록 — 최근(오늘까지) 4건 · 모델 수 · 기간 (myapp/index.html:2505-2540, cancel 제외) */
export async function shootRecords() {
  const arr = await mjDoc("shoots");
  if (!Array.isArray(arr)) return null;
  const t = todayISO();
  const valid = arr.filter((s) => s && !s.cancel && s.date);
  const key = (s) => (s.date || "") + (s.time || "");
  const recent = valid.filter((s) => s.date <= t).sort((a, b) => key(b).localeCompare(key(a))).slice(0, 4);
  const names = new Set(valid.map((s) => String(s.name || "").trim()).filter(Boolean));
  const years = valid.map((s) => String(s.date).slice(0, 4)).filter((y) => /^\d{4}$/.test(y)).sort();
  return { count: valid.length, models: names.size, fromYear: years[0] || null,
           toYear: years[years.length - 1] || null, recent };
}

/** 사진 색인 — {map:{이름:{rep,all:[]}}, base} (myapp/index.html:2341-2343) · 사진 수만 센다 */
export async function photoIndex() {
  const p = await mjDoc("photos");
  if (!p || typeof p !== "object") return null;
  const map = (p.map && typeof p.map === "object") ? p.map : p;
  let n = 0, people = 0;
  Object.keys(map).forEach((k) => {
    const v = map[k];
    if (v && Array.isArray(v.all)) { n += v.all.length; people++; }
  });
  return { photos: n, people };
}

// ══════════════════════════════════════════════════════════════
// A-3. 시안 문의 · 수빈 루틴 · 독립 준비 문서
// ══════════════════════════════════════════════════════════════

/**
 * 시안 문의 — 서랍 두 개를 합쳐서 본다.
 * (설문데이터 페이지와 같은 기준: maydly_inquiries_test + maydly_inquiries)
 * 문서 필드: name, keep, insta, status(신규/상담중/예약/완료), source, ts
 * 하나라도 못 읽으면 null. 일부만 읽고 숫자를 내면 실제보다 적게 보인다.
 */
export function inquiries() {
  return once("inq", async () => {
    const COLS = ["maydly_inquiries_test", "maydly_inquiries"];
    const CAP = 300;
    const all = [];
    let capped = false;
    for (const c of COLS) {
      try {
        const snap = await getDocs(query(collection(db, c), orderBy("ts", "desc"), limit(CAP)));
        if (snap.size >= CAP) capped = true;
        snap.forEach((d) => {
          const x = d.data() || {};
          let ms = 0;
          try { ms = x.ts && x.ts.toDate ? x.ts.toDate().getTime() : new Date(x.ts).getTime(); } catch (e) {}
          all.push({ id: d.id, col: c, name: x.name || "", keep: x.keep || "",
                     insta: x.insta || "", status: x.status || "신규", ms: ms || 0 });
        });
      } catch (e) { return null; }   // 한 서랍이라도 실패하면 숫자를 내지 않는다
    }
    all.sort((a, b) => b.ms - a.ms);
    const by = (s) => all.filter((x) => x.status === s);
    return { total: all.length, capped, list: all,
             fresh: by("신규"), talking: by("상담중"), booked: by("예약"), done: by("완료") };
  });
}

// 수빈 앱의 주 시작 = 월요일 (subin/index.html:2040 weekStart)
function weekStartMon(d) {
  const dt = new Date(d); dt.setHours(0, 0, 0, 0);
  const day = dt.getDay();
  dt.setDate(dt.getDate() + (day === 0 ? -6 : 1 - day));
  return fd(dt);
}

/**
 * 수빈 루틴 — 이번 주(월~일) daily 목표별 달성.
 * 수빈 uid = users 에서 role=='user' (myapp/index.html:2917 과 같은 방법, 명진 계정으로 읽힘)
 * goals {uid,title,type,targetCount,unit,priority} · logs {goalId,uid,date,count} (subin/index.html:2893-2903)
 * 달성 = count >= targetCount (subin/index.html:2974-2991)
 */
export function subinRoutine() {
  return once("subin", async () => {
    try {
      const us = await getDocs(query(collection(db, "users"), where("role", "==", "user")));
      if (us.empty) return { uid: null };
      const uid = us.docs[0].id;
      const gs = await getDocs(query(collection(db, "goals"), where("uid", "==", uid), orderBy("priority", "asc")));
      const goals = gs.docs.map((d) => Object.assign({ id: d.id }, d.data()));
      const ws = weekStartMon(new Date());
      const ls = await getDocs(query(collection(db, "logs"), where("uid", "==", uid), where("date", ">=", ws)));
      const logs = {};
      ls.forEach((d) => { const v = d.data() || {}; logs[v.goalId + "_" + v.date] = Number(v.count) || 0; });
      const days = [];
      for (let i = 0; i < 7; i++) days.push(addDays(ws, i));
      const today = todayISO();
      const daily = goals.filter((g) => g.type === "daily").map((g) => {
        const target = Number(g.targetCount) || 1;
        return {
          id: g.id, title: g.title || "(제목 없음)", unit: g.unit || "", target,
          cells: days.map((d) => {
            const c = logs[g.id + "_" + d] || 0;
            // 오늘은 아직 안 끝났으므로 목표 미달(0회든 일부든)은 '못 채움'이 아니라 '오늘 아직'
            return { d, count: c, state: d > today ? "future" : c >= target ? "done" : d === today ? "todo" : "miss" };
          })
        };
      });
      const doneToday = daily.filter((g) => (logs[g.id + "_" + today] || 0) >= g.target).length;
      return { uid, days, today, daily, doneToday, dailyTotal: daily.length, otherGoals: goals.length - daily.length };
    } catch (e) { return null; }
  });
}

/**
 * 독립 준비 점검표 — Firestore maydly_docs/prep 의 html 을 파싱(스크립트는 실행하지 않음)하고
 * 이 기기의 체크 상태(localStorage 'maydly_prep_chk')와 맞춘다. (prep/index.html:130-205 와 같은 해시)
 * 체크는 기기마다 다르다.
 */
export function prepProgress() {
  return once("prep", async () => {
    let snap;
    try { snap = await getDoc(doc(db, "maydly_docs", "prep")); }
    catch (e) { return null; }
    if (!snap.exists() || !snap.data().html) return { uploaded: false };
    const d = snap.data();
    try {
      const parsed = new DOMParser().parseFromString(d.html, "text/html");
      parsed.querySelectorAll("script,style,#gate,#bar,.backhub").forEach((n) => n.remove());
      const lis = Array.from(parsed.querySelectorAll("ul.chk > li"));
      const store = lsJSON("maydly_prep_chk") || {};
      const key = (s) => { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; } return (h >>> 0).toString(36); };
      const done = lis.filter((li) => store[key(li.textContent.trim())]).length;
      const at = d.at && d.at.toDate ? fd(d.at.toDate()) : null;
      return { uploaded: true, total: lis.length, done, at };
    } catch (e) { return null; }
  });
}

// ══════════════════════════════════════════════════════════════
// B. localStorage (같은 출처라 로그인 없이 읽힌다) — 이 기기 기준
// ══════════════════════════════════════════════════════════════

// 필름 앱 계산 (film/index.html:481-499 — NOW 는 필름 앱이 쓰는 기준 연도)
const FILM_NOW = 2026;
const FILM_STD = [3200, 1600, 800, 400, 200, 100, 50, 25, 12];
function filmStops(iso, year, store) {
  const y = FILM_NOW - year;
  let s = y <= 2 ? 0 : y <= 10 ? 1 : y <= 20 ? 2 : 3;
  if (store === "cold") s = Math.max(0, s - 1); else if (store === "hot") s = s + 1;
  return { years: y, stops: s };
}
function filmSetIso(boxIso, stops) {
  const t = boxIso / Math.pow(2, stops);
  if (t < 25) return { dial: 25, manual: Math.round(Math.log2(25 / t)) };
  return { dial: FILM_STD.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)), manual: 0 };
}
function filmSunnyShutter(iso) {
  const map = { 12: "1/15", 25: "1/30", 50: "1/60", 100: "1/125", 200: "1/250", 400: "1/500", 800: "1/1000" };
  const b = FILM_STD.reduce((a, c) => (Math.abs(c - iso) < Math.abs(a - iso) ? c : a));
  return map[b] || "1/" + iso;
}
/** 필름 한 롤의 세팅 (필름 앱 settingText 와 같은 결과, 네거티브 기준) */
export function filmSetting(iso, year, store) {
  const c = filmStops(Number(iso) || 0, Number(year) || FILM_NOW, store);
  const si = filmSetIso(Number(iso) || 100, c.stops);
  return { years: c.years, stops: c.stops, dial: si.dial, manual: si.manual,
           label: "ISO " + si.dial + (si.manual > 0 ? " + 수동 " + si.manual + "스톱" : ""),
           shutter: filmSunnyShutter(si.dial) };
}
export const FILM_WEATHER = [["쨍한 맑음", "f/16"], ["살짝 흐림", "f/11"], ["흐림", "f/8"], ["그늘·해질녘", "f/5.6~4"]];
const STORE_KO = { cold: "냉장", room: "상온", hot: "더운곳" };

/** 필름 재고 — maydly-film-v1 {stock:[{id,name,iso,year,qty,store}],deals,plan,seq} */
export function film() {
  const d = lsJSON("maydly-film-v1");
  if (!d || !Array.isArray(d.stock)) return null;   // 키가 없으면 필름 앱은 데모 2종을 보여주지만 홈은 쓰지 않는다
  const stock = d.stock.filter(Boolean).map((s) => Object.assign({}, s, {
    qty: Number(s.qty) || 0, storeKo: STORE_KO[s.store] || s.store || "",
    setting: filmSetting(s.iso, s.year, s.store)
  })).sort((a, b) => b.qty - a.qty);
  const rolls = stock.reduce((a, x) => a + x.qty, 0);
  const oldest = stock.filter((s) => Number(s.year)).sort((a, b) => a.year - b.year)[0] || null;
  return { kinds: stock.length, rolls, stock, oldest, nowYear: FILM_NOW };
}

/**
 * 여행지도 — 내가 저장한 장소 (maydly_travel_places, 순수 배열)
 * 기기에 없으면 여행지도 앱처럼 기본 목록(travel/data/myplaces.js SEED_PLACES)을 쓴다 (travel/index.html:1258-1259)
 */
export function travelPlaces() {
  return once("travel", async () => {
    const arr = lsJSON("maydly_travel_places");
    if (Array.isArray(arr) && arr.length) return { list: arr.filter(Boolean), source: "device" };
    try {
      const r = await fetch("../../travel/data/myplaces.js");
      if (!r.ok) return null;
      const txt = await r.text();
      const i = txt.indexOf("["), j = txt.lastIndexOf("]");
      if (i < 0 || j < i) return null;
      const list = JSON.parse(txt.slice(i, j + 1));
      return Array.isArray(list) ? { list: list.filter(Boolean), source: "seed" } : null;
    } catch (e) { return null; }
  });
}

// 지역 이름 맞추기 — 주소(memo) 첫 낱말. 좌표로 한국/그 밖을 먼저 가른다(대략).
const REGION_NORM = [
  [/^서울/, "서울"], [/^인천/, "인천"], [/^경기/, "경기"], [/^강원/, "강원"], [/^제주/, "제주"],
  [/^부산/, "부산"], [/^대구/, "대구"], [/^대전/, "대전"], [/^광주/, "광주"], [/^울산/, "울산"], [/^세종/, "세종"],
  [/^충청?남|^충남/, "충남"], [/^충청?북|^충북/, "충북"], [/^전라?남|^전남/, "전남"], [/^전라?북|^전북/, "전북"],
  [/^경상?남|^경남/, "경남"], [/^경상?북|^경북/, "경북"]
];
function inKorea(p) {
  const lat = +p.lat, lng = +p.lng;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat >= 33.0 && lat <= 33.7 && lng >= 126.0 && lng <= 127.1) return true;      // 제주
  if (lat >= 37.3 && lat <= 37.7 && lng >= 130.7 && lng <= 131.0) return true;      // 울릉
  if (lat < 34.0 || lat > 38.7 || lng < 124.5 || lng > 129.65) return false;
  if (lat < 34.75 && lng > 129.1) return false;                                   // 쓰시마
  return true;
}
export function placeRegion(p) {
  if (!inKorea(p)) return /^일본|〒/.test(String(p.memo || "")) || (+p.lng > 128 && +p.lat > 24 && +p.lat < 46) ? "일본" : "해외";
  const w = String(p.memo || "").trim().split(/\s+/)[0] || "";
  for (const [re, name] of REGION_NORM) if (re.test(w)) return name;
  return "한국(주소 없음)";
}
/** 장소 통계 — 지역별 개수 · 네이버에서 가져온 비율 · 날짜 있는 최근 장소 */
export function placeStats(list) {
  const region = {};
  list.forEach((p) => { const r = placeRegion(p); region[r] = (region[r] || 0) + 1; });
  const regions = Object.keys(region).map((k) => ({ name: k, n: region[k] })).sort((a, b) => b.n - a.n);
  const naver = list.filter((p) => String(p.source || "").indexOf("naver:") === 0).length;
  const google = list.filter((p) => String(p.source || "").indexOf("google:") === 0).length;
  const withTs = list.filter((p) => Number(p.ts) > 0).sort((a, b) => b.ts - a.ts);
  const monthAgo = Date.now() - 30 * 86400000;
  return { count: list.length, regions, naver, google, withTs, recent30: withTs.filter((p) => p.ts >= monthAgo).length,
           korea: list.filter(inKorea) };
}
export const PLACE_CATS = {   // travel/index.html:1264-1268
  rice: "🍚 밥", cafe: "☕ 카페", drink: "🍷 술", see: "👀 볼것", todo: "🎯 할것",
  shop: "🛍️ 쇼핑", photo: "📸 촬영지", studio: "🎬 촬영장", stay: "🏨 숙소"
};

// 조명 셋업 결정표 (07_장비비교자료/11_조명셋업짜기_latest.html:153 'const DEC=[…]' — JSON 배열)
function extractDEC(html) {
  const i = html.indexOf("const DEC=");
  if (i < 0) return null;
  let k = i + 10, depth = 0, inS = false, q = "";
  const start = k;
  for (; k < html.length; k++) {
    const c = html[k];
    if (inS) { if (c === "\\") { k++; continue; } if (c === q) inS = false; continue; }
    if (c === '"' || c === "'") { inS = true; q = c; continue; }
    if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") { depth--; if (depth === 0) { k++; break; } }
  }
  try { const D = JSON.parse(html.slice(start, k)); return Array.isArray(D) ? D : null; } catch (e) { return null; }
}

/* 명진노트는 로그인해야 열린다(261226 명진) — 글이 잠겨 있어 그냥 읽으면 로그인 화면만 온다.
   이 기기의 maydly 로그인으로 열쇠를 받아 풀어 읽는다(../../lock/core.js). 로그아웃 상태이거나 못 열면 null. */
async function noteText(path) {
  try {
    await ssoReady;
    if (typeof auth.authStateReady === "function") await auth.authStateReady();
    const u = auth.currentUser;
    if (!u) return null;
    await import("../../lock/core.js");
    return await globalThis.MJLOCK.readText(path, { uid: u.uid, token: () => u.getIdToken() });
  } catch (e) { return null; }
}

/**
 * 조명 셋업 — s007setup {결정id:[고른 선택지 uid]} + 결정표 DEC(13개).
 * 결정표를 못 읽으면 고른 결정 수만 센다.
 */
export function lightSetup() {
  return once("light", async () => {
    const raw = lsJSON("s007setup");
    let DEC = null;
    try {
      const t = await noteText("07_장비비교자료/11_조명셋업짜기_latest.html");
      if (t) DEC = extractDEC(t);
    } catch (e) {}
    if (!raw || typeof raw !== "object") return { hasSel: false, decOk: !!DEC, total: DEC ? DEC.length : 13 };
    if (!DEC) {
      const picked = Object.keys(raw).filter((k) => Array.isArray(raw[k]) ? raw[k].length > 0 : !!raw[k]).length;
      return { hasSel: true, decOk: false, picked, total: 13 };
    }
    // 앱과 같게 — 없는 결정·다른 결정의 선택지는 무시 (11_조명셋업짜기_latest.html:157-159)
    const ALL = {};
    DEC.forEach((d) => (d.opts || []).forEach((o) => { ALL[o.uid] = { o, d }; }));
    const sel = {};
    DEC.forEach((d) => { sel[d.id] = (Array.isArray(raw[d.id]) ? raw[d.id] : []).filter((u) => ALL[u] && ALL[u].d.id === d.id); });
    const ordered = DEC.slice().sort((a, b) => (a.num || 0) - (b.num || 0));
    const picked = ordered.filter((d) => sel[d.id].length).length;
    const nextD = ordered.find((d) => !sel[d.id].length) || null;
    const chosen = [];
    let lo = 0, hi = 0, unk = 0;
    ordered.forEach((d) => sel[d.id].forEach((u) => {
      const o = ALL[u].o;
      chosen.push({ dec: d.title, num: d.num, cat: d.cat, name: o.name, lo: o.lo, hi: o.hi, qty: o.qty > 1 ? o.qty : 1, stock: o.stock });
      if (o.lo === 0) return;
      if (o.lo == null) { unk++; return; }
      const q = o.qty > 1 ? o.qty : 1; lo += o.lo * q; hi += (o.hi != null ? o.hi : o.lo) * q;
    }));
    return {
      hasSel: true, decOk: true, total: DEC.length, picked, chosen, lo, hi, unk,
      next: nextD ? { num: nextD.num, title: nextD.title, mode: nextD.mode,
                      opts: (nextD.opts || []).map((o) => ({ name: o.name, sold: o.stock === "soldout" })) } : null
    };
  });
}

// ══════════════════════════════════════════════════════════════
// C. 정적 파일
// ══════════════════════════════════════════════════════════════

/** 거버넌스 감사 로그 (로그인 불필요) — 날짜 최신 순 전체 */
export function governance() {
  return once("gov", async () => {
    try {
      const r = await fetch("../governance/data.json", { cache: "no-store" });
      if (!r.ok) return null;
      const j = await r.json();
      const log = (Array.isArray(j.log) ? j.log : []).slice()
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      const latest = (type) => log.find((x) => x && x.type === type) || null;
      return { updated: j.updated || null, log, weekly: latest("weekly"), biweekly: latest("biweekly"), monthly: latest("monthly") };
    } catch (e) { return null; }
  });
}

/** note 아카이브 — note/index.html 의 article.note(빈 칸 제외) 제목·링크. 로그인했을 때만 */
export function noteArchive() {
  return once("note", async () => {
    try {
      const t = await noteText("index.html");
      if (!t) return null;
      const home = new URL("../../index.html", import.meta.url);
      const p = new DOMParser().parseFromString(t, "text/html");
      const items = Array.from(p.querySelectorAll("article.note:not(.note--empty)")).map((a) => {
        const h = a.querySelector("h3"), tg = a.querySelector(".note__tag"), ln = a.querySelector("a.note__open");
        let href = "";
        try { href = ln ? new URL(ln.getAttribute("href"), home).href : ""; } catch (e) {}
        return { title: h ? h.textContent.trim() : "", tag: tg ? tg.textContent.trim() : "", href };
      }).filter((x) => x.title);
      return { count: items.length, items };
    } catch (e) { return null; }
  });
}

// ── 화면 표시 도우미 ─────────────────────────────────────────
/** 못 읽은 값은 0이 아니라 '—' 로 보여준다. */
export const show = (v, unit = "") =>
  (v === null || v === undefined || Number.isNaN(v)) ? "—" : (v.toLocaleString ? v.toLocaleString() : String(v)) + unit;

export const won = (v) =>
  (v === null || v === undefined || Number.isNaN(v)) ? "—" : Number(v).toLocaleString() + "원";

/** 만원 단위 짧게 (관리자 캘린더 manwon 과 같은 모양) */
export const manwon = (v) =>
  (v === null || v === undefined) ? "—" : (Math.abs(v) >= 10000 ? Math.round(v / 10000).toLocaleString() + "만" : Number(v).toLocaleString());

export { todayISO, monthPrefix, addDays, dDiff, parseDS, fd };
