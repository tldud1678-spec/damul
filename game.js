'use strict';
/* 다물 (가제) — 첫 번째 시험판
   군주 선택 → 졸본 → 1장 첫 전투 → 첫 건물 → 자유 플레이
   저장: 폰(localStorage) 자동 저장 / 소리 없음 */

const $ = s => document.querySelector(s);
const SAVE_KEY = 'damul_save_v1';
const VERSION = '22'; // 배포할 때마다 version.json, index.html의 game.js?v= 와 같이 올림
const OFFLINE_MAX = 8 * 3600;

// 큰 숫자는 한국식 단위로: 1.2만, 14.9억, 3.1조, 2.5경
function fmt(n) {
  if (!isFinite(n)) return '∞';
  n = Math.floor(n);
  const units = [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']];
  for (const [v, u] of units) if (n >= v) { const x = n / v; return (x >= 100 ? Math.floor(x) : x.toFixed(1).replace('.0', '')) + u; }
  return '' + n;
}
function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}

/* ───────── 데이터 ───────── */
const LORDS = {
  jumong: {
    name: '주몽', cls: '궁수', hat: '#2f6fc4', body: '#5aa0f0', weapon: 'bow',
    range: 150, dmg: 14, rate: 0.8,
    skill: { name: '명궁', icon: '🎯', desc: '가장 강한 요괴에게 큰 화살 (×8), 주변 요괴도 폭발 피해 (×4)' },
    ult: { name: '천제의 화살', icon: '☀️', desc: '하늘에서 화살비, 모든 요괴 공격 (×10)' },
    buff: '원거리 공격력 +15%, 건설비 -15%',
    intro: '고구려를 세운 활의 명수'
  },
  gwang: {
    name: '광개토대왕', cls: '기병', hat: '#c98a1c', body: '#f0b850', weapon: 'spear',
    range: 80, dmg: 20, rate: 0.9,
    skill: { name: '기마 돌진', icon: '🐎', desc: '기병이 길을 따라 멀리 달리며 요괴를 치고 밀어냄 (×1.5)' },
    ult: { name: '철기 돌격', icon: '⚡', desc: '기병대가 길 끝까지 달리며 모든 요괴를 치고 밀어냄 (×3)' },
    buff: '군주 공격력 +15%, 전투 보상 +20%',
    intro: '땅을 넓힌 정복 군주'
  },
  yeon: {
    name: '연개소문', cls: '전사', hat: '#a82a24', body: '#e05a4f', weapon: 'sword',
    range: 65, dmg: 24, rate: 0.9,
    skill: { name: '칼바람', icon: '🌀', desc: '군주 주변 요괴를 한꺼번에 벰 (×3.5)' },
    ult: { name: '다섯 자루 칼', icon: '🗡️', desc: '성 가까운 요괴 전부에게 큰 피해 (×8)' },
    buff: '창병 진격 피해 +20%, 스킬 대기시간 -10%',
    intro: '다섯 자루 칼을 찬 대막리지'
  }
};

const BLD_ORDER = ['jangseung', 'field', 'lumber', 'range', 'barracks', 'siege', 'academy'];
const BLD = {
  jangseung: { name: '장승', icon: '🗿', f: 60, w: 60, mult: 1.9 },
  field:     { name: '논밭', icon: '🌾', f: 0,  w: 25, mult: 1.5 },
  lumber:    { name: '벌목장', icon: '🪓', f: 25, w: 0, mult: 1.5 },
  range:     { name: '활터', icon: '🏹', f: 25, w: 20, mult: 1.45 },
  barracks:  { name: '병영', icon: '🔱', f: 30, w: 20, mult: 1.45 },
  siege:     { name: '공성 무기', icon: '🎆', f: 40, w: 40, mult: 1.5 },
  academy:   { name: '태학', icon: '📜', f: 50, w: 50, mult: 1.5 }
};

const STAGES = ['오녀산 기슭', '졸본 들판', '비류수 나루', '도깨비 고개', '안개 숲', '무너진 봉화대', '오녀산성 앞', '비류수 이무기'];

const ETYPE = {
  bul:      { name: '도깨비불', hp: 1,   spd: 52, r: 9,  dmg: 1 },
  dokkaebi: { name: '도깨비',   hp: 2.4, spd: 36, r: 12, dmg: 2 },
  imugi:    { name: '이무기',   hp: 40,  spd: 20, r: 16, dmg: 10 }
};

/* ───────── 저장 ───────── */
function newState() {
  return {
    v: 1, lord: null, tut: 0, food: 60, wood: 60,
    b: { jangseung: 1, field: 0, lumber: 0, range: 1, barracks: 1, siege: 1, academy: 0 },
    res: { atk: 0, hp: 0, spd: 0 }, heroLv: 1, cleared: 0, endlessBest: 0,
    slots: [], auto: true, speed: 1, t: Date.now()
  };
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && s.v === 1) {
      const n = newState();
      return Object.assign(n, s, { b: Object.assign(n.b, s.b), res: Object.assign(n.res, s.res) });
    }
  } catch (e) {}
  return newState();
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
let S = load();

/* ───────── 공식 ───────── */
const atkMul = () => 1 + 0.08 * S.res.atk;
// 전투 시작 궁병 수: 2 + 활터 5레벨마다 1 (최대 6). 전투 중 🏹 버튼으로 최대 12부대까지 추가
const archerCount = (lv = S.b.range) => Math.min(6, 2 + Math.floor((lv - 1) / 5));
const summonCost = n => 15 + 12 * (n - 1); // n = 지금 궁병 수
const archerDmg = () => 5 * Math.pow(1.18, S.b.range - 1) * atkMul() * (S.lord === 'jumong' ? 1.15 : 1);
// 궁병 공격 간격(초): 단계(궁병 1.0 → 노수 0.85 → 총통수 0.7) ÷ 공속 연구(+6%/Lv)
const archerInterval = () => [1, 0.85, 0.7][archerTier()] / (1 + 0.06 * S.res.spd);
const archerTier = (lv = S.b.range) => lv < 10 ? 0 : lv < 20 ? 1 : 2;
const TIER_NAME = ['궁병', '노수', '총통수'];
const TIER_WEAPON = ['bow', 'crossbow', 'gun'];
const chargeDmg = () => 25 * Math.pow(1.2, S.b.barracks - 1) * atkMul() * (S.lord === 'yeon' ? 1.2 : 1);
const heroDmg = (lv = S.heroLv) => LORDS[S.lord].dmg * (1 + 0.12 * (lv - 1)) * atkMul() * (S.lord === 'gwang' ? 1.15 : 1);
// 성 체력(하트): 기본 10, 장승 6레벨마다 +1, 성벽 연구 6레벨마다 +1 → 최대 20
const MAX_HEARTS = 20, HP_RES_MAX = 30;
const livesFor = (jg, rh) => Math.min(MAX_HEARTS, 10 + Math.floor(jg / 6) + Math.floor(Math.min(rh, HP_RES_MAX) / 6));
const maxLives = () => livesFor(S.b.jangseung, S.res.hp);
const resCap = k => k === 'hp' ? Math.min(resMax(), HP_RES_MAX) : resMax();
const cdMul = () => S.lord === 'yeon' ? 0.9 : 1;
const rewMul = () => S.lord === 'gwang' ? 1.2 : 1;
const foodRate = () => 0.3 + S.b.field;
const woodRate = () => 0.3 + S.b.lumber;
const nationStage = () => { const l = S.b.jangseung; return l < 5 ? '고을' : l < 10 ? '성읍' : l < 15 ? '도성' : '나라'; };
const bMax = k => k === 'jangseung' ? 30 : S.b.jangseung * 5;
function bCost(k) {
  const B = BLD[k], m = Math.pow(B.mult, S.b[k]) * (S.lord === 'jumong' ? 0.85 : 1);
  return { f: Math.ceil(B.f * m), w: Math.ceil(B.w * m) };
}
const resMax = () => S.b.academy * 5;
function resCost(k) {
  const m = Math.pow(1.14, S.res[k]);
  if (k === 'spd') return { f: Math.ceil(35 * m), w: Math.ceil(35 * m) };
  return k === 'atk' ? { f: Math.ceil(40 * m), w: Math.ceil(25 * m) } : { f: Math.ceil(25 * m), w: Math.ceil(40 * m) };
}
const heroMax = () => S.b.jangseung * 10;
function heroCost() { const m = Math.pow(1.16, S.heroLv - 1); return { f: Math.ceil(30 * m), w: Math.ceil(15 * m) }; }
const stageReward = s => Math.floor(60 * Math.pow(1.3, s - 1) * rewMul());
const endlessReward = w => Math.floor(8 * Math.pow(1.07, w) * rewMul());
const canPay = c => (S.admin && S.infRes) || (S.food >= c.f && S.wood >= c.w);
function pay(c) { if (!canPay(c)) return false; if (!(S.admin && S.infRes)) { S.food -= c.f; S.wood -= c.w; } return true; }

function bDesc(k, lv) {
  switch (k) {
    case 'jangseung': return `나라 중심. 다른 건물 최대 Lv ${lv * 5}, 성 체력 ❤️${livesFor(lv, S.res.hp)}`;
    case 'field': return `식량 +${lv}/초`;
    case 'lumber': return `자원 +${lv}/초`;
    case 'range': return `${TIER_NAME[archerTier(lv)]}(공속 ${['보통', '빠름', '아주 빠름'][archerTier(lv)]}) 시작 ${archerCount(lv)}부대, 공격력 ${fmt(5 * Math.pow(1.18, lv - 1) * atkMul() * (S.lord === 'jumong' ? 1.15 : 1))}`;
    case 'barracks': return `${SPEAR_NAME[spearTier(lv)]} 찌르기 ${fmt(9 * Math.pow(1.2, lv - 1))} · 기병 돌격 ${fmt(25 * Math.pow(1.2, lv - 1) * 1.6)}`;
    case 'siege': return `${SIEGE_NAME[siegeTier(lv)]}: ${SIEGE_DESC[siegeTier(lv)]}, 피해 ${fmt(siegeDmg(lv))} (10Lv 신기전, 20Lv 대포)`;
    case 'academy': return lv ? `연구 최대 Lv ${lv * 5}` : '지으면 연구가 열려요';
  }
}

/* ───────── 그림 도우미 (그림체 A: 귀엽고 둥글게) ───────── */
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); }
function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}

