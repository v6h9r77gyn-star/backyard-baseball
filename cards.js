/* 동네 뒷마당 야구 — 선수 카드 200장 · 보관함 · 랜덤팩
 * ------------------------------------------------------------------
 * 이 파일은 게임 본편(index.html) 뒤에 붙어서 세 가지를 맡는다.
 *   1) 200장 카드 데이터 + 시작 기본 13명
 *   2) 보관함/카드 뽑기 화면, 보유 카드만 라인업에 배치
 *   3) 배치한 카드를 실제 게임 엔진(bat/pow/spd/fld/vel/ctl/brk, 투구폼·타석)에 매핑
 * 보유 카드·팩·라인업은 localStorage('byb.cardstate.v1')에 남기고,
 * 계정 로그인 시 index.html 하단 계정 층이 player_saves(stats/lineup)로 올린다.
 */
(function () {
  'use strict';

  var doc = document;
  var W = window;

  /* ============================================================
     1. 카드 원본 데이터
     타자: [ID, 이름, 등급(G/S/B), 포지션, 타석(R/L/S), 파워, 정확, 주루]
     투수: [ID, 이름, 등급, 투구손(L/R), 투구폼(OV/TQ/SD/UN), 구속, 구위, 변화]
     ============================================================ */
  var BAT = [
["H001","Bobby Witt Jr.","G","SS","R",72,78,80],["H002","Shohei Ohtani","G","DH","L",80,76,72],["H003","Ronald Acuña Jr.","G","RF","R",74,74,80],["H004","José Ramírez","G","3B","S",72,76,72],
  ["H005","Elly De La Cruz","G","SS","S",72,66,80],["H006","Kyle Tucker","G","LF","L",74,76,66],["H007","Julio Rodríguez","G","CF","R",70,72,74],["H008","Fernando Tatis Jr.","G","RF","R",74,70,72],
  ["H009","Gunnar Henderson","G","3B","L",74,72,68],["H010","Mookie Betts","G","2B","R",70,76,66],["H011","Aaron Judge","G","RF","R",80,78,52],["H012","Francisco Lindor","G","SS","S",70,72,68],
  ["H013","Juan Soto","G","RF","L",74,80,50],["H014","Yordan Alvarez","G","DH","L",78,78,42],["H015","Freddie Freeman","G","1B","L",70,80,46],["H016","Corey Seager","G","SS","L",76,74,46],
  ["H017","Vladimir Guerrero Jr.","G","1B","R",74,76,40],["H018","Cal Raleigh","G","C","S",80,66,40],["H019","Corbin Carroll","S","CF","L",62,66,74],["H020","Trea Turner","S","SS","R",56,68,74],
  ["H021","Byron Buxton","S","CF","R",70,56,72],["H022","Mike Trout","S","RF","R",72,68,56],["H023","Jazz Chisholm Jr.","S","2B","L",66,56,72],["H024","Oneil Cruz","S","SS","L",70,52,72],
  ["H025","Bryce Harper","S","1B","L",70,68,54],["H026","Ketel Marte","S","2B","S",66,70,56],["H027","Michael Harris II","S","CF","L",62,62,68],["H028","Jackson Chourio","S","CF","R",64,60,66],
  ["H029","Jose Altuve","S","2B","R",56,68,60],["H030","Manny Machado","S","3B","R",70,64,50],["H031","Cody Bellinger","S","CF","L",62,62,60],["H032","Marcus Semien","S","2B","R",60,60,58],
  ["H033","Riley Greene","S","LF","L",66,60,52],["H034","Adolis García","S","RF","R",70,52,56],["H035","Wyatt Langford","S","RF","R",60,56,60],["H036","Rafael Devers","S","DH","L",70,64,42],
  ["H037","J.T. Realmuto","S","C","R",58,62,54],["H038","Alex Bregman","S","3B","R",60,66,48],["H039","Austin Riley","S","3B","R",70,60,44],["H040","Junior Caminero","S","3B","R",68,56,50],
  ["H041","Seiya Suzuki","S","LF","R",64,58,52],["H042","William Contreras","S","C","R",62,66,44],["H043","Pete Alonso","S","1B","R",70,60,42],["H044","Matt Olson","S","1B","L",68,62,42],
  ["H045","Matt Chapman","S","3B","R",64,54,54],["H046","Brandon Nimmo","S","LF","L",56,64,52],["H047","Bryan Reynolds","S","RF","S",58,62,52],["H048","Gleyber Torres","S","2B","R",58,62,50],
  ["H049","Willy Adames","S","SS","R",64,54,52],["H050","Steven Kwan","S","LF","L",40,70,60],["H051","Dansby Swanson","S","SS","R",56,56,56],["H052","Ian Happ","S","LF","S",60,60,48],
  ["H053","Kyle Schwarber","S","DH","L",72,56,40],["H054","Marcell Ozuna","S","DH","R",66,62,40],["H055","Brent Rooker","S","DH","R",68,56,44],["H056","Adley Rutschman","S","C","S",56,68,42],
  ["H057","Paul Goldschmidt","S","1B","R",56,64,46],["H058","Carlos Correa","S","SS","R",58,64,44],["H059","Salvador Perez","S","C","R",68,56,40],["H060","Giancarlo Stanton","S","DH","R",70,54,40],
  ["H061","Jarren Duran","B","LF","L",56,58,66],["H062","Luis Robert Jr.","B","CF","R",64,52,64],["H063","Randy Arozarena","B","LF","R",60,54,62],["H064","CJ Abrams","B","SS","L",52,56,66],
  ["H065","Ozzie Albies","B","2B","S",58,54,60],["H066","Zach Neto","B","SS","R",58,54,60],["H067","Pete Crow-Armstrong","B","CF","L",58,48,66],["H068","Brice Turang","B","2B","L",44,58,66],
  ["H069","Royce Lewis","B","3B","R",58,54,56],["H070","Nico Hoerner","B","2B","R",42,62,62],["H071","Andrés Giménez","B","2B","L",48,56,62],["H072","Bo Bichette","B","SS","R",52,64,50],
  ["H073","Daulton Varsho","B","CF","L",58,46,62],["H074","Cedric Mullins","B","CF","L",52,50,64],["H075","Brenton Doyle","B","CF","R",54,46,66],["H076","Josh Naylor","B","1B","L",56,60,48],
  ["H077","Anthony Volpe","B","SS","R",52,50,62],["H078","Teoscar Hernández","B","LF","R",62,52,50],["H079","Ceddanne Rafaela","B","CF","R",48,50,66],["H080","Will Smith","B","C","R",58,62,42],
  ["H081","Maikel Garcia","B","3B","R",42,58,62],["H082","Noelvi Marte","B","3B","R",52,54,56],["H083","Jeremy Peña","B","SS","R",50,56,56],["H084","Christian Yelich","B","LF","L",52,58,52],
  ["H085","Michael Busch","B","1B","L",58,56,46],["H086","Harrison Bader","B","CF","R",50,50,60],["H087","Lars Nootbaar","B","RF","L",52,54,54],["H088","Luis Arraez","B","2B","L",42,66,50],
  ["H089","Ezequiel Tovar","B","SS","R",52,50,56],["H090","Jung Hoo Lee","B","CF","L",40,64,54],["H091","Nick Castellanos","B","RF","R",56,56,46],["H092","Christian Walker","B","1B","R",60,54,42],
  ["H093","Jake Cronenworth","B","2B","L",52,54,50],["H094","Masyn Winn","B","SS","R",44,52,60],["H095","Lourdes Gurriel Jr.","B","LF","R",58,54,44],["H096","Shea Langeliers","B","C","R",60,52,42],
  ["H097","Willson Contreras","B","C","R",56,58,40],["H098","Austin Wells","B","C","L",58,54,42],["H099","Vinnie Pasquantino","B","1B","L",54,60,40],["H100","Jeff McNeil","B","2B","L",42,60,52],
  ["H101","Ryan McMahon","B","3B","L",56,50,48],["H102","Josh Jung","B","3B","R",58,52,44],["H103","Anthony Santander","B","RF","S",62,50,42],["H104","Jesús Sánchez","B","RF","L",58,48,48],
  ["H105","Sean Murphy","B","C","R",58,54,40],["H106","Spencer Torkelson","B","1B","R",60,50,42],["H107","Brendan Donovan","B","2B","L",44,60,48],["H108","Michael Conforto","B","LF","L",56,52,44],
  ["H109","Joc Pederson","B","DH","L",58,52,42],["H110","Jorge Soler","B","DH","R",60,52,40],["H111","Logan O'Hoppe","B","C","R",58,52,40],["H112","Triston Casas","B","1B","L",58,52,40],
  ["H113","Isaac Paredes","B","3B","R",58,52,40],["H114","Eugenio Suárez","B","3B","R",60,48,42],["H115","Mike Yastrzemski","B","RF","L",54,50,46],["H116","Mickey Moniak","B","RF","L",50,48,52],
  ["H117","Alejandro Kirk","B","C","R",48,60,40],["H118","Rhys Hoskins","B","1B","R",58,50,40],["H119","Nathaniel Lowe","B","1B","L",48,58,40],["H120","Justin Turner","B","DH","R",48,58,40]
  ];
  var PIT = [
["P001","Tarik Skubal","G","L","TQ",76,80,76],["P002","Edwin Díaz","G","R","TQ",76,78,76],["P003","Paul Skenes","G","R","OV",80,78,70],["P004","Jacob deGrom","G","R","OV",80,76,72],
  ["P005","Garrett Crochet","G","L","TQ",80,76,68],["P006","Zack Wheeler","G","R","OV",72,78,74],["P007","Chris Sale","G","L","SD",66,78,80],["P008","Yoshinobu Yamamoto","G","R","OV",68,74,80],
  ["P009","Spencer Strider","G","R","OV",80,76,66],["P010","Corbin Burnes","G","R","TQ",72,74,76],["P011","Gerrit Cole","G","R","OV",74,74,70],["P012","Logan Webb","G","R","TQ",62,74,80],
  ["P013","Roki Sasaki","S","R","OV",74,64,68],["P014","Mason Miller","S","R","OV",74,68,62],["P015","Dylan Cease","S","R","OV",70,64,68],["P016","Kodai Senga","S","R","OV",66,64,72],
  ["P017","Blake Snell","S","L","TQ",64,68,68],["P018","Tyler Glasnow","S","R","TQ",70,64,66],["P019","Cole Ragans","S","L","TQ",68,64,66],["P020","Jhoan Duran","S","R","OV",74,62,62],
  ["P021","Andrés Muñoz","S","R","TQ",70,62,66],["P022","Hunter Greene","S","R","OV",74,64,58],["P023","Ryan Helsley","S","R","OV",74,62,60],["P024","Max Fried","S","L","TQ",60,66,68],
  ["P025","George Kirby","S","R","OV",66,66,62],["P026","Hunter Brown","S","R","OV",66,62,66],["P027","Framber Valdez","S","L","TQ",58,64,70],["P028","Aaron Nola","S","R","TQ",60,62,70],
  ["P029","Freddy Peralta","S","R","TQ",66,62,64],["P030","Bryan Woo","S","R","OV",66,62,62],["P031","Zac Gallen","S","R","OV",62,62,66],["P032","Josh Hader","S","L","TQ",66,62,62],
  ["P033","Devin Williams","S","R","TQ",58,60,70],["P034","Nathan Eovaldi","S","R","OV",64,62,62],["P035","Jesús Luzardo","S","L","TQ",66,60,62],["P036","MacKenzie Gore","S","L","TQ",66,60,60],
  ["P037","Sonny Gray","S","R","TQ",56,60,66],["P038","Joe Ryan","S","R","TQ",60,60,60],["P039","Shota Imanaga","S","L","TQ",54,60,64],["P040","Tyler Rogers","S","R","UN",44,56,70],
  ["P041","Sandy Alcantara","B","R","OV",66,62,60],["P042","Shane McClanahan","B","L","TQ",64,62,60],["P043","Pablo López","B","R","OV",60,60,62],["P044","Luis Castillo","B","R","TQ",62,60,60],
  ["P045","Kevin Gausman","B","R","OV",56,58,66],["P046","Michael King","B","R","OV",58,58,62],["P047","Max Scherzer","B","R","OV",56,58,60],["P048","Yu Darvish","B","R","OV",54,58,62],
  ["P049","Jared Jones","B","R","OV",64,56,54],["P050","Jack Flaherty","B","R","OV",56,56,60],["P051","Gavin Williams","B","R","OV",60,56,56],["P052","Grayson Rodriguez","B","R","OV",60,56,56],
  ["P053","Justin Verlander","B","R","OV",54,58,58],["P054","Cristopher Sánchez","B","L","TQ",52,56,62],["P055","Tanner Bibee","B","R","OV",54,56,58],["P056","Brandon Woodruff","B","R","OV",56,56,56],
  ["P057","Reid Detmers","B","L","TQ",52,54,60],["P058","Mitch Keller","B","R","OV",56,54,56],["P059","Raisel Iglesias","B","R","TQ",56,54,56],["P060","Seth Lugo","B","R","OV",50,54,60],
  ["P061","Brayan Bello","B","R","TQ",56,52,56],["P062","Spencer Schwellenbach","B","R","OV",56,54,54],["P063","Taj Bradley","B","R","TQ",58,54,52],["P064","Bailey Ober","B","R","OV",52,54,56],
  ["P065","Ranger Suárez","B","L","TQ",46,56,60],["P066","Kris Bubic","B","L","OV",52,54,56],["P067","Clarke Schmidt","B","R","TQ",54,52,56],["P068","Jonathan Loáisiga","B","R","SD",56,52,54],
  ["P069","Joe Kelly","B","R","SD",56,52,54],["P070","Lucas Giolito","B","R","OV",52,52,54],["P071","Merrill Kelly","B","R","TQ",46,52,58],["P072","Jordan Montgomery","B","L","TQ",46,52,56],
  ["P073","Adam Ottavino","B","R","SD",46,50,56],["P074","Scott Alexander","B","L","SD",44,48,56],["P075","Kyle Hendricks","B","R","TQ",40,48,58],["P076","Danny Coulombe","B","L","SD",44,48,54],
  ["P077","Ryan Thompson","B","R","UN",42,46,58],["P078","Hoby Milner","B","L","UN",42,46,56],["P079","Tim Hill","B","L","UN",40,44,58],["P080","Brent Suter","B","L","SD",42,46,52]
  ];

  /* 시작 기본 13명 — 브론즈(40~50대). 앞 9명이 타자, 뒤 4명이 투구폼 4종 투수 */
  var BASE_BAT = [
    ['B001', '뭉치', 'CF', 'R', 46, 52, 58, { ht: 1.00, build: 'slim', hairStyle: 'spike', capBack: true, hair: '#2b1b12', skin: '#f0c39a' }],
    ['B002', '탄탄', '2B', 'R', 44, 56, 50, { ht: 0.93, build: 'slim', hairStyle: 'bowl', glasses: true, hair: '#151210', skin: '#c98a58' }],
    ['B003', '빅보', '1B', 'R', 58, 44, 40, { ht: 1.14, build: 'big', hairStyle: 'buzz', hair: '#6b3f1c', skin: '#f6d0a6' }],
    ['B004', '깜찍', 'SS', 'L', 42, 54, 52, { ht: 0.96, build: 'slim', hairStyle: 'pony', hair: '#241a12', skin: '#c98a58' }],
    ['B005', '뚱이', 'C', 'R', 52, 46, 42, { ht: 1.06, build: 'big', hairStyle: 'curly', hair: '#33231a', skin: '#f0c39a' }],
    ['B006', '철봉', '3B', 'L', 48, 50, 46, { ht: 1.09, build: 'mid', hairStyle: 'flat', hair: '#151210', skin: '#a86a3f' }],
    ['B007', '콩콩', 'LF', 'R', 40, 48, 60, { ht: 0.89, build: 'slim', hairStyle: 'spike', hair: '#5a3a1e', skin: '#f6d0a6' }],
    ['B008', '순돌', 'RF', 'R', 44, 52, 48, { ht: 1.01, build: 'mid', hairStyle: 'bowl', capBack: true, hair: '#c8a06a', skin: '#f0c39a' }],
    ['B009', '참새', 'SS', 'R', 46, 50, 50, { ht: 0.94, build: 'slim', hairStyle: 'bowl', hair: '#33231a', skin: '#e3a877' }]
  ];
  var BASE_PIT = [
    ['B010', '바퀴', 'R', 'SD', 44, 50, 46, { ht: 0.92, build: 'slim', hairStyle: 'bowl', glasses: true, chair: true, hair: '#1e1710', skin: '#e3a877' }],
    ['B011', '노을', 'L', 'OV', 52, 48, 44, { ht: 1.02, build: 'mid', hairStyle: 'flat', hair: '#151210', skin: '#f0c39a' }],
    ['B012', '똘망', 'R', 'TQ', 46, 52, 48, { ht: 0.99, build: 'mid', hairStyle: 'spike', hair: '#5a3a1e', skin: '#c98a58' }],
    ['B013', '굴뚝', 'R', 'UN', 42, 50, 54, { ht: 1.05, build: 'big', hairStyle: 'buzz', hair: '#241a12', skin: '#a86a3f' }]
  ];

  /* ============================================================
     2. 카드 모델
     ============================================================ */
  var GRADE = {
    G: { nm: '골드', order: 3 },
    S: { nm: '실버', order: 2 },
    B: { nm: '브론즈', order: 1 }
  };
  var FORM_NAME = { OV: '오버핸드', TQ: '쓰리쿼터', SD: '사이드암', UN: '언더핸드' };
  var FORM_FULL = { OV: '오버', TQ: '쓰리쿼터', SD: '사이드', UN: '언더' };
  var FORM_ARM = { OV: 'over', TQ: 'three', SD: 'side', UN: 'under' };
  var BAT_NAME = { R: '우타', L: '좌타', S: '양타' };
  var HAND_NAME = { R: '우투', L: '좌투' };
  var POS_ORDER = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'P'];
  var FIELD_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];

  var CARDS = [];
  var BY_ID = {};

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function cl(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* 영문 풀네임 → 화면용 짧은 이름 (Ohtani, Witt Jr., De La Cruz …) */
  function shortName(full) {
    var parts = String(full).replace(/\s+/g, ' ').trim().split(' ');
    if (parts.length <= 1) return full;
    var head = parts.slice();
    if (/^(Jr\.|Sr\.|II|III|IV)$/.test(head[head.length - 1])) {
      head = head.slice(0, -1);
      var last = head.pop();
      var nm = last;
      while (head.length > 1 && /^(De|La|Le|Van|Von|Del|Della|Di|Da|St\.|Mac)$/i.test(head[head.length - 1])) {
        nm = head.pop() + ' ' + nm;
      }
      return nm + ' ' + parts[parts.length - 1];
    }
    var tail = head.pop();
    while (head.length > 1 && /^(De|La|Le|Van|Von|Del|Della|Di|Da|St\.|Mac)$/i.test(head[head.length - 1])) {
      tail = head.pop() + ' ' + tail;
    }
    return tail;
  }

  /* 수비력(투수는 구위 기반) — 원본 표에 없는 값이라 등급·포지션·주루로 만든다 */
  function fieldRating(grade, pos, spd) {
    var base = grade === 'G' ? 60 : grade === 'S' ? 52 : 44;
    var adj = { C: 8, SS: 6, CF: 4, '2B': 3, '3B': 2, RF: 0, LF: 0, '1B': -2, DH: -10, P: 0 };
    return Math.round(cl(base + (adj[pos] || 0) + ((spd || 50) - 50) * 0.15, 40, 99));
  }

  function mkBatter(row, isBase) {
    var c = {
      id: row[0], nm: row[1], g: row[2], pos: row[3], bat: row[4],
      pow: row[5], acc: row[6], spd: row[7], kind: 'bat', base: !!isBase
    };
    c.hand = c.bat;
    c.fld = fieldRating(c.g, c.pos, c.spd);
    c.short = shortName(c.nm);
    if (isBase) c.vis = row[8];
    return c;
  }
  function mkPitcher(row, isBase) {
    var c = {
      id: row[0], nm: row[1], g: row[2], pos: 'P', hand: row[3], form: row[4],
      velo: row[5], stuff: row[6], brk: row[7], kind: 'pit', base: !!isBase
    };
    c.fld = fieldRating(c.g, 'P', 50);
    c.short = shortName(c.nm);
    if (isBase) c.vis = row[8];
    return c;
  }

  BAT.forEach(function (r) { CARDS.push(mkBatter(r, false)); });
  PIT.forEach(function (r) { CARDS.push(mkPitcher(r, false)); });
  var BASE_CARDS = [];
  BASE_BAT.forEach(function (r) {
    var c = mkBatter([r[0], r[1], 'B', r[2], r[3], r[4], r[5], r[6]], false);
    c.base = true; c.vis = r[7];
    BASE_CARDS.push(c); CARDS.push(c);
  });
  BASE_PIT.forEach(function (r) {
    var c = mkPitcher([r[0], r[1], 'B', r[2], r[3], r[4], r[5], r[6]], false);
    c.base = true; c.vis = r[7];
    BASE_CARDS.push(c); CARDS.push(c);
  });
  CARDS.forEach(function (c) { BY_ID[c.id] = c; });

  var TOTAL = CARDS.length;
  var POOL = { G: [], S: [], B: [] };
  CARDS.forEach(function (c) { POOL[c.g].push(c); });

  function byId(id) { return BY_ID[id] || null; }
  function owned(id) { return state.owned[id] || 0; }
  function ownedCount() { return Object.keys(state.owned).filter(function (k) { return state.owned[k] > 0; }).length; }

  /* ---------- 카드 얼굴(아이 그림) — 200장 모두 고유하게 ---------- */
  var SKIN = ['#f6d0a6', '#f0c39a', '#e3a877', '#d29a63', '#c98a58', '#a86a3f', '#8a5432'];
  var HAIR = ['#2b1b12', '#151210', '#33231a', '#5a3a1e', '#6b3f1c', '#c8a06a', '#1e1710', '#241a12'];
  var HAIRS = ['flat', 'buzz', 'spike', 'bowl', 'curly', 'pony'];
  var WOOD = ['#dcae72', '#e8d5a8', '#b9834a', '#a9682f', '#c98a4e', '#8b5a2b', '#efe2c4'];
  var TAPE = ['#2f5fbf', '#d9452f', '#151210', '#f0e6c2', '#3d5a8c', '#c33a26'];

  function visualFor(c, salt) {
    if (c.vis) {
      return {
        ht: c.vis.ht, build: c.vis.build, hairStyle: c.vis.hairStyle, glasses: !!c.vis.glasses,
        capBack: !!c.vis.capBack, chair: !!c.vis.chair,
        cap: '#2f5fbf', hair: c.vis.hair, skin: c.vis.skin,
        tee: '#e8effb', jean: '#3d5a8c', sleeve: '#2f5fbf'
      };
    }
    var h = hash(c.id + (salt || ''));
    var tall = ({ C: 1.06, '1B': 1.11, '3B': 1.06, SS: 0.97, '2B': 0.96, LF: 1.00, CF: 1.00, RF: 1.01, DH: 1.03, P: 1.02 })[c.pos] || 1;
    var jitter = ((h % 11) - 5) / 100;
    var build = (c.pos === '1B' || c.pos === 'DH') ? ((h >>> 2) % 3 === 0 ? 'mid' : 'big')
      : (c.pos === 'SS' || c.pos === '2B' || c.pos === 'CF') ? ((h >>> 2) % 4 === 0 ? 'mid' : 'slim') : 'mid';
    return {
      ht: Math.round((tall + jitter) * 100) / 100,
      build: build,
      hairStyle: HAIRS[(h >>> 5) % HAIRS.length],
      glasses: (h >>> 9) % 9 === 0,
      capBack: (h >>> 12) % 5 === 0,
      chair: false,
      cap: '#2f5fbf',
      hair: HAIR[(h >>> 14) % HAIR.length],
      skin: SKIN[(h >>> 17) % SKIN.length],
      tee: '#e8effb', jean: '#3d5a8c', sleeve: '#2f5fbf'
    };
  }
  function visOf(c) {
    var v = visualFor(c);
    v.n = c.short;
    return v;
  }
  function batStyleFor(c) {
    var h = hash(c.id + 'bat');
    return {
      wood: WOOD[(h >>> 2) % WOOD.length],
      tape: TAPE[(h >>> 5) % TAPE.length],
      len: 0.86 + ((h >>> 8) % 30) / 100,
      thick: 0.90 + ((h >>> 11) % 22) / 100,
      handY: (((h >>> 14) % 9) - 4) / 100,
      wag: 0.006 + ((h >>> 17) % 5) / 100,
      wagRate: 1.2 + ((h >>> 19) % 24) / 10,
      lean: (((h >>> 21) % 8) - 4) / 100,
      spread: ((h >>> 23) % 4) / 100,
      crouch: 0.010 + ((h >>> 25) % 4) / 100,
      follow: (((h >>> 27) % 7) - 3) / 10,
      swingDur: 0.80 + ((h >>> 29) % 40) / 100
    };
  }

  /* ============================================================
     3. 보관함 상태 (보유 수량 · 팩 · 라인업)
     ============================================================ */
  var KEY = 'byb.cardstate.v1';
  var state = { owned: {}, packs: 0, lineup: null };
  var ready = false;
  var quiet = false;
  var onChange = null;

  function defaultLineup() {
    return {
      order: [
        { id: 'B001', pos: 'CF' }, { id: 'B002', pos: '2B' }, { id: 'B003', pos: '1B' },
        { id: 'B007', pos: 'LF' }, { id: 'B004', pos: 'SS' }, { id: 'B006', pos: '3B' },
        { id: 'B008', pos: 'RF' }, { id: 'B005', pos: 'C' }, { id: 'B010', pos: 'P' }
      ]
    };
  }
  function sanitizeOwned(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach(function (k) {
      var c = byId(k);
      var n = Math.round(+raw[k] || 0);
      if (c && n > 0) out[k] = Math.min(n, 999);
    });
    return out;
  }
  function sanitizeLineup(raw) {
    var src = raw && raw.order;
    if (!Array.isArray(src) || src.length !== 9) return null;
    var seen = {};
    var out = [];
    for (var i = 0; i < 9; i++) {
      var it = src[i] || {};
      var c = byId(it.id);
      if (!c) return null;
      var pos = it.pos;
      if (pos === 'P' ? c.kind !== 'pit' : (FIELD_POS.indexOf(pos) < 0 || c.kind !== 'bat')) return null;
      if (seen[pos]) return null;
      seen[pos] = 1;
      out.push({ id: c.id, pos: pos });
    }
    if (Object.keys(seen).length !== 9) return null;
    return { order: out };
  }
  function saveLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { }
  }
  function emit() { if (quiet) return; if (typeof onChange === 'function') { try { onChange(); } catch (e) { } } }

  function freshState() {
    state.owned = {};
    BASE_CARDS.forEach(function (c) { state.owned[c.id] = 1; });
    state.packs = 2;                    // 웰컴 랜덤팩 2개
    state.lineup = defaultLineup();
    state.welcome = 1;                  // 첫 방문에만 안내 토스트
    saveLocal();
  }
  function loadLocal() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
    if (!raw || typeof raw !== 'object') { freshState(); return; }
    state.owned = sanitizeOwned(raw.owned);
    state.packs = Math.max(0, Math.round(+raw.packs || 0));
    var lu = sanitizeLineup(raw.lineup);
    state.welcome = 0;
    if (!Object.keys(state.owned).length) { freshState(); return; }
    state.lineup = lu || defaultLineup();
    // 라인업에 미보유 카드가 있으면 기본으로 되돌린다
    state.lineup.order.forEach(function (s) { if (!state.owned[s.id]) state.lineup = defaultLineup(); });
    saveLocal();
  }

  /* ============================================================
     4. 카드 → 게임 엔진 매핑
     40~99 카드 스탯을 엔진의 1~5 등급으로 옮긴다.
     40 → 1.90, 60 → 2.95, 80 → 4.00, 99 → 5.00
     ============================================================ */
  function rat(v) {
    var n = cl(+v || 40, 40, 99);
    /* 40 → 1.90, 60 → 2.95, 80 → 4.00, 99 → 5.00 : 브론즈 기본팀도 옆집 꼬마들과 해볼 만하고,
       골드 카드는 확실히 다르게 느껴지는 폭 */
    return Math.round((1.9 + (n - 40) * 0.0525) * 100) / 100;
  }

  function playerOf(card, pos) {
    var v = visualFor(card);
    var p = {
      n: card.short, full: card.nm, cardId: card.id, grade: card.g, kind: card.kind,
      pos: pos, hand: card.hand || 'R', arm: card.form || 'three',
      ht: v.ht, build: v.build, hairStyle: v.hairStyle, glasses: !!v.glasses, capBack: !!v.capBack,
      chair: !!v.chair, cap: v.cap, hair: v.hair, skin: v.skin, tee: v.tee, jean: v.jean, sleeve: v.sleeve,
      cv: { pow: card.pow || 0, acc: card.acc || 0, spd: card.spd || 0, fld: card.fld || 0, velo: card.velo || 0, stuff: card.stuff || 0, brk: card.brk || 0 }
    };
    if (card.kind === 'pit') {
      p.bat = 1.30; p.pow = 1.15; p.spd = 1.50;
      p.fld = rat(card.stuff);
      p.vel = rat(card.velo); p.ctl = rat(card.stuff); p.brk = rat(card.brk);
      p.arm = FORM_ARM[card.form] || 'three';
      p.trait = FORM_FULL[card.form] + ' · ' + HAND_NAME[card.hand];
    } else {
      p.bat = rat(card.acc); p.pow = rat(card.pow); p.spd = rat(card.spd); p.fld = rat(card.fld);
      p.trait = card.pos + ' · ' + BAT_NAME[card.bat];
    }
    if (!BAT_STYLE[p.n]) BAT_STYLE[p.n] = batStyleFor(card);
    return p;
  }

  var benchPlayers = [];              // 자동 불펜 (라인업 밖 보유 투수 상위 3명)
  var teamNames = {};

  function uniqueName(p) {
    var n = p.n;
    if (!teamNames[n]) { teamNames[n] = 1; return n; }
    teamNames[n] += 1;
    return n + ' ' + teamNames[n];
  }

  function currentOrder() {
    var lu = state.lineup || defaultLineup();
    return lu.order.map(function (s) { return s; });
  }

  function buildBench(order) {
    var inLine = {};
    order.forEach(function (s) { inLine[s.id] = 1; });
    var pool = CARDS.filter(function (c) {
      return c.kind === 'pit' && owned(c.id) > 0 && !inLine[c.id];
    });
    pool.sort(function (a, b) {
      var qa = (a.velo + a.stuff + a.brk) * GRADE[a.g].order;
      var qb = (b.velo + b.stuff + b.brk) * GRADE[b.g].order;
      return qb - qa;
    });
    return pool.slice(0, 3).map(function (c) { return playerOf(c, 'P'); });
  }

  function applyTeam() {
    var order = currentOrder();
    var players = [];
    teamNames = {};
    order.forEach(function (s) {
      var c = byId(s.id);
      if (!c || !owned(c.id)) return;
      var p = playerOf(c, s.pos);
      p.n = uniqueName(p);
      players.push(p);
    });
    if (players.length !== 9) return false;
    MY_TEAM.players = players;
    benchPlayers = buildBench(order);
    benchPlayers.forEach(function (p) { p.n = uniqueName(p); });
    return true;
  }

  function refreshTeam() {
    applyTeam();
    try {
      if (!G.started) { applyPark(G.park); paintPark(); }
      else { buildFielders(); }
      buildActs(); rebuildLayers(); updateHud();
    } catch (e) { }
  }

  /* ============================================================
     5. 화면 조각
     ============================================================ */
  function el(id) { return doc.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  var toastTimer = 0;
  function ctoast(text) {
    var t = el('cardToast');
    if (!t) return;
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function gradeName(g) { return GRADE[g].nm; }
  function posLabel(c) { return c.kind === 'pit' ? ('투수 · ' + FORM_FULL[c.form]) : (c.pos + ' · ' + BAT_NAME[c.bat]); }
  function statsOf(c) {
    return c.kind === 'pit'
      ? [['구속', c.velo], ['구위', c.stuff], ['변화', c.brk], ['수비', c.fld]]
      : [['파워', c.pow], ['정확', c.acc], ['주루', c.spd], ['수비', c.fld]];
  }
  function miniStats(c) {
    var s = statsOf(c);
    return s.slice(0, 3).map(function (r) {
      return '<u>' + r[0].slice(0, 1) + '</u><b>' + r[1] + '</b>';
    }).join(' ');
  }

  /* ---------- 타이틀 카운터 ---------- */
  function updateCounters() {
    var c = el('collCnt'); if (c) c.textContent = ownedCount();
    var p = el('packCnt'); if (p) p.textContent = state.packs;
    var pb = el('packCnt');
    if (pb && pb.parentNode) pb.parentNode.classList.toggle('hot', state.packs > 0);
    var po = el('packOwn'); if (po) po.textContent = '보유 팩 ' + state.packs;
    var cs = el('collSum'); if (cs) cs.textContent = '보유 ' + ownedCount() + ' / ' + TOTAL;
  }

  /* ---------- 보관함 ---------- */
  var FILT = { own: 'all', grade: 'all', kind: 'all' };

  function renderColl() {
    var grid = el('collGrid');
    if (!grid) return;
    var list = CARDS.filter(function (c) {
      var o = owned(c.id);
      if (FILT.own === 'own' && !o) return false;
      if (FILT.own === 'lock' && o) return false;
      if (FILT.grade !== 'all' && c.g !== FILT.grade) return false;
      if (FILT.kind !== 'all' && c.kind !== FILT.kind) return false;
      return true;
    });
    list.sort(function (a, b) {
      var oa = owned(a.id) ? 0 : 1, ob = owned(b.id) ? 0 : 1;
      if (oa !== ob) return oa - ob;                 // 보유한 카드를 먼저
      if (a.g !== b.g) return GRADE[b.g].order - GRADE[a.g].order;
      if (a.kind !== b.kind) return a.kind === 'bat' ? -1 : 1;
      var pa = POS_ORDER.indexOf(a.pos), pb = POS_ORDER.indexOf(b.pos);
      if (pa !== pb) return pa - pb;
      return a.nm.localeCompare(b.nm);
    });
    if (!list.length) {
      grid.innerHTML = '<div class="rank-empty" style="grid-column:1/-1">조건에 맞는 카드가 없어요.</div>';
      return;
    }
    grid.innerHTML = list.map(function (c) {
      var o = owned(c.id);
      return '<button type="button" class="ctile g-' + c.g + (o ? '' : ' lock') + '" data-id="' + c.id + '">' +
        '<span class="cf">' + faceSVG(visOf(c)) + '</span>' +
        '<b>' + esc(c.short) + '</b>' +
        '<i>' + esc(posLabel(c)) + '</i>' +
        '<span class="cs">' + miniStats(c) + '</span>' +
        (o ? '<span class="cc">' + (o > 1 ? '×' + o : '보유') + '</span>' : '<span class="cl">🔒</span>') +
        '</button>';
    }).join('');
    updateCounters();
  }

  function openColl() {
    renderColl();
    el('collSheet').classList.add('show');
  }
  function closeColl() { el('collSheet').classList.remove('show'); }

  /* ---------- 카드 상세 ---------- */
  var openCardId = null;

  function openCard(id) {
    var c = byId(id);
    if (!c) return;
    openCardId = id;
    var o = owned(id);
    var st = statsOf(c).map(function (r) {
      return '<div class="cbar"><span>' + r[0] + '</span><i><s style="width:' + Math.round((r[1] - 40) / 59 * 100) + '%"></s></i><u>' + r[1] + '</u></div>';
    }).join('');
    var body = el('cardBody');
    body.innerHTML =
      '<div class="cdet">' +
        '<div class="big">' + faceSVG(visOf(c)) + '</div>' +
        '<div class="nm">' + esc(c.short) + '</div>' +
        (c.nm !== c.short ? '<div class="en">' + esc(c.nm) + '</div>' : '<div class="en">' + esc(posLabel(c)) + '</div>') +
        '<div class="tags"><span class="tag g-' + c.g + '">' + gradeName(c.g) + '</span>' +
          '<span class="tag">' + esc(posLabel(c)) + '</span>' +
          (c.kind === 'pit' ? '<span class="tag">' + FORM_NAME[c.form] + ' · ' + HAND_NAME[c.hand] + '</span>' : '') +
        '</div>' +
        '<div class="bars">' + st + '</div>' +
        '<div class="own">' + (o ? ('보유 중 · 보관함 ' + (o > 1 ? '×' + o : '1장')) : '아직 획득하지 못한 카드') + '</div>' +
        '<div class="btnrow">' +
          (o ? '<button type="button" id="cardToLu">라인업에 넣기</button>'
             : '<button type="button" class="ghost" id="cardGoPack">카드 뽑기에서 만나기</button>') +
          '<button type="button" class="ghost" id="cardClose2">닫기</button>' +
        '</div>' +
      '</div>';
    el('cardTitle').textContent = o ? '선수 카드' : '미획득 카드';
    var toLu = el('cardToLu');
    if (toLu) toLu.addEventListener('click', function () { goLineupFor(c); });
    var gp = el('cardGoPack');
    if (gp) gp.addEventListener('click', function () { closeCard(); closeColl(); openPacks(); });
    var cl2 = el('cardClose2');
    if (cl2) cl2.addEventListener('click', closeCard);
    el('cardSheet').classList.add('show');
  }
  function closeCard() { el('cardSheet').classList.remove('show'); }

  /* ---------- 라인업 ---------- */
  var L2 = { order: [], slot: -1, readOnly: false, pick: -1 };

  function openLineup2(readOnly) {
    if (!ready) return;
    L2.readOnly = !!readOnly;
    L2.order = currentOrder().map(function (s) { return { id: s.id, pos: s.pos }; });
    L2.slot = -1;
    var box = el('lineup');
    if (box) box.classList.add('show');
    var sub = el('luSub');
    if (sub) sub.textContent = L2.readOnly
      ? '경기 중에는 보기만 됩니다 · 타순은 경기 전에 정합니다'
      : '선수를 눌러 보유 카드로 바꾸고, ▲▼로 타순을 정하세요';
    var done = el('luDone'); if (done) done.style.display = L2.readOnly ? 'none' : '';
    var rst = el('luReset'); if (rst) rst.style.display = L2.readOnly ? 'none' : '';
    var hint = el('luHint');
    if (hint) hint.textContent = L2.readOnly
      ? '경기 중에는 보기만 됩니다 · 아래 벤치로 대타·수비 교체'
      : '보관함에 있는 카드만 배치할 수 있습니다 · 미획득 선수는 잠겨 있어요';
    renderLineup2();
    /* 경기 전 로스터 관리은 카드 라인업이 맡는다 — 벤치 띠는 경기 중에만 보인다 */
    var lb = el('luBench');
    if (lb) lb.style.display = L2.readOnly ? '' : 'none';
  }

  function rowHTML(it, i) {
    var c = byId(it.id);
    var v = c ? visOf(c) : { n: '-' };
    /* 경기 중에는 대타·수비 교체로 바뀐 실제 타자를 그대로 보여 준다 */
    var live = (typeof G !== 'undefined' && G.started && MY_TEAM.players[i]) ? MY_TEAM.players[i].n : '';
    var who = live || (c ? c.short : '—');
    var st = c ? statsOf(c).slice(0, 4).map(function (r) { return '<span>' + r[0].slice(0, 1) + ' <b>' + r[1] + '</b></span>'; }).join('') : '';
    return '<div class="lu-row' + (L2.slot === i ? ' sel' : '') + '">' +
      '<div class="lu-mv"><button type="button" data-mv="-1"' + (L2.readOnly || i === 0 ? ' disabled' : '') + '>▲</button>' +
      '<button type="button" data-mv="1"' + (L2.readOnly || i === 8 ? ' disabled' : '') + '>▼</button></div>' +
      '<span class="lu-no">' + (i + 1) + '</span>' +
      '<button type="button" class="lu-pos' + (L2.slot === i ? ' pick' : '') + '" data-posrow="' + i + '">' + it.pos + '</button>' +
      '<button type="button" class="lu-who" data-who="' + i + '">' +
        '<span class="f">' + (c ? faceSVG(v) : '') + '</span>' +
        '<span class="t"><b>' + esc(who) + '</b><i>' + (c ? esc(c.nm !== c.short ? c.nm : posLabel(c)) : '') + '</i></span>' +
      '</button>' +
      '<div class="lu-st">' + st + '</div>' +
    '</div>';
  }

  /* 미니앱의 벤치 3명 띠 — 경기 중 대타·수비 교체 버튼을 그린다 */
  function syncBenchStrip() {
    if (typeof renderBenchStrip !== 'function' || typeof LU === 'undefined') return;
    LU.readOnly = L2.readOnly;
    LU.bench = MY_TEAM.bench.slice();
    LU.draft = MY_TEAM.players.map(function (p) { return { p: p, pos: p.pos }; });
    LU.bsel = -1;
    renderBenchStrip();
  }

  function renderLineup2() {
    var box = el('luList');
    if (!box) return;
    var html = L2.order.map(rowHTML).join('');
    html += '<div class="lu-sec"><b>불펜</b><span>라인업 밖 보유 투수 중 구위가 좋은 3명이 자동으로 대기합니다</span></div>';
    if (!benchPlayers.length) {
      html += '<div class="lu-sec" style="padding-left:5px">불펜 투수가 없어요 · 카드 뽑기로 투수를 모아 보세요</div>';
    }
    benchPlayers.forEach(function (p) {
      html += '<div class="lu-row bench">' +
        '<div class="lu-mv"><span class="badge">불펜</span></div>' +
        '<span class="lu-no">–</span>' +
        '<span class="lu-pos">P</span>' +
        '<div class="lu-who"><span class="f">' + faceSVG(p) + '</span>' +
          '<span class="t"><b>' + esc(p.n) + '</b><i>' + esc(p.trait || '') + '</i></span></div>' +
        '<div class="lu-st"><span>구 <b>' + (p.cv.velo || '-') + '</b></span><span>위 <b>' + (p.cv.stuff || '-') + '</b></span>' +
          '<span>변 <b>' + (p.cv.brk || '-') + '</b></span><span>수 <b>' + (p.cv.fld || '-') + '</b></span></div>' +
      '</div>';
    });
    box.innerHTML = html;
    bindLuRows(box);
    renderLuMap();
    syncBenchStrip();
  }

  function bindLuRows(box) {
    Array.prototype.forEach.call(box.querySelectorAll('[data-mv]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) return;
        var row = b.closest('.lu-row');
        var all = Array.prototype.slice.call(box.querySelectorAll('.lu-row:not(.bench)'));
        var i = all.indexOf(row);
        var j = i + parseInt(b.getAttribute('data-mv'), 10);
        if (i < 0 || j < 0 || j > 8) return;
        var t = L2.order[i]; L2.order[i] = L2.order[j]; L2.order[j] = t;
        L2.slot = j;
        renderLineup2();
        try { beep('catch'); } catch (e) { }
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-who]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) { ctoast('경기 중에는 라인업을 바꿀 수 없어요'); return; }
        var i = parseInt(b.getAttribute('data-who'), 10);
        L2.slot = i;
        openPick(i);
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-posrow]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) return;
        openPosMenu(parseInt(b.getAttribute('data-posrow'), 10));
      });
    });
  }

  function renderLuMap() {
    var box = el('luMap');
    if (!box) return;
    var SPOT = { LF: [12, 34], CF: [50, 20], RF: [88, 34], '3B': [30, 66], SS: [43, 57], '2B': [57, 57], '1B': [70, 66], P: [50, 72], C: [50, 87] };
    var s = '<svg viewBox="0 0 100 100" preserveAspectRatio="none">' +
      '<path d="M50 92 L71 69 L50 52 L29 69 Z" fill="rgba(255,255,255,.10)" stroke="rgba(255,255,255,.55)" stroke-width="0.7"/>' +
      '<path d="M50 92 L50 69" stroke="rgba(255,255,255,.20)" stroke-width="0.6"/>' +
      '<circle cx="50" cy="92" r="1.6" fill="#fff8e3"/>' +
      '<circle cx="50" cy="70" r="2.0" fill="rgba(190,150,100,.65)"/></svg>';
    L2.order.forEach(function (it) {
      var q = SPOT[it.pos];
      var c = byId(it.id);
      if (!q || !c) return;
      s += '<div class="lu-chip' + (it.pos === 'P' ? ' pit' : it.pos === 'C' ? ' arm' : '') + '" style="left:' + q[0] + '%;top:' + q[1] + '%">' +
        '<i>' + it.pos + '</i><b>' + esc(c.short) + '</b></div>';
    });
    box.innerHTML = s;
  }

  /* 포지션 바꾸기 */
  function openPosMenu(i) {
    closePosMenu();
    var it = L2.order[i];
    var c = byId(it.id);
    var isPit = c && c.kind === 'pit';
    var menu = doc.createElement('div');
    menu.className = 'posmenu';
    menu.id = 'posMenu';
    var btns = (isPit ? ['P'] : FIELD_POS).map(function (p) {
      var taken = L2.order.some(function (s, k) { return k !== i && s.pos === p; });
      return '<button type="button" data-p="' + p + '"' + (p === it.pos ? ' class="on"' : '') + '>' + p + (taken ? '<i>↔</i>' : '') + '</button>';
    }).join('');
    menu.innerHTML = '<div class="pm-hd">' + (c ? esc(c.short) : '') + ' 포지션</div><div class="pm-row">' + btns + '</div>' +
      '<button type="button" class="pm-x" data-x="1">취소</button>';
    el('lineup').appendChild(menu);
    menu.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      if (b.getAttribute('data-x')) { closePosMenu(); return; }
      var p = b.getAttribute('data-p');
      if (!p) return;
      var other = -1;
      L2.order.forEach(function (s, k) { if (k !== i && s.pos === p) other = k; });
      if (other >= 0) { L2.order[other].pos = it.pos; }
      it.pos = p;
      L2.slot = i;
      closePosMenu();
      renderLineup2();
      try { beep('catch'); } catch (e) { }
    });
  }
  function closePosMenu() {
    var m = el('posMenu');
    if (m && m.parentNode) m.parentNode.removeChild(m);
  }

  /* 선수 선택 시트 */
  function openPick(slotIdx) {
    L2.pick = slotIdx;
    var pos = L2.order[slotIdx] ? L2.order[slotIdx].pos : 'CF';
    var wantPit = pos === 'P';
    var list = CARDS.filter(function (c) { return c.kind === (wantPit ? 'pit' : 'bat') && owned(c.id) > 0; });
    list.sort(function (a, b) {
      var an = a.pos === pos ? 0 : 1, bn = b.pos === pos ? 0 : 1;
      if (an !== bn) return an - bn;
      if (a.g !== b.g) return GRADE[b.g].order - GRADE[a.g].order;
      return a.nm.localeCompare(b.nm);
    });
    var curId = L2.order[slotIdx] ? L2.order[slotIdx].id : '';
    var html = list.map(function (c) {
      var inSlot = L2.order.findIndex(function (s) { return s.id === c.id; });
      var cur = c.id === curId;
      return '<button type="button" class="pick-row g-' + c.g + (cur ? ' cur' : '') + (inSlot >= 0 && !cur ? ' used' : '') + '" data-pick="' + c.id + '">' +
        '<span class="f">' + faceSVG(visOf(c)) + '</span>' +
        '<span class="t"><b>' + esc(c.short) + '</b><i>' + esc(c.nm) + ' · ' + esc(posLabel(c)) + '</i></span>' +
        '<span class="st">' + miniStats(c) + (cur ? '<em>지금 배치</em>' : inSlot >= 0 ? '<em>다른 타순</em>' : '<em>보유</em>') + '</span>' +
      '</button>';
    }).join('');
    el('pickTitle').textContent = pos + ' 자리 선수';
    el('pickSub').textContent = '보유 ' + list.length + '명 · 미획득 선수는 나오지 않아요';
    el('pickList').innerHTML = html || '<div class="rank-empty">이 자리에 넣을 보유 선수가 없어요.<br>카드 뽑기로 선수를 모아 보세요.</div>';
    el('pickSheet').classList.add('show');
    Array.prototype.forEach.call(el('pickList').querySelectorAll('[data-pick]'), function (b) {
      b.addEventListener('click', function () {
        assignCard(slotIdx, b.getAttribute('data-pick'));
        closePick();
      });
    });
  }
  function closePick() { el('pickSheet').classList.remove('show'); }

  /* 보유 카드만 배치 — 미획득/타입 불일치는 거부 */
  function assignCard(slotIdx, id) {
    if (L2.readOnly) return false;
    var c = byId(id);
    if (!c || !owned(id)) { ctoast('아직 획득하지 못한 선수입니다'); return false; }
    if (slotIdx < 0 || slotIdx > 8) return false;
    var pos = L2.order[slotIdx].pos;
    if (pos === 'P' ? c.kind !== 'pit' : c.kind !== 'bat') { ctoast('이 자리에는 ' + (pos === 'P' ? '투수' : '타자') + ' 카드만 넣을 수 있어요'); return false; }
    var from = -1;
    L2.order.forEach(function (s, k) { if (s.id === id) from = k; });
    if (from >= 0 && from !== slotIdx) {
      L2.order[from].id = L2.order[slotIdx].id;      // 이미 배치된 카드는 서로 자리를 바꾼다
    }
    L2.order[slotIdx].id = id;
    L2.slot = slotIdx;
    renderLineup2();
    try { beep('catch'); } catch (e) { }
    return true;
  }

  function applyLineup2() {
    if (L2.readOnly) { closeLineup(); return; }
    var clean = sanitizeLineup({ order: L2.order });
    if (!clean) { ctoast('라인업을 다시 확인해 주세요'); return; }
    state.lineup = clean;
    saveLocal();
    emit();
    refreshTeam();
    closeLineup();
    G.idx.A = 0;
    var first = byId(state.lineup.order[0].id);
    var pit = byId(state.lineup.order[8].id);
    try {
      banner('라인업 적용', '1번 ' + (first ? first.short : '-') + ' · 선발 ' + (pit ? pit.short : '-'));
      beep('safe');
    } catch (e) { }
  }

  function resetLineup2() {
    L2.order = defaultLineup().order.map(function (s) { return { id: s.id, pos: s.pos }; });
    L2.slot = -1;
    renderLineup2();
    try { beep('catch'); } catch (e) { }
  }

  /* 보관함 상세 → 라인업: 그 선수의 원래 포지션 자리를 바로 열어 준다 */
  function goLineupFor(c) {
    closeCard(); closeColl();
    openLineup2(false);
    var idx = -1;
    if (c.kind === 'pit') {
      idx = L2.order.findIndex(function (s) { return s.pos === 'P'; });
    } else {
      idx = L2.order.findIndex(function (s) { return s.pos === c.pos; });
      if (idx < 0) idx = L2.order.findIndex(function (s) { return s.pos !== 'P'; });
    }
    if (idx < 0) idx = 0;
    L2.slot = idx;
    renderLineup2();
    openPick(idx);
  }

  /* ---------- 카드 뽑기 ---------- */
  var packBusy = false;

  function openPacks() {
    updateCounters();
    el('packRes').textContent = '';
    el('packRes').className = 'pack-res';
    el('packStage').innerHTML = '<div class="pack" id="packObj"><b>BACKYARD</b><span>PLAYER CARD</span></div>';
    el('packOpen').disabled = false;
    el('packOpen').textContent = state.packs > 0 ? '팩 열기' : '팩이 없어요';
    el('packSheet').classList.add('show');
  }

  function rollGrade() {
    var r = Math.random();
    if (r < 0.05) return 'G';
    if (r < 0.30) return 'S';
    return 'B';
  }

  function drawOne() {
    if (state.packs <= 0) return null;
    var grade = rollGrade();
    var pool = POOL[grade];
    var card = pool[Math.floor(Math.random() * pool.length)];
    state.packs -= 1;
    var before = owned(card.id);
    state.owned[card.id] = before + 1;
    saveLocal();
    emit();
    updateCounters();
    if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    return { card: card, dup: before > 0, count: before + 1 };
  }

  function openPackAnim() {
    if (packBusy) return;
    if (state.packs <= 0) {
      el('packRes').className = 'pack-res none';
      el('packRes').textContent = '보유한 팩이 없어요 · 경기 1판을 마치면 랜덤팩을 받습니다';
      return;
    }
    packBusy = true;
    el('packOpen').disabled = true;
    el('packRes').textContent = '';
    el('packRes').className = 'pack-res';
    var stage = el('packStage');
    stage.innerHTML = '<div class="pack" id="packObj"><b>BACKYARD</b><span>PLAYER CARD</span></div>';
    stage.classList.add('opening');
    setTimeout(function () {
      var res = drawOne();
      stage.classList.remove('opening');
      if (!res) { packBusy = false; el('packOpen').disabled = false; return; }
      var c = res.card;
      stage.innerHTML = '<div class="cardout g-' + c.g + '">' +
        '<div class="big">' + faceSVG(visOf(c)) + '</div>' +
        '<div class="nm">' + esc(c.short) + '</div>' +
        '<div class="sub">' + gradeName(c.g) + ' · ' + esc(posLabel(c)) + '</div>' +
        '<div class="st">' + miniStats(c) + ' · 수 <b>' + c.fld + '</b></div>' +
        '</div>';
      var r = el('packRes');
      r.className = 'pack-res' + (res.dup ? ' dup' : '');
      r.innerHTML = res.dup
        ? '<b>' + esc(c.short) + '</b> 중복 카드 · 보관함 ×' + res.count + '<br>이미 가진 선수라 수량만 늘었어요'
        : '<b>' + esc(c.short) + '</b> 새로 영입! <br>보관함에서 라인업에 넣어 보세요';
      try { beep(res.dup ? 'catch' : 'safe'); } catch (e) { }
      packBusy = false;
      el('packOpen').disabled = false;
      el('packOpen').textContent = state.packs > 0 ? '한 번 더' : '팩이 없어요';
      if (!res.dup && c.g === 'G') { try { banner('골드 카드!', c.nm); } catch (e) { } }
    }, 880);
  }

  /* ============================================================
     6. 게임 본편 연결
     ============================================================ */
  function hookGame() {
    /* 라인업 저장/불러오기는 카드 라인업이 대신한다 */
    var prevLineupSave = W.lineupSave;
    W.lineupSave = function () {
      if (ready) saveLocal();
      if (typeof prevLineupSave === 'function') { try { prevLineupSave.apply(this, arguments); } catch (e) { } }
      emit();
    };
    W.lineupLoad = function () { if (ready) applyTeam(); };
    W.openLineup = openLineup2;
    W.renderLineup = renderLineup2;
    W.renderLineupMap = renderLuMap;
    W.applyLineup = applyLineup2;
    W.resetLineup = resetLineup2;

    /* 경기 시작 때 kid 로스터로 되돌린 뒤, 카드 라인업이 있으면 다시 카드 선수로 채린다
       (미니앱의 resetRosters는 대타·수비 교체를 다음 경기로 넘기지 않기 위한 것) */
    var baseResetRosters = W.resetRosters;
    if (typeof baseResetRosters === 'function') {
      W.resetRosters = function () {
        var r = baseResetRosters.apply(this, arguments);
        if (ready) { try { applyTeam(); } catch (e) { } }
        return r;
      };
    }

    /* 경기 보상: 1판 = 랜덤팩 1개, 승리 시 +1 */
    var pendingRewardLine = '';
    var baseSaveRecord = W.saveRecord;
    W.saveRecord = function (win, tie) {
      var r = typeof baseSaveRecord === 'function' ? baseSaveRecord.apply(this, arguments) : undefined;
      if (!ready) return r;
      var n = 1 + (win ? 1 : 0);
      state.packs += n;
      saveLocal();
      emit();
      updateCounters();
      try {
        pendingRewardLine = '카드 보상 · 랜덤팩 +' + n + (win ? ' (승리 +1)' : '');
        ctoast('랜덤팩 +' + n + ' · 카드 뽑기에서 열어 보세요');
      } catch (e) { }
      return r;
    };
    /* saveRecord 가 결과 판보다 먼저 돌기 때문에, 판이 그려진 뒤에 보상 줄을 붙인다 */
    var baseShowOver = W.showOverPanel;
    if (typeof baseShowOver === 'function') {
      W.showOverPanel = function () {
        var r = baseShowOver.apply(this, arguments);
        try {
          if (pendingRewardLine) {
            var ol = el('overLines');
            if (ol && !ol.querySelector('.cardrw')) {
              var s = doc.createElement('span');
              s.className = 'cardrw';
              s.textContent = pendingRewardLine;
              ol.appendChild(s);
            }
            pendingRewardLine = '';
          }
        } catch (e) { }
        return r;
      };
    }

    /* 불펜: 라인업 밖 보유 투수 3명을 목록 맨 위에 추가 */
    var baseBullpen = W.openBullpen;
    W.openBullpen = function () {
      var r = typeof baseBullpen === 'function' ? baseBullpen.apply(this, arguments) : undefined;
      if (!ready) return r;
      var list = el('bpList');
      if (!list || !benchPlayers.length) return r;
      var head = doc.createElement('div');
      head.className = 'bp-sec';
      head.textContent = '불펜 · 보유 투수';
      list.insertBefore(head, list.firstChild);
      benchPlayers.slice().forEach(function (p) {
        var card = byId(p.cardId);
        var ps = null;
        try { ps = pstatOf(p); } catch (e) { }
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'bp-row';
        b.innerHTML = '<span class="bp-f">' + faceSVG(p) + '</span>' +
          '<span class="bp-n"><b>' + esc(p.n) + '</b><i>P · ' + esc(p.trait || '') +
          ' · 구속 ' + (p.cv.velo || '-') + ' · 구위 ' + (p.cv.stuff || '-') + '</i>' +
          '<span class="sta"><u style="width:' + Math.max(6, Math.round(ps ? ps.stam : 100)) + '%"></u></span></span>' +
          '<span class="bp-r"><b>' + Math.round(ps ? ps.stam : 100) + '%</b>' + (ps ? ps.pitches : 0) + '구</span>';
        b.addEventListener('click', function () { bringInPitcher(p.cardId); });
        list.insertBefore(b, head.nextSibling);
      });
      return r;
    };
  }

  function bringInPitcher(cardId) {
    if (!G.started || G.over || P.active) return false;
    if (G.off !== 'B') { ctoast('수비 중에만 투수를 바꿀 수 있어요'); return false; }
    var cur = G.pitcher;
    var who = null;
    benchPlayers.forEach(function (p) { if (p.cardId === cardId) who = p; });
    if (!cur || !who || cur.cardId === cardId) { closeBullpen(); return false; }
    var slot = MY_TEAM.players.indexOf(cur);
    if (slot < 0) return false;
    var oldName = cur.n;
    MY_TEAM.players[slot] = who;
    who.pos = 'P';
    cur.pos = 'P';
    var entry = state.lineup.order[slot];
    if (entry) entry.id = who.cardId;
    saveLocal(); emit(); updateCounters();
    benchPlayers = benchPlayers.filter(function (p) { return p.cardId !== cardId; });
    benchPlayers.push(playerOf(byId(cur.cardId), 'P'));
    benchPlayers.forEach(function (p) { if (p === benchPlayers[benchPlayers.length - 1]) p.n = cur.n; });
    G.pspec[other(G.off)] = [];
    G.armSpec = null;
    buildFielders();
    try { pstatOf(who).entered = true; } catch (e) { }
    try { PSWAPS[G.off] = (PSWAPS[G.off] || 0) + 1; } catch (e) { }
    try {
      banner('투수 교체', oldName + ' → ' + who.n + ' · ' + (who.trait || ''));
      beep('mitt');
    } catch (e) { }
    updateHud();
    closeBullpen();
    return true;
  }

  /* ============================================================
     7. 계정(클라우드) 연결용 API
     ============================================================ */
  /* player_saves.lineup jsonb 한 칸에 라인업과 보유 카드를 함께 싣는다.
     (stats 는 랭킹 뷰에 공개되므로 카드 정보는 공개되지 않는 lineup 쪽에 둔다) */
  function cloudLineup() {
    return {
      cardLineup: { order: state.lineup.order.map(function (s) { return { id: s.id, pos: s.pos }; }) },
      cards: { ownedCards: state.owned, packs: state.packs, v: 1 }
    };
  }
  function cloudStats() { return { ownedCards: state.owned, packs: state.packs }; }
  function applyCloud(lu) {
    if (!lu || typeof lu !== 'object') return false;
    var c = lu.cards || lu;                        /* 예전 형태(stats.ownedCards)도 받아 준다 */
    if (!c || !c.ownedCards || typeof c.ownedCards !== 'object') return false;
    var own = sanitizeOwned(c.ownedCards);
    if (!Object.keys(own).length) return false;
    quiet = true;
    state.owned = own;
    state.packs = Math.max(0, Math.round(+c.packs || 0));
    var line = lu.cardLineup ? sanitizeLineup(lu.cardLineup) : null;
    state.lineup = line || defaultLineup();
    state.lineup.order.forEach(function (s) { if (!state.owned[s.id]) state.lineup = defaultLineup(); });
    saveLocal();
    refreshTeam();
    if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    updateCounters();
    quiet = false;
    return true;
  }

  /* ============================================================
     8. 이벤트 · 시작
     ============================================================ */
  function bind() {
    var collBtn = el('collBtn');
    if (collBtn) collBtn.addEventListener('click', openColl);
    var packBtn = el('packBtn');
    if (packBtn) packBtn.addEventListener('click', openPacks);
    var collX = el('collX'); if (collX) collX.addEventListener('click', closeColl);
    var cardX = el('cardX'); if (cardX) cardX.addEventListener('click', closeCard);
    var packX = el('packX'); if (packX) packX.addEventListener('click', function () { el('packSheet').classList.remove('show'); });
    var pickX = el('pickX'); if (pickX) pickX.addEventListener('click', closePick);
    var pOpen = el('packOpen'); if (pOpen) pOpen.addEventListener('click', openPackAnim);
    var pToColl = el('packToColl');
    if (pToColl) pToColl.addEventListener('click', function () { el('packSheet').classList.remove('show'); openColl(); });

    var grid = el('collGrid');
    if (grid) grid.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-id]') : null;
      if (b) openCard(b.getAttribute('data-id'));
    });
    var filters = el('collFilters');
    if (filters) filters.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button[data-v]') : null;
      if (!b) return;
      var grp = b.parentNode.getAttribute('data-grp');
      FILT[grp] = b.getAttribute('data-v');
      Array.prototype.forEach.call(b.parentNode.querySelectorAll('button'), function (x) {
        x.classList.toggle('on', x === b);
      });
      renderColl();
      try { beep('catch'); } catch (e) { }
    });

    var luDone = el('luDone');
    if (luDone) {
      var clone = luDone.cloneNode(true);
      luDone.parentNode.replaceChild(clone, luDone);
      clone.addEventListener('click', applyLineup2);
    }
    var luReset = el('luReset');
    if (luReset) {
      var c2 = luReset.cloneNode(true);
      luReset.parentNode.replaceChild(c2, luReset);
      c2.addEventListener('click', resetLineup2);
    }
    doc.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (el('pickSheet') && el('pickSheet').classList.contains('show')) { closePick(); return; }
      if (el('cardSheet') && el('cardSheet').classList.contains('show')) { closeCard(); return; }
      if (el('collSheet') && el('collSheet').classList.contains('show')) { closeColl(); return; }
      if (el('packSheet') && el('packSheet').classList.contains('show')) { el('packSheet').classList.remove('show'); return; }
      closePosMenu();
    });
  }

  function start() {
    loadLocal();
    applyTeam();
    ready = true;
    bind();
    hookGame();
    refreshTeam();
    updateCounters();
    var pc = el('packOwn'); if (pc) pc.textContent = '보유 팩 ' + state.packs;
    if (state.welcome) {
      state.welcome = 0;
      saveLocal();
      ctoast('웰컴 랜덤팩 ' + state.packs + '개 · 카드 뽑기에서 열어 보세요');
    }
  }

  W.CardGame = {
    cards: CARDS,
    total: TOTAL,
    state: state,
    playerOf: playerOf,
    owned: owned,
    ownedCount: ownedCount,
    assign: assignCard,
    draw: drawOne,
    applyCloud: applyCloud,
    cloudStats: cloudStats,
    cloudLineup: cloudLineup,
    cloudState: function () { return { ownedCards: state.owned, packs: state.packs }; },
    applyTeam: applyTeam,
    refresh: refreshTeam,
    openCollection: openColl,
    openPacks: openPacks,
    openLineup: openLineup2,
    bench: function () { return benchPlayers.map(function (p) { return p.cardId; }); },
    team: function () {
      return MY_TEAM.players.map(function (p) {
        return { n: p.n, cardId: p.cardId, pos: p.pos, grade: p.grade, bat: p.bat, pow: p.pow, spd: p.spd, fld: p.fld, vel: p.vel, ctl: p.ctl, brk: p.brk, hand: p.hand, arm: p.arm };
      });
    },
    lineup: function () { return { order: state.lineup.order.map(function (s) { return { id: s.id, pos: s.pos }; }) }; },
    cloudLineup: cloudLineup,
    setOnChange: function (fn) { onChange = fn; }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})();