function drawWeapon(c, w) {
  c.lineCap = 'round';
  if (w === 'bow' || w === 'crossbow') {
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 2.2;
    c.beginPath(); c.arc(7, -1, 10, -Math.PI * 0.42, Math.PI * 0.42); c.stroke();
    c.strokeStyle = '#eee'; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(7 + 10 * Math.cos(-Math.PI * .42), -1 + 10 * Math.sin(-Math.PI * .42)); c.lineTo(7 + 10 * Math.cos(Math.PI * .42), -1 + 10 * Math.sin(Math.PI * .42)); c.stroke();
    if (w === 'crossbow') { c.strokeStyle = '#5b3a1e'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, -1); c.lineTo(19, -1); c.stroke(); }
  } else if (w === 'gun') {
    c.strokeStyle = '#3a3a3a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(4, 2); c.lineTo(20, -8); c.stroke();
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 4; c.beginPath(); c.moveTo(2, 4); c.lineTo(8, 0); c.stroke();
  } else if (w === 'spear') {
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(11, 12); c.lineTo(11, -22); c.stroke();
    c.fillStyle = '#d9dde3'; c.beginPath(); c.moveTo(11, -30); c.lineTo(14, -21); c.lineTo(8, -21); c.closePath(); c.fill();
    c.fillStyle = '#e04a3a'; c.fillRect(9, -21, 4, 2);
  } else if (w === 'sword') {
    c.strokeStyle = '#d9dde3'; c.lineWidth = 3; c.beginPath(); c.moveTo(11, 3); c.lineTo(15, -16); c.stroke();
    c.strokeStyle = '#c98a1c'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(7, 2); c.lineTo(15, 4); c.stroke();
  } else if (w === 'shield') {
    c.fillStyle = '#c98a1c'; circ(c, 9, 3, 6); c.fillStyle = '#e04a3a'; circ(c, 9, 3, 3);
  }
}
function chibi(c, x, y, s, o) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (o.flip) c.scale(-1, 1);
  c.fillStyle = 'rgba(0,0,0,.18)'; ell(c, 0, 12, 9, 3);
  c.fillStyle = o.body; rr(c, -7, -1, 14, 12, 5); c.fill();
  c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-7, 5, 14, 2);
  c.fillStyle = '#ffe2c6'; circ(c, 0, -9, 9);
  c.fillStyle = o.hat; c.beginPath(); c.arc(0, -10, 9.6, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill();
  if (o.crown) {
    c.fillStyle = '#f5c542'; c.beginPath(); c.moveTo(-6, -17); c.lineTo(-5, -24); c.lineTo(-2, -19); c.lineTo(0, -26); c.lineTo(2, -19); c.lineTo(5, -24); c.lineTo(6, -17); c.closePath(); c.fill();
  } else { c.fillStyle = o.hat; circ(c, 0, -19.5, 3.2); }
  c.fillStyle = '#2b2b2b'; circ(c, -3.3, -8, 1.6); circ(c, 3.3, -8, 1.6);
  c.fillStyle = '#fff'; circ(c, -2.8, -8.6, .55); circ(c, 3.8, -8.6, .55);
  c.fillStyle = 'rgba(255,110,110,.45)'; circ(c, -5.6, -4.8, 1.9); circ(c, 5.6, -4.8, 1.9);
  if (o.weapon) drawWeapon(c, o.weapon);
  c.restore();
}
function lordLook(k) { const L = LORDS[k]; return { body: L.body, hat: L.hat, weapon: L.weapon, crown: true }; }
function drawPortrait(cv, k) {
  const d = window.devicePixelRatio || 1, W = 84;
  cv.width = W * d; cv.height = W * d;
  const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
  const g = c.createLinearGradient(0, 0, 0, W); g.addColorStop(0, '#dff1ff'); g.addColorStop(1, '#c4f0b5');
  c.fillStyle = g; c.fillRect(0, 0, W, W);
  if (k === 'gwang') { // 말
    c.fillStyle = '#9b6b43'; ell(c, 40, 64, 22, 10); c.fillRect(22, 66, 5, 12); c.fillRect(52, 66, 5, 12);
    c.beginPath(); c.ellipse(62, 54, 7, 12, 0.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5b3a1e'; ell(c, 64, 46, 4, 6);
    chibi(c, 40, 44, 2.1, lordLook(k));
  } else chibi(c, 42, 52, 2.4, lordLook(k));
}

/* ───────── 전장 ───────── */
const W = 360, H = 560;
const PATH = [[300, -20], [300, 90], [70, 90], [70, 210], [290, 210], [290, 330], [70, 330], [70, 440], [180, 440], [180, 512]];
const SEGS = []; let PLEN = 0;
for (let i = 0; i < PATH.length - 1; i++) {
  const [x1, y1] = PATH[i], [x2, y2] = PATH[i + 1];
  const l = Math.hypot(x2 - x1, y2 - y1);
  SEGS.push({ x1, y1, x2, y2, l, s: PLEN }); PLEN += l;
}
function posAt(d) {
  if (d < 0) d = 0;
  for (const g of SEGS) if (d <= g.s + g.l) { const t = (d - g.s) / g.l; return [g.x1 + (g.x2 - g.x1) * t, g.y1 + (g.y2 - g.y1) * t]; }
  const g = SEGS[SEGS.length - 1]; return [g.x2, g.y2];
}
function distToPath(x, y) {
  let m = 1e9;
  for (const g of SEGS) {
    const dx = g.x2 - g.x1, dy = g.y2 - g.y1;
    const t = Math.max(0, Math.min(1, ((x - g.x1) * dx + (y - g.y1) * dy) / (g.l * g.l)));
    m = Math.min(m, Math.hypot(x - (g.x1 + dx * t), y - (g.y1 + dy * t)));
  }
  return m;
}
// 궁병 자리 12곳 (길 사이 3줄 × 3 + 아래 2 + 산 위 1). 소환 순서대로 정렬
const SLOTS = [[120, 270], [250, 270], [185, 385], [185, 150], [120, 385], [250, 385], [120, 150], [250, 150], [185, 270], [240, 482], [298, 470], [200, 48]];
const HPK = 30, HPG = 1.42; // 스테이지 요괴 체력 기본값·증가율
/* 전방 창병: 성문 앞 길목(마지막 가로길) 옆에 서서, 지나가는 요괴를 계속 찌름(막지는 않음).
   병영 레벨로 창병 → 팽배수 → 장창진. (나중에 궁병·창병 모두 3단계면 소총병으로 합쳐져 전방에서 사격+총검) */
const SPEAR_D = PLEN - 125, SPEAR_MAX = 10;
const SPEAR_NAME = ['창병', '팽배수', '장창진'];
const spearTier = (lv = S.b.barracks) => lv < 10 ? 0 : lv < 20 ? 1 : 2;
const spearDmg = () => 9 * Math.pow(1.2, S.b.barracks - 1) * atkMul() * (S.lord === 'yeon' ? 1.2 : 1);
const spearStart = () => Math.min(SPEAR_MAX, 2 + Math.floor(S.b.barracks / 10));
/* 신기전 (주둔지 공성병기, 자동): 8초마다 요괴가 가장 많이 몰린 곳에 불화살 다발 → 넓은 범위 큰 피해.
   신기전 건물 20레벨부터 대포(천자총통)로 바뀌어 범위가 더 넓어짐 */
const SIEGE_POS = [42, 498];
const SIEGE_NAME = ['망루', '신기전', '대포'], SIEGE_DESC = ['4초마다 화살 6발', '7초마다 불화살 다발, 작은 폭발', '8초마다 포탄, 큰 폭발'];
const siegeTier = (lv = S.b.siege) => lv < 10 ? 0 : lv < 20 ? 1 : 2;
const siegeCD = () => [4, 7, 8][siegeTier()];
const siegeDmg = (lv = S.b.siege) => 30 * Math.pow(1.2, lv - 1) * atkMul() * [1, 1, 1.5][siegeTier(lv)];
const siegeR = () => siegeTier() === 2 ? 80 : 42;
function updateSiege(dt) {
  B.siegeT -= dt;
  for (const sh of B.siegeShots) {
    sh.t -= dt;
    if (sh.t <= 0 && !sh.done) {
      sh.done = true;
      const dmg = siegeDmg();
      for (const e of B.enemies) if (!e.dead && e.d > 0 && Math.hypot(e.x - sh.x, e.y - sh.y) < sh.r) hit(e, dmg, '#ff9e2c', true);
      B.fx.push({ k: 'blast', x: sh.x, y: sh.y, r: sh.r, t: 0, ttl: 0.5 });
      B.shake = Math.max(B.shake, 0.15);
    }
  }
  B.siegeShots = B.siegeShots.filter(sh => !sh.done);
  if (B.siegeT > 0) return;
  const al = B.enemies.filter(e => !e.dead && e.d > 0);
  // 1단계 망루: 성에 가까운 요괴들에게 화살 6발
  if (siegeTier() === 0) {
    if (!al.length) { B.siegeT = 0.5; return; }
    al.sort((a, b) => b.d - a.d);
    const dmg = siegeDmg() * 0.4;
    for (let i = 0; i < 6; i++) { const tg = al[i % Math.min(al.length, 6)]; B.projs.push({ x: SIEGE_POS[0], y: SIEGE_POS[1] - 40, tg, dmg, spd: 480 + i * 30, k: 'arrow', a: -1 }); }
    B.siegeT = siegeCD();
    return;
  }
  // 2·3단계: 가장 많이 몰린 곳 찾기
  if (al.length < 3) { B.siegeT = 0.5; return; }
  const r = siegeR(); let best = null, bestN = 0;
  for (const e of al) { let n = 0; for (const o of al) if (Math.abs(o.x - e.x) < r && Math.abs(o.y - e.y) < r && Math.hypot(o.x - e.x, o.y - e.y) < r) n++; if (n > bestN) { bestN = n; best = e; } }
  // 0.9초 뒤 도착하므로 조금 앞을 노림
  const p = posAt(best.d + best.spd * 0.9);
  B.siegeShots.push({ x: p[0], y: p[1], r, t: 0.9 });
  B.fx.push({ k: 'rockets', x: p[0], y: p[1], t: 0, ttl: 0.9, cannon: siegeTier() === 2 });
  B.siegeT = siegeCD();
}
const CH_MAX_ARCHERS = 12; // 1장 최대 궁병 부대 (장마다 늘릴 예정)
const HERO_HOME = [118, 494];
const HERO = [118, 494]; // 군주 현재 위치 (전투 중 자유 이동)
const BASE = [180, 530];
const ARCH_RANGE = 118;

// 장식 (나무, 풀, 꽃) — 고정 시드
const DECOR = (() => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (let i = 0; i < 260 && out.length < 46; i++) {
    const x = rnd() * W, y = 70 + rnd() * 420;
    if (distToPath(x, y) < 30) continue;
    if (SLOTS.some(s => Math.hypot(s[0] - x, s[1] - y) < 26)) continue;
    if (Math.hypot(HERO[0] - x, HERO[1] - y) < 30) continue;
    if (x > 322) continue;
    out.push({ x, y, k: rnd() < 0.28 ? 'tree' : rnd() < 0.5 ? 'flower' : 'tuft', c: ['#ff8fb1', '#fff27a', '#ffffff', '#b9a4ff'][Math.floor(rnd() * 4)] });
  }
  return out.sort((a, b) => a.y - b.y);
})();

let B = null;            // 전투 상태
let cv, ctx, scale = 1;  // 캔버스

function resizeCanvas() {
  if (!cv) return;
  const wrap = $('#bwrap'), r = wrap.getBoundingClientRect();
  if (!r.width || !r.height) return;
  scale = Math.min(r.width / W, r.height / H);
  const d = window.devicePixelRatio || 1;
  cv.style.width = W * scale + 'px'; cv.style.height = H * scale + 'px';
  cv.width = Math.round(W * scale * d); cv.height = Math.round(H * scale * d);
  ctx.setTransform(scale * d, 0, 0, scale * d, 0, 0);
}

function mkEnemy(type, base) {
  const T = ETYPE[type];
  return { type, hp: base * T.hp, max: base * T.hp, spd: T.spd * (0.92 + Math.random() * 0.16), r: T.r, dmg: T.dmg, d: 0, x: 0, y: -30, dead: false, wob: Math.random() * 6, flash: 0 };
}
function waveList() {
  const list = [];
  if (B.mode === 'stage') {
    const s = B.stage, w = B.wave;
    // 요즘 모바일 디펜스처럼 우르르: 수는 많이, 한 마리 체력은 낮게
    const base = HPK * Math.pow(HPG, s - 1) * (1 + 0.12 * w);
    // 3번째 웨이브와 마지막 웨이브는 대규모 러시 (수 ×1.8)
    B.rush = w === 2 || w === B.waves - 1;
    const n = Math.round((15 + 3 * s + 5 * w) * (B.rush ? 1.8 : 1));
    for (let i = 0; i < n; i++) {
      const big = (s >= 2 && w >= 1 && i % 4 === 3) || (s >= 4 && i % 3 === 2);
      list.push(mkEnemy(big ? 'dokkaebi' : 'bul', base));
    }
    if (s === 8 && w === B.waves - 1) list.splice(Math.floor(n / 2), 0, mkEnemy('imugi', base));
  } else {
    const w = B.wave + 1;
    const base = 20 * Math.pow(1.08, w - 1);
    B.rush = w % 5 === 0;
    const n = Math.round(Math.min(90, Math.floor(15 + 2.5 * w)) * (B.rush ? 1.6 : 1));
    for (let i = 0; i < n; i++) list.push(mkEnemy(w >= 5 && i % 3 === 2 ? 'dokkaebi' : 'bul', base));
    if (w % 10 === 0) { const b = mkEnemy('imugi', base); b.hp = b.max = base * 30; list.splice(Math.floor(n / 2), 0, b); }
    // 웨이브마다 남은 요괴 수를 세서, 다 처리해야 그 웨이브 보상
    for (const e of list) e.w = w;
    B.waveLeft[w] = list.length;
  }
  return list;
}

function startBattle(mode, stage) {
  showScreen('battle');
  const ml = maxLives();
  B = {
    mode, stage, wave: 0, waves: mode === 'stage' ? (stage === 8 ? 7 : 5) : Infinity,
    list: [], spawnT: 0, enemies: [], projs: [], fx: [], texts: [],
    lives: ml, maxLives: ml, kills: 0, gauge: 0, gMax: 40, cdC: 0, cdS: 0, cdV: 0, siegeT: 3, siegeShots: [], zones: [], uSpear: 0, uCav: 0, upAtk: 0, upSpd: 0, upMulti: 0, upPierce: 0, upSplash: 0, heroT: 0,
    phase: 'place', archers: [], place: [], waitT: 0, loot: { f: 0, w: 0 }, time: 0, shake: 0,
    tutorial: S.tut === 2, heroAng: 0, sweeps: []
  };
  if (mode === 'endless') { B.wave = Math.floor(S.endlessBest / 10) * 10; B.startWave = B.wave; B.clearedW = B.wave; B.prevBest = S.endlessBest; B.waveLeft = {}; }
  B.place = SLOTS.map((_, i) => i).slice(0, archerCount());
  B.gr = 20; // 전투용 군량
  if (B.tutorial) S.auto = false;
  $('#bname').textContent = mode === 'stage' ? `1-${stage} ${STAGES[stage - 1]}` : '무한 웨이브';
  const L = LORDS[S.lord];
  $('#sk2i').textContent = L.skill.icon; $('#sk2l').textContent = L.skill.name;
  $('#sk3i').textContent = L.ult.icon; $('#sk3l').textContent = L.ult.name;
  requestAnimationFrame(resizeCanvas);
  startFight();
}
// 자동 전투의 군량 쓰기: 궁병 채우기 → 성 가까우면 돌격 → 남으면 강화
function autoShop(al) {
  if (B.spears.length < 2 && canShop('spear')) return useCharge();
  const n = B.archers.length;
  if (n < CH_MAX_ARCHERS) { if (n < 6 || B.gr >= summonCost(n)) { summon(); if (n < 6) return; } }
  const near = al.filter(e => e.d > PLEN * 0.55).length;
  if (near >= 8 && B.cdV <= 0 && canShop('cav')) return useCav();
  if (B.spears.length < SPEAR_MAX && B.spears.length < 2 + Math.floor(n / 3) && canShop('spear')) return useCharge();
  if (n >= CH_MAX_ARCHERS || B.gr > summonCost(n) * 1.5) {
    // 가장 싼 강화부터 (멀티샷·관통·폭발·공격·공속 중 최대가 아닌 것)
    const ks = ['multi', 'splash', 'pierce', 'atk', 'spd'].filter(k => !(UP_MAX[k] && upLv(k) >= UP_MAX[k]));
    const k = ks.reduce((a, b) => shopCost[b]() < shopCost[a]() ? b : a);
    if (B.gr >= shopCost[k]() + 30) buyUp(k);
  }
}
function summon() {
  if (!B || B.phase !== 'fight') return;
  const n = B.archers.length, c = summonCost(n);
  if (n >= CH_MAX_ARCHERS || B.gr < c) return;
  B.gr -= c;
  const used = new Set(B.archers.map(a => a.i));
  const i = SLOTS.findIndex((_, j) => !used.has(j));
  B.archers.push({ i, x: SLOTS[i][0], y: SLOTS[i][1], t: 0.3, ang: -Math.PI / 2 });
  B.fx.push({ k: 'pop', x: SLOTS[i][0], y: SLOTS[i][1], t: 0, ttl: 0.4, c: '#ffe066' });
  addText(SLOTS[i][0], SLOTS[i][1] - 22, '궁병 합류!', '#ffe066');
}
function autoFill() {
  const n = archerCount();
  const order = [0, 1, 2, 3, 4, 5];
  for (const i of order) { if (B.place.length >= n) break; if (!B.place.includes(i)) B.place.push(i); }
}
function updatePlaceUI() {
  const n = archerCount();
  $('#placeinfo').textContent = `${TIER_NAME[archerTier()]} ${B.place.length}/${n} 부대 배치`;
  $('#gobtn').disabled = B.place.length === 0;
  if (B.tutorial) {
    setHint(B.place.length < n ? `빛나는 자리를 눌러 궁병 ${n}부대를 배치하세요!` : '좋아요! 아래 「전투 시작!」을 누르세요');
  } else setHint('자리를 눌러 궁병 위치를 바꿀 수 있어요');
}
function setHint(t) { const h = $('#hint'); if (!t) h.classList.add('hide'); else { h.textContent = t; h.classList.remove('hide'); } }

function startFight() {
  if (!B || B.phase !== 'place' || !B.place.length) return;
  B.phase = 'fight';
  S.slots = B.place.slice();
  B.spears = []; for (let i = 0; i < spearStart(); i++) addSpearUnit();
  HERO[0] = HERO_HOME[0]; HERO[1] = HERO_HOME[1]; B.moveTo = null; B.manualT = 0;
  B.archers = B.place.map(i => ({ i, x: SLOTS[i][0], y: SLOTS[i][1], t: Math.random() * 0.4, ang: -Math.PI / 2 }));
  $('#placebar').classList.add('hide'); $('#fightbar').classList.remove('hide');
  setHint(null);
  B.list = waveList(); B.spawnT = 0.6;
  updateSubbar();
  if (B.tutorial) {
    const L = LORDS[S.lord];
    showModal(`<h2>전투 버튼</h2>
      <div class="row"><span class="k">🏹</span><span><b>궁병 추가</b><br>요괴를 잡으면 군량🍙이 쌓여요. 눌러서 궁병을 한 부대씩 늘리세요! (최대 ${CH_MAX_ARCHERS}부대)</span></div>
      <div class="row"><span class="k">🛒</span><span><b>군량 상점</b> (아랫줄)<br>🔱 창병은 성문 앞 길목에 서서 지나가는 요괴를 계속 찔러요(최대 10명). 🐎 기병은 길을 따라 돌격해요. 궁병은 처음엔 한 발씩 쏘지만, 🏹🎯💥 멀티샷·관통·폭발 화살과 ⚔️💨 공격력·공속을 이번 판 동안 올릴 수 있어요. 살수록 비싸져요.</span></div>
      <div class="row"><span class="k">🎆</span><span><b>공성 무기</b> (왼쪽 아래)<br>망루 → 신기전(10Lv, 작은 폭발) → 대포(20Lv, 큰 폭발)로 바뀌며 자동으로 쏴요.</span></div>
      <div class="row"><span class="k">${L.skill.icon}</span><span><b>② ${L.skill.name}</b><br>${L.skill.desc}. (12초마다)</span></div>
      <div class="row"><span class="k">${L.ult.icon}</span><span><b>③ ${L.ult.name}</b><br>요괴 40마리를 잡으면 차오르는 궁극기!</span></div>
      <p>👑 <b>군주는 화면을 탭한 곳으로 움직여요.</b> 요괴가 몰린 곳으로 보내 싸우게 하세요. 궁병과 군주는 알아서 공격해요. 이번 첫 전투는 직접 눌러 보세요. 다음부터는 <b>자동 전투</b>가 켜져 있어요.</p>`,
      [{ t: '튜토리얼 건너뛰기', f: () => { B.tutorial = false; S.tut = 4; S.auto = true; save(); setHint(null); updateSubbar(); } }, { t: '알겠어요!', main: true }]);
  }
}

function aliveEnemies() { return B.enemies.filter(e => !e.dead); }
function targetIn(x, y, r) {
  let best = null;
  for (const e of B.enemies) if (!e.dead && e.d > 0 && Math.hypot(e.x - x, e.y - y) <= r && (!best || e.d > best.d)) best = e;
  return best;
}
function addText(x, y, txt, col) {
  if (B.texts.length > 30) B.texts.shift();
  B.texts.push({ x: x + (Math.random() * 10 - 5), y, txt, col: col || '#fff', t: 0 });
}
function hit(e, dmg, col, quiet) {
  if (e.dead) return;
  e.hp -= dmg; e.flash = 0.12;
  if (!quiet) addText(e.x, e.y - e.r - 4, fmt(Math.max(1, dmg)), col);
  if (e.hp <= 0) {
    e.dead = true; B.kills++; enemyGone(e);
    if (e.type === 'imugi' && B.mode === 'endless') unlockZone();
    B.gauge = Math.min(B.gMax, B.gauge + (e.type === 'imugi' ? 6 : 1));
    // 처치 전리품은 소량 (적이 많아졌으므로). 큰 보상은 스테이지 클리어/웨이브 돌파 보상
    B.loot.f += B.mode === 'stage' ? 0.2 + B.stage * 0.05 : 0.2 + B.wave * 0.02;
    // 판 안 군량: 웨이브가 오를수록 처치당 군량도 늘어남 (판 밖 자원과는 무관)
    B.gr += (e.type === 'imugi' ? 40 : e.type === 'dokkaebi' ? 5 : 3) * grMul();
    B.fx.push({ k: 'pop', x: e.x, y: e.y, t: 0, ttl: 0.35, c: e.type === 'bul' ? '#7fd3ff' : e.type === 'imugi' ? '#7be07b' : '#ff8a7a' });
  }
}
function push(e, amt) { e.d = Math.max(0, e.d - amt); }

/* ── 전투 중 군량🍙 상점: 쓸수록 비싸짐 (그 판에서만) ── */
const shopCost = {
  spear: () => Math.round((20 + 12 * B.uSpear) * (S.lord === 'yeon' ? 0.9 : 1)),
  cav:   () => Math.round(45 + 15 * B.uCav),
  atk:   () => Math.round(40 * Math.pow(1.5, B.upAtk)),
  spd:   () => Math.round(40 * Math.pow(1.5, B.upSpd)),
  multi: () => Math.round(60 * Math.pow(2, B.upMulti)),
  pierce:() => Math.round(50 * Math.pow(1.8, B.upPierce)),
  splash:() => Math.round(50 * Math.pow(1.8, B.upSplash))
};
// 궁병 특수 강화 (그 판에서만): 멀티샷 1→4발, 관통 +1~3마리, 폭발 범위
const UP_MAX = { multi: 3, pierce: 3, splash: 3 };
const upLv = k => ({ atk: B.upAtk, spd: B.upSpd, multi: B.upMulti, pierce: B.upPierce, splash: B.upSplash })[k];
const splashR = () => B.upSplash ? 18 + 6 * B.upSplash + 4 * archerTier() : 0;
function canShop(k) { return B && B.phase === 'fight' && !(UP_MAX[k] && upLv(k) >= UP_MAX[k]) && B.gr >= shopCost[k](); }
function addSpearUnit() { B.spears.push({ t: Math.random() * 0.5, poke: 0 }); }
// 🔱 창병 배치: 군량으로 전방 창병 1명 추가 (최대 10)
function useCharge() {
  if (!canShop('spear') || B.spears.length >= SPEAR_MAX) return;
  B.gr -= shopCost.spear(); B.uSpear++;
  addSpearUnit();
  const p = posAt(SPEAR_D); addText(p[0], p[1] - 26, `${SPEAR_NAME[spearTier()]} 배치!`, '#ffe066');
}
// 창병 전투: 길목 구간을 지나가는 요괴를 0.5초마다 찌름 (창병 1명당 앞쪽 3마리)
function updateSpears(dt) {
  if (!B.spears.length) return;
  const zone = B.enemies.filter(e => !e.dead && e.d >= SPEAR_D - 70 && e.d <= SPEAR_D + 50).sort((a, b) => b.d - a.d);
  const dmg = spearDmg();
  B.spears.forEach((sp, i) => {
    sp.t -= dt; sp.poke = Math.max(0, sp.poke - dt);
    if (sp.t <= 0 && zone.length) {
      // 창병마다 조금씩 다른 요괴를 노리도록 시작 위치를 엇갈림
      for (let j = 0; j < 3; j++) { const e = zone[(i + j) % zone.length]; if (e && !e.dead) hit(e, dmg, '#ffe066', true); }
      sp.t = 0.5; sp.poke = 0.15;
    }
  });
}
function useCav() {
  if (!canShop('cav') || B.cdV > 0) return;
  B.gr -= shopCost.cav(); B.uCav++; B.cdV = 5;
  // 기병: 더 빠르고 더 멀리(길의 90%), 피해 1.6배
  addSweep('horse', PLEN * 0.1, 440, chargeDmg() * 1.6, 60, '#ffb300', 4);
}
function buyUp(k) {
  if (!canShop(k)) return;
  B.gr -= shopCost[k]();
  const msg = {
    atk: () => `궁병 공격력 +20%! (${++B.upAtk}단계)`,
    spd: () => `궁병 공속 +12%! (${++B.upSpd}단계)`,
    multi: () => `멀티샷! 한 번에 ${1 + ++B.upMulti}발`,
    pierce: () => `관통! 뒤의 요괴 ${++B.upPierce}마리까지`,
    splash: () => `폭발 화살! (${++B.upSplash}단계)`
  }[k]();
  addText(180, 300, msg, '#ffe066');
}
// 돌격대: 길을 따라 성문 → 요괴 소굴 쪽으로 달리며, 지나가는 요괴를 한 번씩 공격
function addSweep(kind, to, spd, dmg, pushAmt, col, n) {
  B.sweeps.push({ kind, d: PLEN + 10, to, spd, dmg, push: pushAmt, col, n, hitSet: new Set(), fade: 0 });
}
function updateSweeps(dt) {
  for (const w of B.sweeps) {
    if (w.d > w.to) {
      w.d = Math.max(w.to, w.d - w.spd * dt);
      for (const e of B.enemies) {
        if (e.dead || e.d <= 0 || w.hitSet.has(e)) continue;
        if (Math.abs(e.d - w.d) < 26) { w.hitSet.add(e); hit(e, w.dmg, w.col); push(e, w.push); }
      }
    } else w.fade += dt;
  }
  B.sweeps = B.sweeps.filter(w => w.fade < 0.4);
}
function useSkill() {
  if (!B || B.phase !== 'fight' || B.cdS > 0) return;
  B.cdS = 12 * cdMul();
  const d = heroDmg();
  if (S.lord === 'jumong') {
    let tg = null; for (const e of B.enemies) if (!e.dead && e.d > 0 && (!tg || e.hp > tg.hp)) tg = e;
    if (tg) { B.fx.push({ k: 'snipe', x: tg.x, y: tg.y, t: 0, ttl: 0.35 }); hit(tg, d * 8, '#ffd54a'); for (const e of B.enemies) if (e !== tg && !e.dead && e.d > 0 && Math.hypot(e.x - tg.x, e.y - tg.y) < 70) hit(e, d * 4, '#ffd54a', true); B.fx.push({ k: 'blast', x: tg.x, y: tg.y, r: 70, t: 0, ttl: 0.4 }); }
  } else if (S.lord === 'gwang') {
    addSweep('horse', PLEN * 0.55, 380, d * 1.5, 25, '#ffd54a', 3);
  } else {
    for (const e of B.enemies) if (!e.dead && Math.hypot(e.x - HERO[0], e.y - HERO[1]) < 110) hit(e, d * 3.5, '#ffd54a');
    B.fx.push({ k: 'slash', t: 0, ttl: 0.45 });
  }
}
function useUlt() {
  if (!B || B.phase !== 'fight' || B.gauge < B.gMax) return;
  B.gauge = 0;
  const d = heroDmg();
  B.fx.push({ k: 'flash', t: 0, ttl: 0.4 });
  if (S.lord === 'jumong') {
    const pts = [];
    for (const e of B.enemies) if (!e.dead && e.d > 0) { pts.push([e.x, e.y]); hit(e, d * 10, '#ffb300'); }
    B.fx.push({ k: 'rain', t: 0, ttl: 0.7, pts });
  } else if (S.lord === 'gwang') {
    addSweep('horse', 0, 460, d * 3, 45, '#ffb300', 7);
  } else {
    const pts = [];
    for (const e of B.enemies) if (!e.dead && e.d > PLEN * 0.4) { pts.push([e.x, e.y]); hit(e, d * 8, '#ffb300'); }
    B.fx.push({ k: 'swords', t: 0, ttl: 0.7, pts });
  }
}

function update(dt) {
  B.time += dt;
  B.gr += 1.5 * dt * grMul();
  if (S.admin && S.infGr) B.gr = 1e9; // 관리자 군량 무한
  // 등장
  if (B.list.length) {
    B.spawnT -= dt;
    if (B.spawnT <= 0) {
      // 2~4마리씩 뭉쳐서 우르르
      const pack = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < pack && B.list.length; i++) { const e = B.list.shift(); e.d = -i * 11; B.enemies.push(e); }
      B.spawnT = B.rush ? 0.4 : B.mode === 'endless' ? 0.6 : 0.75;
    }
  }
  // 이동
  for (const e of B.enemies) {
    if (e.dead) continue;
    e.d += e.spd * dt * zoneSlow(e); e.wob += dt * 6; e.flash = Math.max(0, e.flash - dt);
    const p = posAt(e.d); e.x = p[0]; e.y = p[1] + Math.sin(e.wob) * 1.5;
    if (e.d >= PLEN) { e.dead = true; enemyGone(e); B.lives -= e.dmg; B.shake = 0.3; addText(BASE[0], BASE[1] - 30, '-' + e.dmg + '❤', '#ff6b6b'); }
  }
  // 궁병
  const ad = archerDmg() * (1 + 0.2 * B.upAtk), tier = archerTier();
  for (const a of B.archers) {
    a.t -= dt;
    if (a.t <= 0) {
      const tg = targetIn(a.x, a.y, ARCH_RANGE);
      if (tg) {
        a.ang = Math.atan2(tg.y - a.y, tg.x - a.x);
        // 멀티샷: 사거리 안의 서로 다른 요괴에게 여러 발
        const tgs = [tg];
        if (B.upMulti) for (const e of B.enemies) { if (tgs.length > B.upMulti) break; if (e !== tg && !e.dead && e.d > 0 && Math.hypot(e.x - a.x, e.y - a.y) <= ARCH_RANGE) tgs.push(e); }
        for (const t2 of tgs) B.projs.push({ x: a.x, y: a.y - 6, tg: t2, dmg: ad, spd: tier === 2 ? 700 : 430, k: tier === 2 ? 'ball' : 'arrow', a: a.ang, splash: splashR(), pierce: B.upPierce });
        a.t = archerInterval() / (1 + 0.12 * B.upSpd);
      } else a.t = 0.1;
    }
  }
  // 군주 이동: 탭한 곳으로 이동. 자동 전투면 (최근 6초 동안 직접 움직이지 않았을 때) 요괴가 몰린 곳으로
  const L = LORDS[S.lord];
  B.manualT = Math.max(0, (B.manualT || 0) - dt);
  if (S.auto && B.manualT <= 0) {
    B.autoMoveT = (B.autoMoveT || 0) - dt;
    if (B.autoMoveT <= 0) {
      B.autoMoveT = 0.8;
      const al = B.enemies.filter(e => !e.dead && e.d > PLEN * 0.3);
      if (al.length) {
        // 성에 가장 가까운 무리 쪽으로, 사거리 70% 거리에 섬
        // 보스가 있으면 보스 쪽으로, 없으면 성에 가장 가까운 요괴 쪽으로
        const boss = al.find(e => e.type === 'imugi');
        const tg = boss || al.reduce((a, b) => b.d > a.d ? b : a);
        const dx = HERO[0] - tg.x, dy = HERO[1] - tg.y, dd = Math.hypot(dx, dy) || 1, want = L.range * 0.7;
        if (dd > L.range * 0.9) B.moveTo = [tg.x + dx / dd * want, tg.y + dy / dd * want];
      }
    }
  }
  if (B.moveTo) {
    const dx = B.moveTo[0] - HERO[0], dy = B.moveTo[1] - HERO[1], dd = Math.hypot(dx, dy), st = 130 * dt;
    if (dd <= st) { HERO[0] = B.moveTo[0]; HERO[1] = B.moveTo[1]; B.moveTo = null; }
    else { HERO[0] += dx / dd * st; HERO[1] += dy / dd * st; B.heroAng = Math.atan2(dy, dx); B.walk = (B.walk || 0) + dt; }
  }
  B.heroT -= dt;
  if (B.heroT <= 0) {
    // 사거리 안에 보스가 있으면 보스부터
    const bossIn = B.enemies.find(e => !e.dead && e.d > 0 && e.type === 'imugi' && Math.hypot(e.x - HERO[0], e.y - HERO[1]) <= L.range);
    const tg = bossIn || targetIn(HERO[0], HERO[1], L.range);
    if (tg) {
      B.heroAng = Math.atan2(tg.y - HERO[1], tg.x - HERO[0]);
      if (S.lord === 'jumong') B.projs.push({ x: HERO[0], y: HERO[1] - 8, tg, dmg: heroDmg(), spd: 520, k: 'arrow', gold: true, a: B.heroAng, splash: 34 });
      else { hit(tg, heroDmg(), '#ffe9a8'); B.fx.push({ k: 'swipe', x: tg.x, y: tg.y, t: 0, ttl: 0.2 }); }
      B.heroT = L.rate / (1 + 0.06 * S.res.spd);
    } else B.heroT = 0.1;
  }
  // 투사체
  for (const p of B.projs) {
    const tg = p.tg;
    if (!tg.dead) { p.tx = tg.x; p.ty = tg.y; }
    const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy), st = p.spd * dt;
    if (dd <= st + 2) {
      if (!tg.dead) hit(tg, p.dmg, p.gold ? '#ffe9a8' : '#fff');
      // 광역: 떨어진 자리 주변 요괴에게 60% 피해
      // 관통: 맞은 요괴 바로 뒤(가까운 요괴) 몇 마리도 70% 피해
      if (p.pierce) {
        const near = B.enemies.filter(e => e !== tg && !e.dead && e.d > 0 && Math.hypot(e.x - p.tx, e.y - p.ty) < 45).sort((a, b) => Math.hypot(a.x - p.tx, a.y - p.ty) - Math.hypot(b.x - p.tx, b.y - p.ty)).slice(0, p.pierce);
        for (const e of near) { hit(e, p.dmg * 0.7, '#cde8ff', true); if (B.fx.length < 120) B.fx.push({ k: 'pline', x: p.tx, y: p.ty, x2: e.x, y2: e.y, t: 0, ttl: 0.15 }); }
      }
      if (p.splash) {
        for (const e of B.enemies) if (e !== tg && !e.dead && e.d > 0 && Math.hypot(e.x - p.tx, e.y - p.ty) < p.splash) hit(e, p.dmg * 0.5, '#ffd9a8', true);
        if (B.fx.length < 120) B.fx.push({ k: 'boom', x: p.tx, y: p.ty, r: p.splash, t: 0, ttl: 0.25 });
      }
      p.done = true;
    }
    else { p.x += dx / dd * st; p.y += dy / dd * st; p.a = Math.atan2(dy, dx); }
  }
  B.projs = B.projs.filter(p => !p.done);
  updateSweeps(dt);
  updateSpears(dt);
  updateSiege(dt);
  updateZones(dt);
  // 효과
  for (const f of B.fx) f.t += dt;
  B.fx = B.fx.filter(f => f.t < f.ttl);
  for (const t of B.texts) { t.t += dt; t.y -= 26 * dt; }
  B.texts = B.texts.filter(t => t.t < 0.7);
  B.shake = Math.max(0, B.shake - dt);
  B.cdC = Math.max(0, B.cdC - dt); B.cdS = Math.max(0, B.cdS - dt); B.cdV = Math.max(0, B.cdV - dt);
  // 자동 전투
  if (S.auto) {
    const al = aliveEnemies().filter(e => e.d > 0);
    const boss = al.some(e => e.type === 'imugi');
    if (B.cdS <= 0 && (al.length >= 3 || boss)) useSkill();
    autoShop(al);
    if (B.gauge >= B.gMax && (al.length >= 6 || boss || al.some(e => e.d > PLEN * 0.8))) useUlt();
  }
  B.enemies = B.enemies.filter(e => !e.dead);
  if (B.lives <= 0) { B.lives = 0; endBattle(false); return; }
  // 웨이브 사이 쉬는 시간 없이 계속 몰려옴. 마지막 웨이브만 다 잡아야 승리
  const lastWave = B.mode === 'stage' && B.wave >= B.waves - 1;
  if (!B.list.length && (!lastWave || !B.enemies.length)) {
    B.waitT += dt;
    if (B.waitT > (lastWave ? 1.0 : 1.2)) { B.waitT = 0; waveCleared(); }
  }
}
// 무한 웨이브: 한 웨이브의 요괴가 전부 처리되면(잡거나 통과) 그때 보상. 이미 깬 기록 이하 웨이브는 40%
function enemyGone(e) {
  if (B.mode !== 'endless' || !e.w || B.lives <= 0) return;
  B.waveLeft[e.w]--;
  // 앞 웨이브부터 순서대로 확인
  while (B.waveLeft[B.clearedW + 1] === 0) { delete B.waveLeft[B.clearedW + 1]; awardWave(B.clearedW + 1); }
}
function awardWave(w) {
  B.clearedW = w;
  const r = Math.floor(endlessReward(w) * (w <= B.prevBest ? 0.4 : 1));
  B.loot.f += r; B.loot.w += r;
  if (w > S.endlessBest) S.endlessBest = w;
  addText(180, 70, `${w}웨이브 돌파! +${fmt(r)}`, '#ffe066');
}
function waveCleared() {
  if (B.mode === 'stage') {
    B.wave++;
    if (B.wave >= B.waves) { endBattle(true); return; }
    B.list = waveList(); B.spawnT = 0.8;
    B.fx.push({ k: 'banner', t: 0, ttl: 1.6, txt: B.wave === B.waves - 1 && B.stage === 8 ? '⚠ 이무기 출현!' : B.rush ? '⚠ 대규모 러시!' : `웨이브 ${B.wave + 1}` });
  } else {
    B.wave++;
    B.list = waveList(); B.spawnT = 0.8;
    const w = B.wave + 1;
    B.fx.push({ k: 'banner', t: 0, ttl: 1.4, txt: w % 10 === 0 ? `⚠ ${w}웨이브 · 보스!` : B.rush ? '⚠ 대규모 러시!' : `${w}웨이브` });
  }
}

function endBattle(win) {
  if (!B || B.phase === 'end') return;
  B.phase = 'end';
  const lf = Math.floor(B.loot.f), lw = Math.floor(B.loot.w);
  S.food += lf; S.wood += lw;
  if (B.mode === 'endless') {
    save();
    showModal(`<h2>무한 웨이브 종료</h2><p style="text-align:center">이번에 <b>${B.clearedW - B.startWave}웨이브</b> 돌파 · 최고 기록 <b>${S.endlessBest}</b></p>
      <div class="rw">🍚 +${fmt(lf)} &nbsp; 🪵 +${fmt(lw)}</div><p style="font-size:13px;color:#8a6f55">끝까지 막아낸 웨이브만 보상을 받아요. 최고 기록 이하 웨이브는 40%예요. 10웨이브마다 체크포인트! 다음엔 ${Math.floor(S.endlessBest / 10) * 10 + 1}웨이브부터 시작해요.</p>`,
      [{ t: '다시 도전', f: () => startBattle('endless') }, { t: '나라로', main: true, f: goHome }]);
    return;
  }
  if (win) {
    const first = B.stage > S.cleared;
    const r = Math.floor(stageReward(B.stage) * (first ? 1 : 0.4));
    S.food += r; S.wood += r;
    if (first) S.cleared = B.stage;
    save();
    const tot = `🍚 +${fmt(r + lf)} &nbsp; 🪵 +${fmt(r + lw)}`;
    if (B.tutorial) {
      S.tut = 3; save();
      showModal(`<h2>🎉 첫 승리!</h2><div class="rw">${tot}</div><p>졸본을 지켜냈어요! 이제 이 보상으로 <b>첫 건물 「논밭」</b>을 지어 봐요. 논밭은 쉬지 않고 식량을 모아 줘요.</p>`,
        [{ t: '나라로 가기', main: true, f: () => { goHome(); setTab('nara'); } }]);
      return;
    }
    if (B.stage === 8 && first) {
      showModal(`<h2>🐉 1장 클리어!</h2><div class="rw">${tot}</div><p>비류수 이무기를 물리쳤어요! <b>무한 웨이브</b>가 열렸습니다.</p><p style="font-size:13px;color:#8a6f55">2장 「국내성·압록강」은 다음 업데이트에서 열려요.</p>`,
        [{ t: '나라로', main: true, f: goHome }]);
      return;
    }
    const btns = [{ t: '나라로', f: goHome }];
    if (B.stage < 8) btns.push({ t: '다음 스테이지', main: true, f: () => startBattle('stage', B.stage + 1) });
    showModal(`<h2>승리!</h2><div class="rw">${tot}</div>${first ? '' : '<p style="font-size:13px;color:#8a6f55;text-align:center">다시 깬 스테이지는 보상 40%</p>'}`, btns);
  } else {
    save();
    showModal(`<h2>성이 뚫렸어요…</h2><p>걱정 마세요, <b>지은 건물과 자원은 그대로</b>예요. 잡은 요괴 전리품 🍚 +${fmt(lf)}은 챙겼어요.</p><p style="font-size:13px;color:#8a6f55">팁: 활터를 올리면 궁병이 강해지고 부대 수가 늘어요. 군주 레벨도 올려 보세요.</p>`,
      [{ t: '나라로', f: goHome }, { t: '다시 도전', main: true, f: () => startBattle('stage', B.stage) }]);
  }
}

/* ───────── 그리기 ───────── */
function drawBG(c) {
  c.fillStyle = '#a8dc7c'; c.fillRect(0, 0, W, H);
  // 강 (비류수)
  c.fillStyle = '#7cc9ef'; c.beginPath(); c.moveTo(332, 0);
  for (let y = 0; y <= H; y += 20) c.lineTo(334 + Math.sin(y / 30) * 5, y);
  c.lineTo(W, H); c.lineTo(W, 0); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.lineCap = 'round';
  for (let y = 30; y < H; y += 70) { c.beginPath(); c.moveTo(343, y); c.lineTo(352, y + 6); c.stroke(); }
  // 오녀산 (평평한 산)
  c.fillStyle = '#8fbf6b'; c.beginPath(); c.moveTo(0, 72); c.lineTo(20, 18); c.quadraticCurveTo(110, 4, 210, 16); c.lineTo(250, 72); c.closePath(); c.fill();
  c.fillStyle = '#b7a58c'; c.beginPath(); c.moveTo(20, 18); c.quadraticCurveTo(110, 4, 210, 16); c.lineTo(214, 34); c.quadraticCurveTo(110, 24, 16, 36); c.closePath(); c.fill();
  c.fillStyle = '#6fae55'; ell(c, 60, 12, 20, 7); ell(c, 150, 9, 26, 7);
  // 요괴 소굴
  const g = c.createRadialGradient(300, 14, 2, 300, 14, 28); g.addColorStop(0, '#2a1036'); g.addColorStop(0.6, '#6b2f8a'); g.addColorStop(1, 'rgba(107,47,138,0)');
  c.fillStyle = g; ell(c, 300, 14, 30, 22);
  // 길
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.strokeStyle = '#cdb276'; c.lineWidth = 36; c.beginPath(); PATH.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
  c.strokeStyle = '#ecd8a4'; c.lineWidth = 29; c.stroke();
  c.strokeStyle = 'rgba(205,178,118,.5)'; c.lineWidth = 2; c.setLineDash([3, 14]); c.stroke(); c.setLineDash([]);
  // 장식
  for (const d of DECOR) {
    if (d.k === 'tree') { c.fillStyle = '#7a5230'; c.fillRect(d.x - 2, d.y, 4, 8); c.fillStyle = '#5fae4a'; circ(c, d.x, d.y - 3, 10); c.fillStyle = '#7cc95f'; circ(c, d.x - 3, d.y - 6, 5); }
    else if (d.k === 'flower') { c.fillStyle = d.c; circ(c, d.x, d.y, 2.3); c.fillStyle = '#ffcf3f'; circ(c, d.x, d.y, 1); }
    else { c.strokeStyle = '#86c45f'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(d.x - 3, d.y); c.lineTo(d.x - 4, d.y - 5); c.moveTo(d.x, d.y); c.lineTo(d.x, d.y - 6); c.moveTo(d.x + 3, d.y); c.lineTo(d.x + 4, d.y - 5); c.stroke(); }
  }
  // 성벽 + 장승
  c.fillStyle = '#c9c1b5'; rr(c, -10, 520, 160, 50, 14); c.fill(); rr(c, 210, 520, 160, 50, 14); c.fill();
  c.fillStyle = '#e2dbd0'; for (let x = 4; x < 150; x += 22) { rr(c, x, 512, 14, 12, 5); c.fill(); } for (let x = 216; x < W; x += 22) { rr(c, x, 512, 14, 12, 5); c.fill(); }
  drawJangseung(c, BASE[0] - 20, BASE[1] + 6, 0.9); drawJangseung(c, BASE[0] + 20, BASE[1] + 6, 0.9, true);
}
function drawJangseung(c, x, y, s, f) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#9b6b43'; rr(c, -8, -32, 16, 40, 7); c.fill();
  c.fillStyle = f ? '#3a6fb0' : '#2b2b2b'; rr(c, -9, -38, 18, 9, 4); c.fill();
  c.fillStyle = '#2b2b2b'; circ(c, -3.5, -22, 2); circ(c, 3.5, -22, 2);
  c.strokeStyle = '#2b2b2b'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, -15, 3.5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.fillStyle = '#e8553e'; circ(c, -5, -17, 1.5); circ(c, 5, -17, 1.5);
  c.restore();
}
function drawEnemy(c, e) {
  const x = e.x, y = e.y;
  c.save();
  if (e.type === 'bul') {
    c.fillStyle = 'rgba(120,200,255,.25)'; circ(c, x, y, 13);
    c.fillStyle = e.flash > 0 ? '#ffffff' : '#5bb8ff';
    c.beginPath(); c.moveTo(x, y - 17); c.quadraticCurveTo(x + 11, y - 3, x + 8, y + 4); c.arc(x, y + 3, 8, 0.1, Math.PI - 0.1); c.quadraticCurveTo(x - 11, y - 3, x, y - 17); c.fill();
    c.fillStyle = '#c9ecff'; ell(c, x - 2, y - 3, 3, 5);
    c.fillStyle = '#fff'; circ(c, x - 3, y + 1, 2.4); circ(c, x + 3, y + 1, 2.4);
    c.fillStyle = '#1b2b45'; circ(c, x - 2.6, y + 1.4, 1.3); circ(c, x + 3.4, y + 1.4, 1.3);
  } else if (e.type === 'dokkaebi') {
    c.fillStyle = 'rgba(0,0,0,.18)'; ell(c, x, y + 11, 10, 3);
    c.fillStyle = '#f5c542'; c.beginPath(); c.moveTo(x - 8, y - 8); c.lineTo(x - 6, y - 18); c.lineTo(x - 3, y - 10); c.fill();
    c.beginPath(); c.moveTo(x + 8, y - 8); c.lineTo(x + 6, y - 18); c.lineTo(x + 3, y - 10); c.fill();
    c.fillStyle = e.flash > 0 ? '#fff' : '#ef6a5a'; circ(c, x, y, 12);
    c.fillStyle = '#fff'; circ(c, x - 4, y - 2, 3.4); circ(c, x + 4, y - 2, 3.4);
    c.fillStyle = '#2b2b2b'; circ(c, x - 3.5, y - 1.5, 1.7); circ(c, x + 4.5, y - 1.5, 1.7);
    c.fillStyle = '#fff'; c.fillRect(x - 4, y + 4, 2.5, 3); c.fillRect(x + 1.5, y + 4, 2.5, 3);
    c.strokeStyle = '#7a5230'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 11, y + 6); c.lineTo(x + 16, y - 8); c.stroke();
  } else {
    // 이무기: 몸통 마디가 길을 따라 이어짐
    for (let i = 6; i >= 1; i--) {
      const p = posAt(e.d - i * 11);
      c.fillStyle = e.flash > 0 ? '#fff' : i % 2 ? '#4fae62' : '#5fc472'; circ(c, p[0], p[1] + Math.sin(e.wob - i) * 2, 13 - i);
    }
    c.fillStyle = e.flash > 0 ? '#fff' : '#3f9a54'; circ(c, x, y, 16);
    c.fillStyle = '#d9f5c4'; ell(c, x, y + 6, 9, 6);
    c.fillStyle = '#fff'; circ(c, x - 6, y - 4, 4.5); circ(c, x + 6, y - 4, 4.5);
    c.fillStyle = '#2b2b2b'; circ(c, x - 5.5, y - 3.5, 2.3); circ(c, x + 6.5, y - 3.5, 2.3);
    c.strokeStyle = '#2f7a42'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 9, y + 3); c.quadraticCurveTo(x - 20, y, x - 24, y + 7); c.moveTo(x + 9, y + 3); c.quadraticCurveTo(x + 20, y, x + 24, y + 7); c.stroke();
  }
  if (e.hp < e.max) {
    const w = e.type === 'imugi' ? 36 : 20, yy = y - e.r - (e.type === 'bul' ? 12 : 9);
    c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, x - w / 2 - 1, yy - 1, w + 2, 5, 2.5); c.fill();
    c.fillStyle = e.type === 'imugi' ? '#ff5a5a' : '#7be07b'; rr(c, x - w / 2, yy, Math.max(0, w * e.hp / e.max), 3, 1.5); c.fill();
  }
  c.restore();
}
/* ───── 무한 웨이브 장판: 보스(이무기)를 잡을 때마다 랜덤 장판이 길 위에 열림 (그 판 동안 유지, 같은 장판은 강화) ───── */
const ZONES = {
  poison: { name: '독 장판', icon: '☠️', col: '120,200,80', len: 90 },
  fire:   { name: '불 장판', icon: '🔥', col: '255,110,40', len: 70 },
  wind:   { name: '바람 장판', icon: '🌪️', col: '170,230,255', len: 50 },
  ice:    { name: '얼음 장판', icon: '❄️', col: '120,190,255', len: 90 },
  bomb:   { name: '폭탄 장판', icon: '💣', col: '90,80,90', len: 40 },
  burst:  { name: '즉발 폭발 장판', icon: '💥', col: '255,80,80', len: 60 }
};
function unlockZone() {
  const keys = Object.keys(ZONES), k = keys[Math.floor(Math.random() * keys.length)];
  const z = B.zones.find(z => z.k === k);
  if (z) { z.lv++; z.left = ZONE_TIME; }
  else {
    // 다른 장판과 겹치지 않는 길 위 자리
    let d0 = 0;
    for (let tries = 0; tries < 30; tries++) {
      d0 = PLEN * (0.15 + Math.random() * 0.6);
      if (!B.zones.some(o => Math.abs(o.d0 - d0) < 110)) break;
    }
    B.zones.push({ k, d0, d1: d0 + ZONES[k].len, lv: 1, id: Math.random(), left: ZONE_TIME });
  }
  const lv = z ? z.lv : 1;
  B.fx.push({ k: 'banner', t: 0, ttl: 1.8, txt: `${ZONES[k].icon} ${ZONES[k].name}${lv > 1 ? ' 강화 Lv' + lv : ' 열림!'}` });
}
const ZONE_TIME = 45;
// 군량 배율: 스테이지는 웨이브마다 +20%, 무한 웨이브는 웨이브마다 +8%
const grMul = () => B.mode === 'stage' ? 1 + 0.2 * B.wave : 1 + 0.08 * B.wave;
const inZone = (e, z) => e.d >= z.d0 && e.d <= z.d1;
function zoneSlow(e) {
  if (!B.zones.length) return 1;
  for (const z of B.zones) if (z.k === 'ice' && inZone(e, z)) return Math.max(0.25, 0.5 - 0.05 * (z.lv - 1));
  return 1;
}
function updateZones(dt) {
  if (!B.zones.length) return;
  // 장판은 45초 뒤 사라짐 (같은 장판이 또 나오면 시간 다시 45초)
  for (const z of B.zones) z.left = (z.left ?? ZONE_TIME) - dt;
  B.zones = B.zones.filter(z => z.left > 0);
  const base = 20 * Math.pow(1.08, B.wave); // 지금 웨이브 요괴 체력 기준
  for (const z of B.zones) {
    // 폭탄: 요괴가 밟으면 터져 주변에 큰 피해 (3초마다 재장전, 같은 장판이 또 나오면 범위·피해 증가)
    if (z.k === 'bomb') {
      z.cd = Math.max(0, (z.cd || 0) - dt);
      if (z.cd <= 0 && B.enemies.some(e => !e.dead && inZone(e, z))) {
        z.cd = 3;
        const m = posAt((z.d0 + z.d1) / 2), r = 50 + 10 * z.lv;
        for (const e of B.enemies) if (!e.dead && e.d > 0 && Math.hypot(e.x - m[0], e.y - m[1]) < r) hit(e, base * 3 * z.lv, '#ff6a1a', true);
        B.fx.push({ k: 'blast', x: m[0], y: m[1], r, t: 0, ttl: 0.5 }); B.shake = Math.max(B.shake, 0.15);
      }
      continue;
    }
    for (const e of B.enemies) {
      if (e.dead || !inZone(e, z)) continue;
      if (z.k === 'poison' || z.k === 'fire') {
        e.zt = (e.zt || 0) + dt;
        if (e.zt >= 0.5) { e.zt = 0; hit(e, base * (z.k === 'fire' ? 0.45 : 0.3) * z.lv, z.k === 'fire' ? '#ff8a3a' : '#9be06b', true); }
      } else if (z.k === 'burst') {
        // 즉발: 요괴가 닿는 순간 그 자리에서 작게 터짐 (요괴마다 한 번)
        if (e.burstId !== z.id) {
          e.burstId = z.id;
          const r = 30 + 5 * z.lv;
          for (const o of B.enemies) if (!o.dead && o.d > 0 && Math.hypot(o.x - e.x, o.y - e.y) < r) hit(o, base * 0.8 * z.lv, '#ff5a5a', true);
          if (B.fx.length < 120) B.fx.push({ k: 'blast', x: e.x, y: e.y, r, t: 0, ttl: 0.3 });
        }
      } else if (z.k === 'wind') {
        // 장판에 들어올 때마다 한 번 뒤로 날려 보냄 (요괴마다 2초에 한 번)
        if (!e.windT || B.time - e.windT > 2) { e.windT = B.time; push(e, 60 + 20 * z.lv); }
      }
    }
  }
}
function drawZone(c, z, t) {
  const Z = ZONES[z.k];
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = `rgba(${Z.col},${0.55 + 0.15 * Math.sin(t * 4)})`; c.lineWidth = 30;
  c.beginPath();
  for (let d = z.d0; d <= z.d1; d += 6) { const p = posAt(d); d === z.d0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1]); }
  c.stroke();
  const m = posAt((z.d0 + z.d1) / 2);
  c.font = '14px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(Z.icon, m[0], m[1]);
  if (z.lv > 1) { c.font = 'bold 10px sans-serif'; c.fillStyle = '#fff'; c.fillText('Lv' + z.lv, m[0] + 14, m[1] - 10); }
  // 남은 시간 (초) — 10초 이하면 깜빡임
  const left = Math.ceil(z.left ?? ZONE_TIME);
  if (left > 10 || Math.sin(t * 10) > 0) { c.font = 'bold 11px sans-serif'; c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(left + '초', m[0] + 1, m[1] + 15); c.fillStyle = '#fff'; c.fillText(left + '초', m[0], m[1] + 14); }
  c.restore();
}
function drawSiegeCart(c, x, y, tier, charge) {
  const cannon = tier === 2;
  c.save(); c.translate(x, y);
  if (tier === 0) {
    // 망루: 나무 기둥 위 지붕 있는 망대 + 궁수
    c.fillStyle = 'rgba(0,0,0,.18)'; ell(c, 0, 14, 18, 4);
    c.strokeStyle = '#7a5230'; c.lineWidth = 3; c.beginPath(); c.moveTo(-11, 12); c.lineTo(-8, -22); c.moveTo(11, 12); c.lineTo(8, -22); c.moveTo(-10, 0); c.lineTo(10, -12); c.moveTo(10, 0); c.lineTo(-10, -12); c.stroke();
    c.fillStyle = '#9b6b43'; rr(c, -14, -26, 28, 6, 2); c.fill();
    chibi(c, 0, -36, 0.7, { body: '#7fb3e0', hat: '#3b5f8a', weapon: 'bow' });
    c.fillStyle = '#a8322c'; c.beginPath(); c.moveTo(-17, -46); c.quadraticCurveTo(0, -52, 17, -46); c.lineTo(10, -56); c.lineTo(-10, -56); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, -16, -64, 32, 5, 2.5); c.fill();
    c.fillStyle = charge >= 1 ? '#ff9e2c' : '#ffd36a'; rr(c, -16, -64, 32 * Math.min(1, charge), 5, 2.5); c.fill();
    c.restore(); return;
  }
  c.fillStyle = 'rgba(0,0,0,.18)'; ell(c, 0, 14, 20, 4);
  c.fillStyle = '#8a5a2b'; rr(c, -18, 0, 36, 9, 3); c.fill();
  c.fillStyle = '#5b3a1e'; circ(c, -11, 11, 5); circ(c, 11, 11, 5); c.fillStyle = '#c9a26b'; circ(c, -11, 11, 2); circ(c, 11, 11, 2);
  if (cannon) { c.fillStyle = '#3a3a3a'; c.save(); c.rotate(-0.5); rr(c, -6, -10, 26, 11, 5); c.fill(); c.restore(); }
  else {
    c.fillStyle = '#b07a43'; c.save(); c.rotate(-0.45); rr(c, -14, -16, 28, 16, 3); c.fill();
    c.fillStyle = '#3a2a1a'; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) circ(c, -9 + i * 6, -12 + j * 5, 1.6);
    c.restore();
  }
  // 장전 게이지
  c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, -16, -30, 32, 5, 2.5); c.fill();
  c.fillStyle = charge >= 1 ? '#ff9e2c' : '#ffd36a'; rr(c, -16, -30, 32 * Math.min(1, charge), 5, 2.5); c.fill();
  c.restore();
}
function drawHorseRider(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#9b6b43'; ell(c, 0, 6, 13, 6); c.fillRect(-10, 8, 3, 7); c.fillRect(7, 8, 3, 7);
  c.beginPath(); c.ellipse(-12, -1, 4, 7, -0.5, 0, Math.PI * 2); c.fill();
  chibi(c, 1, -6, 0.75, { body: '#8a8f99', hat: '#5b616b', weapon: 'spear' });
  c.restore();
}
function draw() {
  const c = ctx;
  c.save();
  if (B.shake > 0) c.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
  drawBG(c);
  const t = performance.now() / 1000;
  // 배치 자리
  if (B.phase === 'place') {
    const n = archerCount();
    SLOTS.forEach((s, i) => {
      const on = B.place.includes(i);
      if (!on) {
        c.fillStyle = B.place.length < n ? `rgba(255,240,120,${0.45 + 0.25 * Math.sin(t * 5)})` : 'rgba(255,255,255,.35)';
        circ(c, s[0], s[1], 17);
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(s[0], s[1], 17, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      } else { c.fillStyle = 'rgba(255,255,255,.22)'; circ(c, s[0], s[1], ARCH_RANGE); }
    });
  } else {
    // 받침
    for (const a of B.archers) { c.fillStyle = '#cfa36a'; ell(c, a.x, a.y + 10, 14, 6); }
  }
  // 장판
  for (const z of B.zones) drawZone(c, z, t);
  // 신기전 수레
  drawSiegeCart(c, SIEGE_POS[0], SIEGE_POS[1], siegeTier(), B.phase === 'fight' ? 1 - Math.max(0, B.siegeT) / siegeCD() : 0);
  // 전방 창병
  if (B.spears && B.spears.length) {
    // 길(가로, y=440) 위쪽 줄에 늘어서서 아래로 찌르기
    const tier = spearTier();
    B.spears.forEach((sp, i) => {
      const x = 92 + (i % 5) * 16, y = (i < 5 ? 412 : 470) + (sp.poke > 0 ? (i < 5 ? 6 : -6) : 0);
      chibi(c, x, y, 0.9, { body: ['#c0563f', '#b0743a', '#8a3a2a'][tier], hat: '#7a2f22', weapon: 'spear' });
    });
  }
  // 군주 사거리
  c.strokeStyle = 'rgba(255,215,90,.35)'; c.lineWidth = 2; c.setLineDash([5, 6]); c.beginPath(); c.arc(HERO[0], HERO[1], LORDS[S.lord].range, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  // 요괴
  const es = B.enemies.filter(e => !e.dead && e.d > 0).sort((a, b) => a.y - b.y);
  for (const e of es) drawEnemy(c, e);
  // 궁병
  const tier = archerTier();
  const archers = B.phase === 'place' ? B.place.map(i => ({ x: SLOTS[i][0], y: SLOTS[i][1], ang: -Math.PI / 2 })) : B.archers;
  for (const a of archers) chibi(c, a.x, a.y, 1, { body: tier === 2 ? '#4a7a4a' : tier === 1 ? '#6a8fb5' : '#7fb3e0', hat: tier === 2 ? '#2f4f2f' : '#3b5f8a', weapon: TIER_WEAPON[tier], flip: Math.cos(a.ang) < -0.2 });
  // 군주
  c.fillStyle = 'rgba(255,215,90,.5)'; ell(c, HERO[0], HERO[1] + 12, 16, 6);
  if (B.moveTo) { c.strokeStyle = 'rgba(255,215,90,.8)'; c.lineWidth = 2; c.beginPath(); c.arc(B.moveTo[0], B.moveTo[1], 8 + Math.sin(t * 8) * 2, 0, Math.PI * 2); c.stroke(); }
  chibi(c, HERO[0], HERO[1] - (B.moveTo ? Math.abs(Math.sin((B.walk || 0) * 12)) * 3 : 0), 1.35, Object.assign(lordLook(S.lord), { flip: Math.cos(B.heroAng) < -0.2 }));
  // 투사체
  for (const p of B.projs) {
    c.save(); c.translate(p.x, p.y); c.rotate(p.a || 0);
    if (p.k === 'ball') { c.fillStyle = '#333'; circ(c, 0, 0, 2.5); }
    else { c.strokeStyle = p.gold ? '#f5b942' : '#6b4423'; c.lineWidth = p.gold ? 2.4 : 1.8; c.beginPath(); c.moveTo(-8, 0); c.lineTo(4, 0); c.stroke(); c.fillStyle = p.gold ? '#ffd54a' : '#aaa'; c.beginPath(); c.moveTo(7, 0); c.lineTo(2, -3); c.lineTo(2, 3); c.fill(); }
    c.restore();
  }
  // 돌격대
  for (const w of B.sweeps) {
    c.globalAlpha = 1 - w.fade / 0.4;
    for (let i = 0; i < w.n; i++) {
      const p = posAt(w.d + i * (w.kind === 'horse' ? 20 : 14)), ox = i % 2 ? 7 : -7;
      if (w.kind === 'horse') drawHorseRider(c, p[0] + ox, p[1], 1);
      else chibi(c, p[0] + ox, p[1], 0.9, { body: '#c0563f', hat: '#7a2f22', weapon: 'spear' });
    }
    // 먼지
    const p0 = posAt(w.d + w.n * 16); c.fillStyle = 'rgba(210,190,150,.5)'; circ(c, p0[0], p0[1] + 6, 6); circ(c, p0[0] + 5, p0[1] + 9, 4);
    c.globalAlpha = 1;
  }
  // 효과
  for (const f of B.fx) {
    const k = f.t / f.ttl;
    if (f.k === 'pop') { c.globalAlpha = 1 - k; c.fillStyle = f.c; for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3; circ(c, f.x + Math.cos(an) * 16 * k, f.y + Math.sin(an) * 16 * k, 3 * (1 - k) + 1); } c.globalAlpha = 1; }
    else if (f.k === 'rockets') {
      // 수레에서 포물선으로 날아가는 불화살 다발 (대포는 포탄 1발)
      const n = f.cannon ? 1 : 9;
      for (let i = 0; i < n; i++) {
        const tx = f.x + (f.cannon ? 0 : Math.cos(i * 2.4) * 26 * (i % 3) / 2), ty = f.y + (f.cannon ? 0 : Math.sin(i * 2.4) * 20 * (i % 3) / 2);
        const kk = Math.min(1, k * 1.05 + i * 0.01);
        const x = SIEGE_POS[0] + (tx - SIEGE_POS[0]) * kk, y = SIEGE_POS[1] - 10 + (ty - SIEGE_POS[1] + 10) * kk - Math.sin(kk * Math.PI) * 110;
        if (f.cannon) { c.fillStyle = '#2b2b2b'; circ(c, x, y, 6); }
        else { c.fillStyle = 'rgba(255,170,40,.45)'; circ(c, x, y + 4, 4); c.fillStyle = '#ff6a1a'; circ(c, x, y, 2.6); c.fillStyle = '#ffe066'; circ(c, x, y, 1.3); }
      }
    } else if (f.k === 'blast') {
      c.fillStyle = `rgba(255,140,40,${0.45 * (1 - k)})`; circ(c, f.x, f.y, f.r * (0.5 + 0.5 * k));
      c.strokeStyle = `rgba(255,220,90,${1 - k})`; c.lineWidth = 4 * (1 - k) + 1; c.beginPath(); c.arc(f.x, f.y, f.r * (0.6 + 0.4 * k), 0, Math.PI * 2); c.stroke();
      c.fillStyle = `rgba(255,255,200,${1 - k})`; for (let i = 0; i < 8; i++) { const an = i * 0.785; circ(c, f.x + Math.cos(an) * f.r * 0.7 * k, f.y + Math.sin(an) * f.r * 0.7 * k, 3); }
    }
    else if (f.k === 'pline') { c.strokeStyle = `rgba(200,230,255,${1 - k})`; c.lineWidth = 2; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x2, f.y2); c.stroke(); }
    else if (f.k === 'boom') { c.strokeStyle = `rgba(255,200,90,${0.8 * (1 - k)})`; c.lineWidth = 2; c.beginPath(); c.arc(f.x, f.y, f.r * (0.4 + 0.6 * k), 0, Math.PI * 2); c.stroke(); }
    else if (f.k === 'swipe') { c.strokeStyle = `rgba(255,255,255,${1 - k})`; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, 10 + 6 * k, -1, 1); c.stroke(); }
    else if (f.k === 'charge') {
      const d = PLEN - (PLEN * 0.38) * Math.min(1, k * 1.4);
      c.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
      for (let i = 0; i < 5; i++) { const p = posAt(d + i * 14); chibi(c, p[0] + (i % 2 ? 6 : -6), p[1], 0.9, { body: '#c0563f', hat: '#7a2f22', weapon: 'spear' }); }
      c.globalAlpha = 1;
    } else if (f.k === 'snipe') {
      c.strokeStyle = `rgba(255,213,74,${1 - k})`; c.lineWidth = 6 * (1 - k) + 1; c.beginPath(); c.moveTo(HERO[0], HERO[1] - 10); c.lineTo(f.x, f.y); c.stroke();
      c.fillStyle = `rgba(255,240,170,${1 - k})`; circ(c, f.x, f.y, 22 * k + 6);
    } else if (f.k === 'horse') {
      const d = f.from + (f.to - f.from) * k;
      const n = f.many ? 6 : 3;
      for (let i = 0; i < n; i++) { const p = posAt(d + i * 18); drawHorseRider(c, p[0] + (i % 2 ? 7 : -7), p[1], 1); }
    } else if (f.k === 'slash') {
      c.strokeStyle = `rgba(255,120,90,${1 - k})`; c.lineWidth = 10 * (1 - k) + 2; c.beginPath(); c.arc(HERO[0], HERO[1], 30 + 80 * k, 0, Math.PI * 2); c.stroke();
    } else if (f.k === 'rain') {
      c.strokeStyle = '#ffcf3f'; c.lineWidth = 2.5;
      for (const p of f.pts) for (let j = 0; j < 3; j++) { const yy = p[1] - 60 * (1 - k) - j * 12; c.beginPath(); c.moveTo(p[0] + j * 4 - 4, yy - 12); c.lineTo(p[0] + j * 4 - 4, yy); c.stroke(); }
    } else if (f.k === 'swords') {
      c.strokeStyle = `rgba(255,255,255,${1 - k})`; c.lineWidth = 4;
      for (const p of f.pts) for (let j = 0; j < 5; j++) { const an = j * 0.63 + k * 2; c.beginPath(); c.moveTo(p[0] - Math.cos(an) * 16, p[1] - Math.sin(an) * 16); c.lineTo(p[0] + Math.cos(an) * 16, p[1] + Math.sin(an) * 16); c.stroke(); }
    } else if (f.k === 'flash') { c.fillStyle = `rgba(255,245,200,${0.5 * (1 - k)})`; c.fillRect(0, 0, W, H); }
    else if (f.k === 'banner') {
      c.globalAlpha = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) * 5 : 1;
      c.fillStyle = 'rgba(60,40,70,.75)'; rr(c, 70, 250, 220, 46, 18); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 22px -apple-system,"Apple SD Gothic Neo","WenQuanYi Zen Hei",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(f.txt, 180, 274);
      c.globalAlpha = 1;
    }
  }
  // 숫자
  c.font = 'bold 11px -apple-system,sans-serif'; c.textAlign = 'center';
  for (const tx of B.texts) { c.globalAlpha = 1 - tx.t / 0.7; c.fillStyle = 'rgba(0,0,0,.5)'; c.fillText(tx.txt, tx.x + 1, tx.y + 1); c.fillStyle = tx.col; c.fillText(tx.txt, tx.x, tx.y); }
  c.globalAlpha = 1;
  c.restore();
}

let lastHint = '';
function updateBattleUI() {
  $('#bwave').textContent = B.mode === 'stage' ? `웨이브 ${Math.min(B.wave + 1, B.waves)}/${B.waves}` : `웨이브 ${B.wave + 1} · 최고 ${S.endlessBest}`;
  $('#blives').textContent = `❤️ ${B.lives}/${B.maxLives}`;
  $('#bgr').textContent = S.admin && S.infGr ? '🍙 군량 ∞' : `🍙 군량 ${fmt(B.gr || 0)}`;
  $('#bult').textContent = B.gauge >= B.gMax ? '⚡ 궁극기 준비 완료!' : `⚡ 궁극기 ${B.gauge}/${B.gMax}`;
  $('#bult').classList.toggle('full', B.gauge >= B.gMax);
  if (B.phase !== 'fight') return;
  const set = (id, frac, txt, ready) => {
    const el = $(id);
    el.querySelector('.cd').style.height = (frac * 100) + '%';
    el.querySelector('.cdt').textContent = txt;
    el.classList.toggle('ready', ready);
  };
  const cC = 30 * cdMul(), cS = 12 * cdMul();
  const n = B.archers.length, sc = summonCost(n), full = n >= CH_MAX_ARCHERS;
  set('#sk0', full ? 0 : Math.max(0, 1 - B.gr / sc), '', !full && B.gr >= sc && !S.auto);
  $('#sk0l').textContent = full ? `최대 ${n}부대` : S.admin && S.infGr ? `🍙${fmt(sc)}` : `🍙${fmt(B.gr)}/${fmt(sc)}`;
  $('#sk0n').textContent = `${n}/${CH_MAX_ARCHERS}`;
  const shop = (id, prId, k, cd) => {
    const el = $(id), ok = canShop(k) && !(cd > 0);
    $(prId).textContent = `🍙${fmt(shopCost[k]())}`;
    el.classList.toggle('no', !ok); el.classList.toggle('ready', ok && !S.auto);
  };
  shop('#sk1', '#pr1', 'spear', B.spears.length >= SPEAR_MAX ? 1 : 0);
  $('#lb1').textContent = `${SPEAR_NAME[spearTier()]} ${B.spears.length}/${SPEAR_MAX}`; shop('#skV', '#prV', 'cav', B.cdV); shop('#upA', '#prA', 'atk', 0); shop('#upS', '#prS', 'spd', 0);
  shop('#upM', '#prM', 'multi', 0); shop('#upP', '#prP', 'pierce', 0); shop('#upX', '#prX', 'splash', 0);
  $('#lbM').textContent = `멀티샷 ${1 + B.upMulti}발`; $('#lbP').textContent = B.upPierce ? `관통 ${B.upPierce}` : '관통';
  $('#lbX').textContent = B.upSplash ? `폭발 ${B.upSplash}단계` : '폭발 화살';
  for (const [id, k] of [['#prM', 'multi'], ['#prP', 'pierce'], ['#prX', 'splash']]) if (upLv(k) >= UP_MAX[k]) $(id).textContent = '최대';
  $('#lbA').textContent = B.upAtk ? `공격 ${B.upAtk}단계` : '궁병 공격↑';
  $('#lbS').textContent = B.upSpd ? `공속 ${B.upSpd}단계` : '궁병 공속↑';
  set('#sk2', B.cdS / cS, B.cdS > 0 ? Math.ceil(B.cdS) : '', B.cdS <= 0 && !S.auto);
  set('#sk3', 0, '', B.gauge >= B.gMax);
  $('#gfill').style.width = (B.gauge / B.gMax * 100) + '%';
  $('#gtxt').textContent = B.gauge >= B.gMax ? '준비 완료!' : `처치 ${B.gauge}/${B.gMax}`;
  if (B.tutorial) {
    let h = '';
    const al = aliveEnemies();
    if (B.gauge >= B.gMax) h = '③ 궁극기가 가득 찼어요! 눌러 보세요';
    else if (B.archers.length < CH_MAX_ARCHERS && B.gr >= summonCost(B.archers.length)) h = '🍙 군량이 모였어요! 🏹 궁병 추가!';
    else if (canShop('spear') && B.spears.length < 2) h = '창병이 부족해요! 🔱 창병 배치!';
    else if (canShop('cav') && al.length > 25) h = '요괴가 몰려와요! 🐎 기병 돌격!';
    else if (B.cdS <= 0 && al.length >= 3) h = `② ${LORDS[S.lord].skill.name}을(를) 써 보세요`;
    if (h !== lastHint) { lastHint = h; setHint(h || null); }
  }
}
function updateSubbar() {
  $('#autobtn').textContent = S.auto ? '자동 전투 켬' : '자동 전투 끔';
  $('#autobtn').classList.toggle('on', S.auto);
  $('#spdbtn').textContent = `속도 x${S.speed}`;
  $('#retbtn').textContent = B && B.mode === 'endless' ? '그만하기' : '후퇴';
  $('#winbtn').classList.toggle('hide', !S.admin);
  $('#winbtn').textContent = B && B.mode === 'endless' ? '+10웨이브' : '즉시 승리';
}

/* ───────── 화면 ───────── */
let curScreen = '';
function showScreen(id) {
  curScreen = id;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
}
let modalOpen = false;
function showModal(html, btns) {
  modalOpen = true;
  $('#mbody').innerHTML = html;
  const bx = $('#mbtns'); bx.innerHTML = '';
  for (const b of btns) {
    const el = document.createElement('button');
    el.textContent = b.t; if (b.main) el.className = 'main';
    el.onclick = () => { closeModal(); if (b.f) b.f(); };
    bx.appendChild(el);
  }
  $('#modal').classList.remove('hide');
}
function closeModal() { modalOpen = false; $('#modal').classList.add('hide'); }

function goHome() {
  B = null; setHint(null); lastHint = '';
  showScreen('home'); renderHome();
}
let curTab = 'nara';
function setTab(t) {
  curTab = t;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('on', s.id === 't-' + t));
  renderHome();
  $('#tabbody').scrollTop = 0;
}
function costHTML(c) {
  const p = [];
  if (c.f) p.push('🍚' + fmt(c.f));
  if (c.w) p.push('🪵' + fmt(c.w));
  return p.join(' ');
}
function buyBtn(act, k, c, label, disabledTxt) {
  if (disabledTxt) return `<button class="buy" disabled>${disabledTxt}</button>`;
  return `<div class="buyw"><button class="buy" data-act="${act}" data-k="${k}" data-cf="${c.f}" data-cw="${c.w}">${label}<br><small>${costHTML(c)}</small></button><button class="maxb" data-act="max" data-a="${act}" data-k="${k}" data-cf="${c.f}" data-cw="${c.w}">최대로</button></div>`;
}
/* 레벨 올리기 (한 번) — 성공하면 true */
function buyOnce(act, k) {
  let ok = false;
  if (act === 'build') { if (S.b[k] < bMax(k) && pay(bCost(k))) { S.b[k]++; ok = true; } }
  else if (act === 'hero') { if (S.heroLv < heroMax() && pay(heroCost())) { S.heroLv++; ok = true; } }
  else if (act === 'research') { if (S.res[k] < resCap(k) && pay(resCost(k))) { S.res[k]++; ok = true; } }
  return ok;
}
function afterBuy(act, k) {
  save(); renderHome();
  if (act === 'build' && k === 'field' && S.tut === 3) {
    S.tut = 4; save(); renderHome(); holdStop();
    showModal(`<h2>🌾 첫 건물 완성!</h2><p>논밭이 쉬지 않고 식량을 모아요. <b>앱을 꺼 둬도 최대 8시간</b>까지 모입니다.</p>
      <div class="row"><span class="k">🏯</span><span><b>나라</b> · 건물을 짓고 올려요. 장승 레벨이 다른 건물의 한계를 정해요.</span></div>
      <div class="row"><span class="k">⚔️</span><span><b>출정</b> · 1장을 진행하고, 보스를 잡으면 무한 웨이브가 열려요.</span></div>
      <div class="row"><span class="k">👑</span><span><b>군주</b> · 군주 레벨과 태학 연구로 더 강해져요.</span></div>
      <p style="font-size:13px;color:#8a6f55">팁: 올리기 버튼을 <b>꾹 누르고 있으면</b> 연속으로 올라가고, 「최대로」는 가진 자원으로 올릴 수 있는 만큼 한 번에 올려요.</p>`,
      [{ t: '시작!', main: true }]);
  }
}
/* 꾹 누르기: 0.4초 뒤부터 점점 빠르게 연속 올리기 */
let hold = null;
function holdStop() { if (hold) { clearTimeout(hold.timer); hold = null; } }
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.buy[data-act]');
  if (!b || b.disabled || !['build', 'hero', 'research'].includes(b.dataset.act)) return;
  holdStop();
  const act = b.dataset.act, k = b.dataset.k;
  hold = { act, k, n: 0, fired: false, el: b };
  const step = () => {
    if (!hold || modalOpen) return holdStop();
    hold.fired = true;
    if (!buyOnce(act, k)) return holdStop();
    // 누르는 동안에는 화면을 다시 그리지 않고(손가락 아래 버튼 유지) 레벨·비용만 바꿈
    const lvNow = act === 'build' ? S.b[k] : act === 'hero' ? S.heroLv : S.res[k];
    const card = b.closest('.card'), lvEl = card && card.querySelector('.lv');
    if (lvEl) lvEl.textContent = 'Lv ' + lvNow;
    const c = act === 'build' ? bCost(k) : act === 'hero' ? heroCost() : resCost(k);
    b.dataset.cf = c.f; b.dataset.cw = c.w; const sm = b.querySelector('small'); if (sm) sm.innerHTML = costHTML(c);
    refreshHome();
    if (act === 'build' && k === 'field' && S.tut === 3) { afterBuy(act, k); return holdStop(); }
    hold.n++;
    hold.timer = setTimeout(step, Math.max(40, 160 - hold.n * 10));
  };
  hold.timer = setTimeout(step, 400);
});
['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(t => document.addEventListener(t, () => {
  if (!hold) return;
  const h = hold; holdStop();
  if (h.fired) { suppressClick = Date.now(); afterBuy(h.act, h.k); }
}, true));
let suppressClick = 0;
function renderHome() {
  const tutBar = $('#tutbar');
  const skipA = ' <u data-act="skiptut" style="font-weight:400;margin-left:6px">건너뛰기</u>';
  if (S.tut === 3) { tutBar.innerHTML = '🌾 보상으로 「논밭」을 지어 보세요!' + skipA; tutBar.classList.remove('hide'); }
  else if (S.tut === 2) { tutBar.innerHTML = '⚔️ 출정 탭에서 첫 전투를 시작하세요!' + skipA; tutBar.classList.remove('hide'); }
  else tutBar.classList.add('hide');
  document.querySelectorAll('#tabs button').forEach(b => {
    b.disabled = S.tut === 3 && b.dataset.t !== 'nara';
  });
  if (curTab === 'nara') renderNara();
  else if (curTab === 'war') renderWar();
  else renderLord();
  refreshHome();
}
function renderNara() {
  drawVillage();
  let h = '';
  for (const k of BLD_ORDER) {
    const B_ = BLD[k], lv = S.b[k], mx = bMax(k), c = bCost(k);
    const next = lv < mx ? ` → ${bDesc(k, lv + 1)}` : '';
    const glow = S.tut === 3 && k === 'field' ? ' glow' : '';
    const dis = lv >= mx ? (k === 'jangseung' ? '최대' : '장승 Lv↑<br>필요') : null;
    h += `<div class="card${glow}"><div class="ic">${B_.icon}</div><div class="info"><b>${B_.name}</b>${lv ? `<span class="lv">Lv ${lv}</span>` : ''}<p>${lv ? bDesc(k, lv) : '아직 없음'}${next ? '<br>다음: ' + bDesc(k, lv + 1) : ''}</p></div>${buyBtn('build', k, c, lv ? '올리기' : '짓기', dis)}</div>`;
  }
  $('#blist').innerHTML = h;
}
function renderWar() {
  let h = `<h3>1장 · 졸본과 오녀산</h3><div class="stages">`;
  for (let s = 1; s <= 8; s++) {
    const clear = S.cleared >= s, next = S.cleared + 1 === s, lock = s > S.cleared + 1;
    const cls = 'stg' + (clear ? ' clear' : '') + (next ? ' next' : '') + (s === 8 ? ' boss' : '');
    const sub = clear ? `✓ 클리어 · 보상 ${fmt(stageReward(s) * 0.4)}` : lock ? '🔒 잠김' : `첫 보상 🍚🪵 ${fmt(stageReward(s))}`;
    h += `<button class="${cls}" data-act="stage" data-k="${s}" ${lock ? 'disabled' : ''}><b>${s === 8 ? '🐉 ' : ''}1-${s} ${STAGES[s - 1]}</b><span>${sub}</span></button>`;
  }
  h += `</div>`;
  const open = S.cleared >= 8;
  h += `<button class="endless" data-act="endless" ${open ? '' : 'disabled'}><b>♾️ 무한 웨이브</b><span>${open ? `최고 기록 ${S.endlessBest}웨이브 · 10웨이브마다 체크포인트 · 앱을 꺼도 기록의 80%로 소탕` : '1장 보스(1-8)를 물리치면 열려요'}</span></button>`;
  h += `<div class="locked">🔒 2장 국내성·압록강 — 다음 업데이트에서 열려요</div>`;
  $('#warbody').innerHTML = h;
}
function renderLord() {
  const L = LORDS[S.lord];
  const mx = heroMax();
  let h = `<div class="lordtop"><canvas id="lordcv"></canvas><div><b>${L.name}</b> <span class="lv" style="font-size:13px;background:#ffe2a8;border-radius:99px;padding:2px 8px">Lv ${S.heroLv}</span><p>${L.cls} · ${L.intro}</p><p>군주 버프: ${L.buff}</p></div></div>`;
  h += `<div class="sec"><div class="card"><div class="ic">⬆️</div><div class="info"><b>군주 레벨</b><p>공격력 ${fmt(heroDmg())}${S.heroLv < mx ? ' → ' + fmt(heroDmg(S.heroLv + 1)) : ''} · 최대 Lv ${mx} (장승 Lv×10)</p></div>${buyBtn('hero', 'lv', heroCost(), '레벨업', S.heroLv >= mx ? '장승 Lv↑<br>필요' : null)}</div>`;
  h += `<h3>전투 기술</h3>`;
  h += `<div class="card"><div class="ic">🔱</div><div class="info"><b>전방 창병 · 기병 돌격</b><p>${SPEAR_NAME[spearTier()]}: 성문 앞 길목에서 지나가는 요괴를 계속 찌름 (찌르기 ${fmt(spearDmg())}). 기병 돌격 피해 ${fmt(chargeDmg() * 1.6)}. 전투 중 군량🍙으로 추가 (병영 Lv로 강해짐)</p></div></div>`;
  h += `<div class="card"><div class="ic">${L.skill.icon}</div><div class="info"><b>② ${L.skill.name}</b><p>${L.skill.desc}</p></div></div>`;
  h += `<div class="card"><div class="ic">${L.ult.icon}</div><div class="info"><b>③ ${L.ult.name}</b><p>${L.ult.desc} · 요괴 40마리 처치 시 충전</p></div></div>`;
  h += `<h3>태학 연구 ${S.b.academy ? `(최대 Lv ${resMax()})` : ''}</h3>`;
  if (!S.b.academy) h += `<div class="locked" style="margin-top:0">📜 나라 탭에서 「태학」을 지으면 연구가 열려요. 연구는 끝없이 올릴 수 있고, 태학 레벨이 높을수록 더 높이 올라가요.</div>`;
  else {
    const ra = S.res.atk, rh = S.res.hp, rs = S.res.spd, m = resMax();
    h += `<div class="card"><div class="ic">🏹</div><div class="info"><b>공격 속도 연구</b><span class="lv">Lv ${rs}</span><p>궁병·군주 공격 속도 +${rs * 6}% → +${(rs + 1) * 6}% (지금 ${(1 / archerInterval()).toFixed(2)}발/초)</p></div>${buyBtn('research', 'spd', resCost('spd'), '연구', rs >= m ? '태학 Lv↑<br>필요' : null)}</div>`;
    h += `<div class="card"><div class="ic">⚔️</div><div class="info"><b>공격 연구</b><span class="lv">Lv ${ra}</span><p>모든 공격력 +${ra * 8}% → +${(ra + 1) * 8}%</p></div>${buyBtn('research', 'atk', resCost('atk'), '연구', ra >= m ? '태학 Lv↑<br>필요' : null)}</div>`;
    h += `<div class="card"><div class="ic">🛡️</div><div class="info"><b>성벽 연구</b><span class="lv">Lv ${rh}</span><p>6레벨마다 성 체력 ❤️+1 (지금 ❤️${maxLives()}, 최대 ❤️${MAX_HEARTS}) · 연구 최대 Lv ${HP_RES_MAX}</p></div>${buyBtn('research', 'hp', resCost('hp'), '연구', rh >= HP_RES_MAX ? '최대' : rh >= m ? '태학 Lv↑<br>필요' : null)}</div>`;
  }
  h += `<h3>저장</h3><div class="card"><div class="ic">💾</div><div class="info"><b>저장 코드</b><p>사파리와 홈 화면 앱은 저장이 따로예요. 코드를 복사해 다른 쪽에서 불러오면 이어서 할 수 있어요.</p></div></div>
    <div style="display:flex;gap:8px"><button class="buy" style="flex:1" data-act="export">코드 복사</button><button class="buy" style="flex:1;background:#5b8fd8;box-shadow:0 3px 0 #3f6fb0" data-act="import">코드 불러오기</button></div>`;
  if (S.admin) h += `<h3>🛠 관리자</h3><button class="buy" style="width:100%;background:#7a4fa0;box-shadow:0 3px 0 #553676" data-act="admin">관리자 메뉴 열기</button>`;
  h += `<button class="buy" style="width:100%;margin-top:14px;background:#8a6f55;box-shadow:0 3px 0 #5b4a38" data-act="update">🔄 새 버전 확인 (지금 버전 ${VERSION})</button>`;
  h += `<button class="reset" data-act="reset">처음부터 다시 하기</button></div>`;
  $('#lordbody').innerHTML = h;
  drawPortrait($('#lordcv'), S.lord);
  $('#lordcv').style.width = '96px'; $('#lordcv').style.height = '96px';
}
function refreshHome() {
  if (curScreen !== 'home') return;
  const inf = S.admin && S.infRes;
  $('#rf').textContent = inf ? '∞' : fmt(S.food); $('#rw').textContent = inf ? '∞' : fmt(S.wood);
  $('#rfr').textContent = `+${foodRate().toFixed(1).replace('.0', '')}/초`;
  $('#rwr').textContent = `+${woodRate().toFixed(1).replace('.0', '')}/초`;
  $('#rnat').textContent = `졸본 · ${nationStage()} Lv${S.b.jangseung}`;
  document.querySelectorAll('[data-cf]').forEach(b => b.classList.toggle('no', !canPay({ f: +b.dataset.cf, w: +b.dataset.cw })));
}

/* 마을 그림 */
function drawVillage() {
  const cvs = $('#village'); const d = window.devicePixelRatio || 1;
  const w = cvs.clientWidth || 360; const s = w / 360;
  cvs.width = Math.round(w * d); cvs.height = Math.round(170 * s * d);
  const c = cvs.getContext('2d'); c.setTransform(s * d, 0, 0, s * d, 0, 0);
  const g = c.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, '#bfe4ff'); g.addColorStop(1, '#eaf7ff');
  c.fillStyle = g; c.fillRect(0, 0, 360, 170);
  c.fillStyle = '#fff'; ell(c, 60, 24, 22, 8); ell(c, 78, 20, 14, 8); ell(c, 280, 30, 20, 7);
  // 오녀산
  c.fillStyle = '#8fbf6b'; c.beginPath(); c.moveTo(150, 92); c.lineTo(190, 34); c.quadraticCurveTo(260, 26, 320, 36); c.lineTo(360, 92); c.closePath(); c.fill();
  c.fillStyle = '#b7a58c'; c.beginPath(); c.moveTo(190, 34); c.quadraticCurveTo(260, 26, 320, 36); c.lineTo(324, 50); c.quadraticCurveTo(260, 42, 186, 48); c.closePath(); c.fill();
  c.fillStyle = '#a8dc7c'; c.fillRect(0, 88, 360, 82);
  c.fillStyle = '#c9c1b5'; rr(c, 0, 82, 360, 12, 6); c.fill();
  c.fillStyle = '#e2dbd0'; for (let x = 4; x < 360; x += 20) { rr(c, x, 76, 12, 10, 4); c.fill(); }
  const spots = { field: [62, 146], lumber: [298, 148], range: [112, 108], barracks: [248, 108], academy: [328, 110] };
  const roof = { range: '#3b5f8a', barracks: '#a8322c', academy: '#4a3a6a' };
  c.font = 'bold 10px -apple-system,"Apple SD Gothic Neo","WenQuanYi Zen Hei",sans-serif'; c.textAlign = 'center';
  for (const k in spots) {
    const [x, y] = spots[k], lv = S.b[k];
    if (!lv) {
      c.strokeStyle = 'rgba(90,70,40,.45)'; c.setLineDash([4, 3]); c.lineWidth = 1.5; rr(c, x - 22, y - 14, 44, 24, 8); c.stroke(); c.setLineDash([]);
      c.fillStyle = 'rgba(90,70,40,.6)'; c.fillText(BLD[k].name + ' 빈 터', x, y + 2);
      continue;
    }
    if (k === 'field') {
      c.fillStyle = '#d9c27a'; rr(c, x - 28, y - 14, 56, 26, 6); c.fill();
      c.strokeStyle = '#6cbf5b'; c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(x - 22 + i * 11, y - 10); c.lineTo(x - 22 + i * 11, y + 8); c.stroke(); }
    } else if (k === 'lumber') {
      c.fillStyle = '#9b6b43'; for (let i = 0; i < 3; i++) { rr(c, x - 22, y - 2 - i * 7, 44, 7, 3.5); c.fill(); }
      c.fillStyle = '#e0b483'; for (let i = 0; i < 3; i++) circ(c, x - 22, y + 1.5 - i * 7, 3);
      c.fillStyle = '#5fae4a'; circ(c, x + 26, y - 18, 10);
    } else {
      c.fillStyle = '#fff3dc'; rr(c, x - 18, y - 10, 36, 22, 4); c.fill();
      c.fillStyle = '#7a5230'; c.fillRect(x - 5, y, 10, 12);
      c.fillStyle = roof[k]; c.beginPath(); c.moveTo(x - 28, y - 8); c.quadraticCurveTo(x, y - 14, x + 28, y - 8); c.lineTo(x + 18, y - 22); c.lineTo(x - 18, y - 22); c.closePath(); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.9)'; rr(c, x - 24, y + 14, 48, 13, 6); c.fill();
    c.fillStyle = '#4a3422'; c.fillText(`${BLD[k].name} ${lv}`, x, y + 24);
  }
  drawJangseung(c, 170, 128, 1.1); drawJangseung(c, 192, 128, 1.1, true);
  c.fillStyle = 'rgba(255,255,255,.9)'; rr(c, 152, 132, 56, 13, 6); c.fill();
  c.fillStyle = '#4a3422'; c.fillText(`장승 ${S.b.jangseung}`, 180, 142);
  // 백성
  chibi(c, 136, 156, 0.8, { body: '#f0d9a8', hat: '#5b3a1e' });
  chibi(c, 226, 156, 0.8, { body: '#c7e0f5', hat: '#5b3a1e', flip: true });
  chibi(c, 28, 112, 0.7, { body: '#f3c1c1', hat: '#2b2b2b' });
}

/* ───────── 입력 ───────── */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const act = b.dataset.act, k = b.dataset.k;
  if (Date.now() - suppressClick < 400 && ['build', 'hero', 'research'].includes(act)) return; // 꾹 누르기 뒤 클릭 무시
  if (act === 'tab') setTab(b.dataset.t);
  else if (act === 'build' || act === 'hero' || act === 'research') { if (buyOnce(act, k)) afterBuy(act, k); }
  else if (act === 'max') {
    const a = b.dataset.a; let n = 0;
    while (n < 500 && buyOnce(a, k)) n++;
    if (n) { afterBuy(a, k); addToast(`+${n} 레벨!`); }
  }
  else if (act === 'stage') startBattle('stage', +k);
  else if (act === 'endless') startBattle('endless');
  else if (act === 'update') checkUpdate(true);
  else if (act === 'skiptut') skipTutorial();
  else if (act === 'export') exportSave();
  else if (act === 'import') importSave();
  else if (act === 'admin') adminMenu();
  else if (act === 'adm') adminDo(k);
  else if (act === 'reset') {
    showModal(`<h2>처음부터 다시?</h2><p>모든 진행 상황이 지워지고 군주 선택부터 다시 시작해요.</p>`,
      [{ t: '취소' }, { t: '지우기', main: true, f: () => { localStorage.removeItem(SAVE_KEY); S = newState(); boot(); } }]);
  }
});

function setupBattleInput() {
  cv = $('#cv'); ctx = cv.getContext('2d');
  cv.addEventListener('pointerdown', e => {
    if (!B) return;
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
    if (B.phase === 'fight') {
      // 군주를 탭한 곳으로 이동 (6초 동안은 자동 이동보다 우선)
      B.moveTo = [Math.max(12, Math.min(W - 12, x)), Math.max(60, Math.min(505, y))];
      B.manualT = 6;
      return;
    }
    if (B.phase !== 'place') return;
    const i = SLOTS.findIndex(s => Math.hypot(s[0] - x, s[1] - y) < 26);
    if (i < 0) return;
    const at = B.place.indexOf(i);
    if (at >= 0) B.place.splice(at, 1);
    else if (B.place.length < archerCount()) B.place.push(i);
    updatePlaceUI();
  });
  $('#autoplace').onclick = () => { if (B) { B.place = []; autoFill(); updatePlaceUI(); } };
  $('#gobtn').onclick = startFight;
  $('#sk0').onclick = summon;
  $('#sk1').onclick = useCharge;
  $('#skV').onclick = useCav;
  $('#upA').onclick = () => buyUp('atk');
  $('#upS').onclick = () => buyUp('spd');
  $('#upM').onclick = () => buyUp('multi');
  $('#upP').onclick = () => buyUp('pierce');
  $('#upX').onclick = () => buyUp('splash');
  $('#sk2').onclick = useSkill;
  $('#sk3').onclick = useUlt;
  $('#autobtn').onclick = () => { S.auto = !S.auto; updateSubbar(); };
  $('#spdbtn').onclick = () => {
    const list = S.admin ? [1, 2, 3, 5, 10, 20] : [1, 2, 3, 5]; // 관리자는 x10, x20까지
    const i = list.indexOf(S.speed);
    S.speed = list[(i + 1) % list.length] || 1; updateSubbar();
  };
  $('#retbtn').onclick = () => {
    if (!B) return;
    if (B.mode === 'endless') { endBattle(false); return; }
    showModal(`<h2>후퇴할까요?</h2><p>이번 스테이지 보상은 받을 수 없어요. 지은 건물과 자원은 그대로예요.</p>`,
      [{ t: '계속 싸우기' }, { t: '후퇴', main: true, f: () => { if (B) { B.phase = 'end'; S.food += Math.floor(B.loot.f); save(); } goHome(); } }]);
  };
  window.addEventListener('resize', resizeCanvas);
}

/* ───────── 군주 선택 & 이야기 ───────── */
let picked = null;
function renderPick() {
  const box = $('#lordlist'); box.innerHTML = '';
  for (const k in LORDS) {
    const L = LORDS[k];
    const el = document.createElement('button');
    el.className = 'lord' + (picked === k ? ' sel' : '');
    el.innerHTML = `<canvas></canvas><div><b>${L.name}</b><span class="cls">${L.cls}</span><p>${L.intro}<br>궁극기: ${L.ult.name}<br>버프: ${L.buff}</p></div>`;
    el.onclick = () => { picked = k; renderPick(); };
    box.appendChild(el);
    drawPortrait(el.querySelector('canvas'), k);
  }
  $('#pickgo').disabled = !picked;
}
$('#pickgo').onclick = () => {
  if (!picked) return;
  S.lord = picked; S.tut = 1; S.t = Date.now(); save();
  story();
};
function story() {
  const L = LORDS[S.lord];
  showModal(`<h2>📜 다물</h2><p>고구려는 무너지지 않고 천 년을 이어 왔다.</p><p>그러나 오래된 <b>봉인</b>이 깨지며 요괴들이 쏟아져 나왔고, 뒤엉킨 시간 속에서 여러 시대의 영웅들이 한 하늘 아래 모였다.</p><p>군주 <b>${L.name}</b>여, 첫 도읍 <b>졸본 오녀산성</b>을 지켜라! 도깨비불이 몰려온다!</p>`,
    [{ t: '튜토리얼 건너뛰기', f: skipTutorial }, { t: '첫 전투로!', main: true, f: () => { S.tut = 2; save(); startBattle('stage', 1); } }]);
}

/* ───────── 방치 보상 ───────── */
function accrue() {
  const now = Date.now();
  let dt = (now - S.t) / 1000;
  S.t = now;
  if (!S.lord || S.tut < 2 || dt <= 0) return 0;
  dt = Math.min(dt, OFFLINE_MAX);
  const f = foodRate() * dt, w = woodRate() * dt;
  S.food += f; S.wood += w;
  if (dt > 90) {
    let ef = 0;
    if (S.endlessBest > 0) { ef = Math.floor(dt / 120) * endlessReward(Math.floor(S.endlessBest * 0.8)); S.food += ef; S.wood += ef; }
    if (!modalOpen && curScreen === 'home') {
      showModal(`<h2>🌙 다녀오셨군요!</h2><p style="text-align:center">자리를 비운 <b>${fmtTime(dt)}</b> 동안 백성들이 모았어요.</p>
        <div class="rw">🍚 +${fmt(f + ef)} &nbsp; 🪵 +${fmt(w + ef)}</div>${ef ? '<p style="font-size:13px;color:#8a6f55;text-align:center">무한 웨이브 소탕 보상 포함</p>' : ''}<p style="font-size:12px;color:#8a6f55;text-align:center">최대 8시간까지 모여요</p>`,
        [{ t: '받기', main: true }]);
    }
  }
  return dt;
}

/* ───────── 루프 ───────── */
let lastT = performance.now(), uiT = 0, saveT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  accrue();
  if (B && curScreen === 'battle') {
    if (!modalOpen && B.phase === 'fight') {
      const st = dt * S.speed, n = Math.ceil(st / 0.02);
      for (let i = 0; i < n && B && B.phase === 'fight'; i++) update(st / n);
    }
    if (B) { draw(); updateBattleUI(); }
  }
  uiT += dt; if (uiT > 0.25) { uiT = 0; refreshHome(); }
  saveT += dt; if (saveT > 3) { saveT = 0; save(); }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

/* ───────── 저장 코드 ───────── */
function exportSave() {
  save();
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
  const done = ok => showModal(`<h2>💾 저장 코드</h2><p>${ok ? '복사했어요! ' : ''}다른 곳(사파리 ↔ 홈 화면 앱)에서 「코드 불러오기」에 붙여 넣으세요.</p>
    <textarea readonly style="width:100%;height:110px;font-size:11px;border-radius:10px;border:2px solid #efdcbc;padding:6px;-webkit-user-select:text;user-select:text" onclick="this.select()">${code}</textarea>`, [{ t: '닫기', main: true }]);
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(() => done(true), () => done(false));
  else done(false);
}
function importSave() {
  showModal(`<h2>💾 코드 불러오기</h2><p>복사해 둔 저장 코드를 붙여 넣으세요. <b>지금 진행 상황은 덮어써져요.</b></p>
    <textarea id="impcode" style="width:100%;height:110px;font-size:12px;border-radius:10px;border:2px solid #efdcbc;padding:6px;-webkit-user-select:text;user-select:text"></textarea>`,
    [{ t: '취소' }, { t: '불러오기', main: true, f: () => {
      try {
        const s = JSON.parse(decodeURIComponent(escape(atob($('#impcode').value.trim()))));
        if (!s || s.v !== 1 || !s.lord) throw 0;
        localStorage.setItem(SAVE_KEY, JSON.stringify(s)); S = load(); S.t = Date.now(); save(); boot();
      } catch (e) { showModal('<h2>앗!</h2><p>코드가 올바르지 않아요. 처음부터 끝까지 다 복사됐는지 확인해 주세요.</p>', [{ t: '확인', main: true }]); }
    } }]);
}

/* ───────── 관리자 모드 (테스트용) ─────────
   켜는 법: ① 주소 뒤에 ?admin=1678  ② 또는 위쪽 「졸본 · 고을」 배지를 7번 연속 탭 → 비밀번호 1678
   ※ 공개 저장소라 이 비밀번호는 코드를 보면 누구나 알 수 있어요(테스트용). */
const ADMIN_PW = '1678';
let natTaps = 0, natTapT = 0;
function askAdmin() {
  showModal(`<h2>🛠 관리자 모드</h2><p>비밀번호를 넣으세요.</p><input id="admpw" type="password" inputmode="numeric" style="width:100%;font-size:18px;padding:10px;border-radius:10px;border:2px solid #efdcbc;-webkit-user-select:text;user-select:text">`,
    [{ t: '취소' }, { t: '확인', main: true, f: () => {
      if ($('#admpw').value.trim() === ADMIN_PW) { S.admin = true; save(); renderHome(); adminMenu(); }
      else showModal('<h2>비밀번호가 틀렸어요</h2>', [{ t: '확인', main: true }]);
    } }]);
}
function adminMenu() {
  const b = (k, t) => `<button class="buy" style="width:100%;margin:4px 0" data-act="adm" data-k="${k}">${t}</button>`;
  showModal(`<h2>🛠 관리자 메뉴</h2>
    ${b('inf', S.infRes ? '♾️ 자원 무한: 켜짐 (누르면 끔)' : '♾️ 자원 무한 켜기 (써도 안 줄어듦)')}
    ${b('infgr', S.infGr ? '🍙 군량 무한: 켜짐 (누르면 끔)' : '🍙 군량 무한 켜기 (전투 상점 전부 바로)')}
    ${b('res', '🍚🪵 식량·자원 +10만')}
    ${b('bld', '🏯 모든 건물 +5 레벨')}
    ${b('hero', '👑 군주 +10 레벨')}
    ${b('research', '📜 연구 +5 레벨')}
    ${b('clear', '⚔️ 1장 전부 클리어 (무한 웨이브 열기)')}
    ${b('endless', '♾️ 무한 웨이브 기록 +10')}
    ${b('resetwave', '🔄 무한 웨이브 기록 초기화')}
    ${b('time', '🌙 8시간 지난 것처럼 (방치 보상 테스트)')}
    ${b('tut', '📖 튜토리얼 건너뛰기')}
    ${b('off', '관리자 모드 끄기')}
    <p style="font-size:12px;color:#8a6f55">전투 중에는 아래 「즉시 승리」 버튼이 생겨요. 금(유료 재화)은 아직 게임에 없어요.</p>`, [{ t: '닫기', main: true }]);
}
function adminDo(k) {
  if (!S.admin) return;
  if (k === 'inf') { S.infRes = !S.infRes; save(); renderHome(); closeModal(); addToast(S.infRes ? '자원 무한 켜짐 ♾️' : '자원 무한 꺼짐'); return; }
  if (k === 'infgr') { S.infGr = !S.infGr; save(); closeModal(); addToast(S.infGr ? '군량 무한 켜짐 🍙' : '군량 무한 꺼짐'); return; }
  if (k === 'resetwave') {
    showModal(`<h2>웨이브 기록 초기화</h2><p>무한 웨이브 최고 기록 <b>${S.endlessBest}</b>과 체크포인트가 0으로 돌아가요. 다음엔 1웨이브부터 시작해요.</p>`,
      [{ t: '취소', f: adminMenu }, { t: '초기화', main: true, f: () => { S.endlessBest = 0; save(); renderHome(); addToast('웨이브 기록을 초기화했어요'); } }]);
    return;
  }
  if (k === 'res') { S.food += 1e5; S.wood += 1e5; }
  else if (k === 'bld') { S.b.jangseung = Math.min(30, S.b.jangseung + 5); for (const x of BLD_ORDER) if (x !== 'jangseung') S.b[x] = Math.min(bMax(x), S.b[x] + 5); }
  else if (k === 'hero') S.heroLv = Math.min(heroMax(), S.heroLv + 10);
  else if (k === 'research') { if (!S.b.academy) S.b.academy = 1; for (const x of ['atk', 'hp', 'spd']) S.res[x] = Math.min(resCap(x), S.res[x] + 5); }
  else if (k === 'clear') S.cleared = 8;
  else if (k === 'endless') S.endlessBest += 10;
  else if (k === 'time') { closeModal(); S.t = Date.now() - OFFLINE_MAX * 1000; return; }
  else if (k === 'tut') S.tut = 4;
  else if (k === 'off') { S.admin = false; closeModal(); }
  save(); renderHome();
  if (k !== 'off') { closeModal(); addToast('적용했어요 ✓'); }
}
function addToast(t) {
  const el = document.createElement('div');
  el.textContent = t;
  el.style.cssText = 'position:absolute;left:50%;top:70px;transform:translateX(-50%);background:#4a3422;color:#fff;padding:8px 16px;border-radius:99px;font-weight:700;z-index:60;pointer-events:none';
  $('#app').appendChild(el); setTimeout(() => el.remove(), 1200);
}
function instantWin() {
  if (!B || !S.admin || B.phase !== 'fight') return;
  if (B.mode === 'stage') { B.enemies = []; B.list = []; endBattle(true); }
  else { B.enemies = []; B.list = []; B.waveLeft = {}; const to = B.wave + 10; while (B.clearedW < to) awardWave(B.clearedW + 1); B.wave = to; B.list = waveList(); }
}
$('#rnat').addEventListener('click', () => {
  const now = Date.now();
  natTaps = now - natTapT < 700 ? natTaps + 1 : 1; natTapT = now;
  if (natTaps >= 7) { natTaps = 0; if (S.admin) adminMenu(); else askAdmin(); }
});
$('#winbtn').onclick = instantWin;
if (new URLSearchParams(location.search).get('admin') === ADMIN_PW && S.lord) { S.admin = true; save(); }

/* ───────── 새 버전 확인 (홈 화면 앱 캐시 대비) ───────── */
let updShown = false;
async function checkUpdate(manual) {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    if (j.v && j.v !== VERSION) {
      if (!manual && (updShown || modalOpen)) return;
      updShown = true;
      showModal(`<h2>✨ 새 버전이 나왔어요</h2><p style="text-align:center">지금 버전 ${VERSION} → 새 버전 ${j.v}<br>진행 상황은 그대로 이어져요.</p>`,
        [{ t: '나중에' }, { t: '업데이트', main: true, f: () => reloadTo(j.v) }]);
    } else if (manual) showModal(`<h2>최신 버전이에요 ✓</h2><p style="text-align:center">버전 ${VERSION}</p>`, [{ t: '확인', main: true }]);
  } catch (e) { if (manual) showModal('<h2>확인 실패</h2><p>인터넷 연결을 확인해 주세요.</p>', [{ t: '확인', main: true }]); }
}
function reloadTo(v) { save(); location.replace(location.pathname + '?v=' + v + '&t=' + Date.now()); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && !B) checkUpdate(false); });

function skipTutorial() { S.tut = 4; S.auto = true; save(); closeModal(); goHome(); setTab('nara'); }

function boot() {
  closeModal(); B = null;
  if (!S.lord || S.tut === 0) { picked = null; showScreen('pick'); renderPick(); return; }
  if (S.tut === 1) { showScreen('pick'); renderPick(); story(); return; }
  showScreen('home'); setTab(S.tut === 3 ? 'nara' : S.tut === 2 ? 'war' : 'nara');
}
setupBattleInput();
boot();
setTimeout(() => checkUpdate(false), 1500);
accrue();
requestAnimationFrame(frame);
