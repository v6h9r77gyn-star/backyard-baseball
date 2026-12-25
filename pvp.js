/* 동네 뒷마당 야구 — 실시간 3이닝 PvP 대전
 * ------------------------------------------------------------------
 *  · 접속 목록/신청/수락: Supabase Realtime Presence + Broadcast (테이블 DDL 없음)
 *  · 경기 동기화: 반이닝마다 '수비 팀' 클라이언트가 심판(호스트)이 된다.
 *      - 공격(타격) 측 : 투구 파라미터를 받아 같은 공을 보고 스윙 → 결과(타구 속도·발사각·
 *                        방향·스윙 종류 / 볼·스트라이크·파울)를 브로드캐스트. 주루 지시도 전송.
 *      - 수비(투구) 측 : 구종·코스 선택 → 투구(pitch_start), 물리/아웃/득점 판정 권한,
 *                        130ms 간격 + 핵심 이벤트마다 상태 브로드캐스트(스코어·아웃·주자·야수).
 *    공격 측은 자기 팀 공격 반이닝 동안 로컬 물리를 돌리지 않고 호스트의 상태를 그대로 그린다
 *    (지연·역할 분리). 수비 반이닝에는 호스트로서 CPU 타자 대신 상대 스윙 결과를 적용한다.
 *
 *  index.html 쪽 훅(전부 try/catch 로 감싸 게임이 멈추지 않게):
 *    blockAutoPitch / pitchGrace / mirrorWaits / mirrorFreeze / mirrorTick
 *    onPitch / afterSwing / takeContact / afterPlayStart / afterPlayEnd / afterHalfStart
 *    afterGameOver / forwardRun / forwardSteal / pauseCpuAi
 */
(function () {
  'use strict';

  var CHNAME = 'byb-duel-v1';
  var PITCH_WAIT_MS = 20000;      /* 상대 투구를 기다리는 한도 */
  var PITCH_GRACE = 0.85;         /* 스윙 패킷을 기다리는 여유(초) — 늦게 오는 스윙·타격을 받아 주려고 0.34 → 0.85 */
  var SNAP_EVERY = 0.17;          /* 상태 브로드캐스트 주기(초) — 0.24 에서 조금 촘촘히(공·야수 움직임 부드럽게) */
  var STATE_EXTRA = 1;            /* 상태 패킷 재전송 횟수 (4 → 2 통) */
  var PITCH_EXTRA = 1;            /* 투구 패킷 재전송 횟수 (3 → 2 통) */
  /* 수비가 구종·코스를 정한 뒤 실제 투구까지의 대기 (BUILD 2026-12-11.3 · 지시)
     "투구도 구종 정하고 바로 수비가 투구하지 말고 공격을 받아 1-3초 후에 투구하게 해" */
  var PDELAY_MIN = 1100, PDELAY_MAX = 2700;   /* ms — 1~3초 범위 안에서 매 투구 새로 뽑는다 */
  var CHAL_MS = 30000;            /* 대전 신청 유효 시간 */

  var sb = null, ch = null, chState = 'off', retryT = 0;
  var ME = { id: '', nick: '', ovr: 0, w: 0, l: 0, guest: true };
  var M = {
    active: false, matchId: '', oppId: '', oppNick: '', userTop: true, seq: 0,
    pending: null, asks: [], incoming: 0, over: false, lastTx: 0, lastRx: 0,
    waitT: 0, aborting: false, curSeq: 0, pi: 0, lastPi: 0, tx: {}, rx: {},
    halfT: 0, halfFrom: '', warned: 0, log: [], qSteal: [], watchT: 0,
    /* 투구 준비 신호(pitchprep) 상태 — 수비 측은 pvSeq/pvWait/pvSentAt,
       공격 측은 pvGotSeq/pvGotAt/pvGotWait 를 쓴다 (BUILD 2026-12-11.3) */
    pvSeq: 0, pvWait: 0, pvSentAt: 0, pvGotSeq: 0, pvGotAt: 0, pvGotWait: 0, mirEndAt: 0,
    /* 수락 직후 start 를 기다리는 창(window) — 상대가 그 사이 신청을 취소했는지 가린다 */
    await: null, awaitT: 0
  };
  var DEBUG = /(^|[?&])debug=1/.test(location.search);
  /* QA·현장 진단용 — 주고받은 패킷을 최근 60건만 남긴다 (?debug=1 에서만) */
  function plog(dir, m) {
    if (!DEBUG) return;
    try {
      M.log.push({ at: Math.round(nowMs() % 100000), d: dir, t: m.t, pi: m.pi, half: m.st ? (m.st.inn + (m.st.top ? '초' : '말')) : '',
        outs: m.st && m.st.outs, seq: m.seq, n: m.p ? 1 : 0 });
      if (M.log.length > 60) M.log.shift();
    } catch (e) { }
  }
  var RR = {};                    /* 미러 주자 캐시 */
  var SNAP_ACC = 0;
  /* 스냅샷 보간 — 호스트는 0.24초마다 위치를 보내는데, 그대로 대입하면 상대 화면의
     야수·공·주자가 0.24초마다 순간이동해 "버벅"인다. 받은 위치를 다음 스냅샷이 올 때까지
     프레임마다 이어 그려 60fps 로 움직이게 한다 (BUILD 2026-12-10.10). */
  var MIR = { t: 1, dur: 0.24, last: 0, f: {}, ball: null };
  var MIRW = 0;                   /* 마지막 스냅샷 시각 — 끊긴 미러를 스스로 닫는 데 쓴다 */

  /* ---------------- 역할 (지시 34/35 · BUILD 2026-12-10.14) ----------------
     공격 측(G.off 'A') = 플레이 정본. 상대 투구 신호를 받자마자 지연 없이 로컬에서
                          타구 비행·착지·진루를 확정하고, 장면(snap)과 결과(playend)를 보낸다.
     수비 측(G.off 'B') = 투구 정본(구종·코스·볼/스트라이크 판정). 타구 장면은 받아서 재생만 한다.
     (전에는 수비 측이 플레이를 굴리고 공격 측이 미러로 그렸다 — 2026-12-10.13 까지.) */
  function simMine() { try { return M.active && G.off === 'A'; } catch (e) { return false; } }
  function mirrorMine() { try { return M.active && G.off === 'B'; } catch (e) { return false; } }
  function idxOf(k) { try { return G.idx[k] | 0; } catch (e) { return 0; } }
  function batName() { try { return batterOf(G.off).n; } catch (e) { return ''; } }
  function lineOut() { try { return { A: (G.line.A || []).slice(), B: (G.line.B || []).slice() }; } catch (e) { return null; } }

  /* ---------------- 개인 기록 동기화 (.15) ----------------
     결과 판의 오늘의 MVP·최우수 투수·타자 기록·투수 기록이 양쪽 화면에서 같아야 한다.
     전에는 타자 기록은 공격할 때 자기 팀 것만, 투수 기록은 투구할 때 자기 투수 것만
     각자 화면에 쌓여 한쪽은 0 이거나 반대편 투수가 최우수 투수로 뜨는 등 달랐다.
     → 각자 '내 팀' 기록만 정본으로 갖고, 상대 팀 기록은 패킷으로 받아 채운다. */
  function myNames() {
    var m = {};
    try {
      (MY_TEAM.players || []).concat(MY_TEAM.bench || []).forEach(function (p) { if (p && p.n) m[p.n] = 1; });
      var st = MY_TEAM.staff || {};
      (st.start || []).concat(st.bull || []).forEach(function (p) { if (p && p.n) m[p.n] = 1; });
    } catch (e) { }
    return m;
  }
  function statPack() {
    var out = {};
    try {
      var ps = (MY_TEAM.players || []).concat(MY_TEAM.bench || []);
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i]; if (!p || !p.n) continue;
        var s = G.stats && G.stats[p.n];
        if (!s) continue;
        if (!(s.ab || s.h || s.so || s.bb || s.rbi || s.hr || s.d1 || s.d2 || s.d3)) continue;
        out[p.n] = [s.ab | 0, s.h | 0, s.so | 0, s.bb | 0, s.d1 | 0, s.d2 | 0, s.d3 | 0, s.hr | 0, s.rbi | 0];
      }
    } catch (e) { }
    return out;
  }
  function applyStats(st) {
    if (!st) return;
    try {
      Object.keys(st).forEach(function (n) {
        /* 두 팀이 같은 이름의 카드를 쓸 수 있다(같은 610장 풀). 그때도 양쪽 화면이 같은 값을 보이도록
           '내 것만 남기고 버리기' 대신 칸마다 큰 값으로 합친다 (.15) */
        var v = st[n]; if (!v || !v.length) return;
        var cur = (G.stats && G.stats[n]) || {};
        /* 늦게 도착한 옛 패킷이 방금 쌓은 기록을 되돌리지 않게 칸마다 큰 값을 남긴다 */
        var mx = function (a, b) { return Math.max(a | 0, b | 0); };
        G.stats[n] = { ab: mx(cur.ab, v[0]), h: mx(cur.h, v[1]), so: mx(cur.so, v[2]), bb: mx(cur.bb, v[3]),
          d1: mx(cur.d1, v[4]), d2: mx(cur.d2, v[5]), d3: mx(cur.d3, v[6]), hr: mx(cur.hr, v[7]), rbi: mx(cur.rbi, v[8]), r: cur.r | 0 };
      });
    } catch (e) { }
    repaintOver();
  }
  /* 삼진·볼넷은 수비 측이 판정한다 — 그 타자(상대 팀)의 타수·삼진·볼넷도 수비 측이 세고 있으므로
     공격 측에 알려 준다. 전에는 공격 측 표에 상대 투수가 잡은 삼진이 타자 기록에 없었다 (.15). */
  function batterStat(n, kind) {
    if (!M.active || G.off !== 'B' || !n) return;
    M.bstQ = (M.bstQ | 0) + 1;
    sendR({ t: 'bst', to: M.oppId, n: n, k: kind, q: M.bstQ }, 1, 240);
  }
  function onBst(m) {
    if (!M.active || G.off !== 'A' || !m.n) return;
    if (m.q && m.q <= (M.lastBstQ | 0)) return;      /* 중복 수신 */
    M.lastBstQ = m.q | 0;
    try {
      var st = G.stats[m.n] || (G.stats[m.n] = { ab: 0, h: 0, hr: 0, rbi: 0, d1: 0, d2: 0, d3: 0, so: 0, bb: 0 });
      if (m.k === 'K') { st.ab = (st.ab | 0) + 1; st.so = (st.so | 0) + 1; }
      else if (m.k === 'BB') { st.bb = (st.bb | 0) + 1; }
    } catch (e) { }
  }
  function pstatPack() {
    var out = {};
    try {
      (G.pitOrder.A || []).forEach(function (n) {
        var s = G.pstat && G.pstat[n];
        if (!s) return;
        out[n] = [s.outs | 0, s.k | 0, s.bb | 0, s.h | 0, s.r | 0, s.pitches | 0, Math.round(s.stam)];
      });
    } catch (e) { }
    return out;
  }
  function applyPstat(ps) {
    if (!ps) return;
    /* 내가 실제로 던진 투수만 내 정본 — 같은 이름의 카드가 벤치에 있어도 상대 투수 기록을 받는다 */
    try {
      Object.keys(ps).forEach(function (n) {
        var v = ps[n]; if (!v) return;
        var cur = (G.pstat && G.pstat[n]) || { stam: 70 };
        var mx = function (a, b) { return Math.max(a | 0, b | 0); };   /* 누적 기록은 큰 값 유지 */
        G.pstat[n] = { stam: (v[6] === undefined ? (cur.stam === undefined ? 70 : cur.stam) : (v[6] | 0)),
          pitches: mx(cur.pitches, v[5]), k: mx(cur.k, v[1]), bb: mx(cur.bb, v[2]),
          outs: mx(cur.outs, v[0]), h: mx(cur.h, v[3]), r: mx(cur.r, v[4]), entered: true };
        /* 상대 투수도 등판 순서에 넣어야 결과 판 '투수 기록' 표에 줄이 생긴다 */
        try {
          if (typeof markPitcher === 'function' && typeof ALL_PLAYERS !== 'undefined' && ALL_PLAYERS[n]) markPitcher('B', ALL_PLAYERS[n]);
        } catch (e) { }
      });
    } catch (e) { }
  }
  function psTag() {
    try {
      var t = '';
      (G.pitOrder.A || []).forEach(function (n) {
        var s = G.pstat[n];
        if (s) t += n + s.outs + '.' + s.k + '.' + s.bb + '.' + s.h + '.' + s.r + '.' + s.pitches + ';';
      });
      return t;
    } catch (e) { return ''; }
  }
  /* 상대가 보낸 이닝별 점수 — 내 쪽이 더 많이 채워져 있으면 그대로 두고, 상대가 같거나 더 알면 받는다.
     미러로만 따라가던 화면은 자기 반이닝을 닫지 못해 1회 이후가 '-' 로 비었다 (9차 보고 N9-1). */
  function mergeLine(ln) {
    try {
      if (!ln || !ln.A || !ln.B) return;
      var mine = ln.B.slice(), opp = ln.A.slice();
      if (mine.length >= (G.line.A || []).length) G.line.A = mine;
      if (opp.length >= (G.line.B || []).length) G.line.B = opp;
    } catch (e) { }
  }
  /* 점수는 줄지 않는다 — 늦게 도착한 옛 패킷이 방금 낸 점수를 되돌리지 않게 최댓값으로 맞춘다 */
  function applyScore(sc) {
    try {
      if (!sc) return;
      var me = sc[1] | 0, op = sc[0] | 0;
      if (me > G.sc.A) G.sc.A = me;
      if (op > G.sc.B) G.sc.B = op;
    } catch (e) { }
  }
  /* 이닝별 점수를 늦게 받아 결과 판이 열려 있으면 숫자 칸을 다시 그린다 (N9-1) */
  function repaintOver() {
    try {
      var o = document.getElementById('over');
      if (o && o.classList.contains('show') && window.BYB_HOOKS && window.BYB_HOOKS.paintOver) window.BYB_HOOKS.paintOver();
    } catch (e) { }
  }
  /* 이닝별 점수를 확실히 남긴다 — 교대 패킷을 받은 쪽도 자기 점수판을 닫아 둔다 */
  function closeHalfLocal() {
    try { if (window.BYB_HOOKS && window.BYB_HOOKS.closeHalf) window.BYB_HOOKS.closeHalf(); } catch (e) { }
  }

  /* ---------------- 작은 도우미 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function byId(id) { return document.getElementById(id); }
  function nowMs() { return Date.now(); }
  function safe(fn, a, b, c) { try { return fn(a, b, c); } catch (e) { if (window.console) console.warn('[pvp]', e && e.message); } }
  /* 중계 멘트 한 줄은 본체 say(who, text) 를 쓴다 — 예전에는 BYBAcct.say(t) 로 넘겨
     say 의 첫 인자(who)에 문장이 들어가고 text 가 비어 아무것도 안 뜼다 (1라운드 · 12-25).
     그래서 신청 취소·거절·타임아웃·전파 안내가 화면에 뜨지 않았다. */
  function say(t) {
    try { if (typeof window.say === 'function') { window.say('써니', String(t)); return; } } catch (e) { }
    try { if (window.BYBAcct && window.BYBAcct.say) window.BYBAcct.say('써니', String(t)); else toastText(t); } catch (e) { toastText(t); }
  }
  function toastText(t) { try { banner('실시간 대전', t); } catch (e) { } }

  /* ---------------- 내 정보 ---------------- */
  function teamOvr() {
    try {
      var ps = (typeof MY_TEAM !== 'undefined' && MY_TEAM.players) || [];
      if (!ps.length) return 0;
      var s = 0;
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i];
        s += ((+p.bat || 0) + (+p.pow || 0) + (+p.spd || 0) + (+p.fld || 0)) / 4;
      }
      return Math.round(s / ps.length * 20);
    } catch (e) { return 0; }
  }
  function refreshMe() {
    var a = (window.BYBAcct && window.BYBAcct.me) ? window.BYBAcct.me() : { user: null, nick: '' };
    ME.guest = !a.user;
    var nk = String(a.nick || '').trim();
    if (!nk) { try { nk = String(localStorage.getItem('byb.nick') || '').trim(); } catch (e) { } }
    if (!nk) {
      /* 익명 게스트도 목록에서 서로 구분되게 이름을 하나 붙여 둔다 */
      try {
        nk = sessionStorage.getItem('byb.pvp.nick') || '';
        if (!nk) { nk = '게스트' + Math.random().toString(36).slice(2, 5).toUpperCase(); sessionStorage.setItem('byb.pvp.nick', nk); }
      } catch (e) { nk = '게스트'; }
    }
    ME.nick = nk.slice(0, 14);
    if (a.user && a.user.id) ME.id = 'u:' + a.user.id;
    else {
      try {
        var g = sessionStorage.getItem('byb.pvp.gid');
        if (!g) { g = 'g:' + Math.random().toString(36).slice(2, 10); sessionStorage.setItem('byb.pvp.gid', g); }
        ME.id = g;
      } catch (e) { ME.id = 'g:' + Math.random().toString(36).slice(2, 10); }
    }
    ME.ovr = teamOvr();
    try { ME.w = +(localStorage.getItem('byb.wins') || 0); ME.l = +(localStorage.getItem('byb.losses') || 0); } catch (e) { ME.w = 0; ME.l = 0; }
    return ME;
  }

  /* ---------------- 채널 ---------------- */
  function connect() {
    if (ch) return;
    try {
      if (!window.supabase) { setState('no-sdk'); return; }
      var cfg = window.BYB_CONFIG || {};
      if (!cfg.url || !cfg.anonKey) { setState('no-config'); return; }
      sb = (window.BYBCloud && window.BYBCloud.client) ? window.BYBCloud.client
        : window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    } catch (e) { setState('error'); return; }
    openChannel();
  }
  function openChannel() {
    if (!sb) return;
    refreshMe();
    try { if (ch) { sb.removeChannel(ch); ch = null; } } catch (e) { }
    try {
      ch = sb.channel(CHNAME, {
        config: { presence: { key: ME.id }, broadcast: { self: false } }
      });
      ch.on('presence', { event: 'sync' }, function () { renderPeers(); });
      ch.on('presence', { event: 'join' }, function () { renderPeers(); });
      ch.on('presence', { event: 'leave' }, function (p) {
        renderPeers();
        var left = [];
        try {
          var ks = p && p.left_presences ? p.left_presences : (p && p.leftPresences) ? p.leftPresences : [];
          for (var i = 0; i < ks.length; i++) if (ks[i] && ks[i].id) left.push(ks[i].id);
        } catch (e) { }
        if (M.active && left.indexOf(M.oppId) >= 0) oppGone();
        /* 같은 사람의 옛 게스트 메타가 계정 메타로 교체될 때도 leave 가 온다 —
           곧바로 취소하지 말고 잠깐 뒤 presence 에 그 id 가 정말 없는지 확인한다. */
        if (M.pending && left.indexOf(M.pending.to) >= 0) {
          var mine = M.pending, pto = M.pending.to;
          setTimeout(function () {
            if (M.pending !== mine) return;
            var still = peers().some(function (p) { return p.id === pto; });
            if (!still) { M.pending = null; clearInterval(M.pendT); paintSheet(); say('상대가 접속을 끊어 신청이 취소됐어요'); }
          }, 900);
        }
      });
      ch.on('broadcast', { event: 'msg' }, function (m) { safe(onMsg, m && m.payload); });
      ch.subscribe(function (status) {
        if (status === 'SUBSCRIBED') {
          setState('on');
          track();
          clearInterval(retryT);
          retryT = setInterval(track, 25000);
          /* 회선이 끊겼다 붙은 경우 — 경기 중이면 판을 살려서 이어 간다.
             서로 hello·sync 를 주고받아 각자의 정본(공격=기록, 수비=카운트)을 다시 맞춘다.
             여기서 아무것도 하지 않으면 16초 무응답 한도에 걸려 판이 중단됐다. */
          if (M.active && !M.resumeT) {
            M.lastRx = nowMs();
            M.resumeT = setTimeout(function () {
              M.resumeT = 0;
              if (!M.active) return;
              M.lastRx = nowMs();
              send({ t: 'hello', mid: M.matchId });
              send({ t: 'sync', to: M.oppId });
              if (G.off === 'A' && !P.active) sendState(true);
              else if (G.off === 'B') send(metaOut());
            }, 500);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setState('error');
          setTimeout(function () { if (chState !== 'on') openChannel(); }, 3500);
        }
      });
    } catch (e) { setState('error'); }
  }
  function track() {
    if (!ch) return;
    refreshMe();
    try {
      ch.track({ id: ME.id, nick: ME.nick, ovr: teamOvr(), w: +ME.w || 0, l: +ME.l || 0, guest: !!ME.guest, at: nowMs(), v: (typeof window.BUILD === 'string' ? window.BUILD : '2026-12-10.13') });
    } catch (e) { }
  }
  function setState(s) {
    chState = s;
    var el = byId('duelNet');
    if (el) {
      el.className = 'duel-net ' + (s === 'on' ? 'on' : 'off');
      el.textContent = s === 'on' ? '실시간 연결됨' : s === 'no-sdk' || s === 'no-config' ? '실시간 미지원' : '연결 중…';
    }
  }
  function send(o) {
    if (!ch || chState !== 'on') return false;
    try {
      o.from = ME.id;
      if (M.matchId && !o.mid) o.mid = M.matchId;
      ch.send({ type: 'broadcast', event: 'msg', payload: o });
      M.tx[o.t] = (M.tx[o.t] || 0) + 1;
      plog('tx', o);
      return true;
    } catch (e) { return false; }
  }
  /* 실시간 broadcast 는 드물게 한 건이 빠질 수 있다 — 중요한 패킷은 같은 내용을 몇 번 더 보낸다.
     받는 쪽은 seq 로 중복을 걸러 낸다. */
  function sendR(o, extra, gap) {
    send(o);
    var cp = null;
    try { cp = JSON.parse(JSON.stringify(o)); } catch (e) { return; }
    for (var i = 1; i <= (extra || 0); i++) {
      setTimeout(function () { if (M.active) send(cp); }, (gap || 200) * i);
    }
  }

  /* ---------------- 접속 목록 ---------------- */
  /* 한 사람이 presence 키 하나에 여러 메타를 남길 수 있다(로그인 전 게스트 → 로그인 계정).
     같은 키에서는 가장 최근 메타(계정을 우선)만, 같은 id 도 한 번만 목록에 올린다.
     예전에는 게스트 메타가 계정 메타와 함께 한 줄씩 두 번 보였고, 그 게스트 줄로 신청하면
     이미 사라진 id 로 쏘게 되어 상대가 받지 못한 채 조용히 실패했다(2026-12-10.12). */
  function peers() {
    var out = [], seen = {};
    try {
      var st = ch && ch.presenceState ? ch.presenceState() : {};
      Object.keys(st).forEach(function (k) {
        var list = st[k] || [], pick = null;
        for (var i = 0; i < list.length; i++) {
          var m = list[i];
          if (!m || !m.id || m.id === ME.id) continue;
          if (!pick) { pick = m; continue; }
          if ((+m.at || 0) > (+pick.at || 0)) pick = m;
          else if ((+m.at || 0) === (+pick.at || 0) && !!pick.guest && !m.guest) pick = m;
        }
        if (pick && !seen[pick.id]) { seen[pick.id] = 1; out.push(pick); }
      });
      /* 로그인 직후에는 옛 게스트 키의 메타가 잠깐 남아 같은 사람이 두 번(계정·게스트) 보인다.
         같은 별명의 계정 메타가 있으면 게스트 메타는 숨긴다. */
      var acctNick = {};
      out.forEach(function (m) { if (!m.guest && m.nick) acctNick[m.nick] = 1; });
      out = out.filter(function (m) { return !(m.guest && acctNick[m.nick]); });
    } catch (e) { }
    out.sort(function (a, b) {
      if (!!a.guest !== !!b.guest) return a.guest ? 1 : -1;      /* 로그인 계정 먼저 */
      return (b.ovr || 0) - (a.ovr || 0);
    });
    return out;
  }
  function renderPeers() {
    var box = byId('duelList');
    if (!box) return;
    var list = peers();
    var h = '';
    if (!list.length) {
      h = '<div class="duel-empty">지금 접속 중인 다른 플레이어가 없어요.<br>같은 주소를 다른 기기·브라우저에서 열면 여기에 뜹니다.</div>';
    } else {
      h += '<div class="duel-row duel-hd"><span>플레이어</span><span>OVR</span><span>전적</span><span></span></div>';
      list.forEach(function (p, i) {
        var busy = (M.pending && M.pending.to === p.id);
        h += '<div class="duel-row">' +
          '<b>' + esc(p.nick || '익명') + (p.guest ? '<i class="duel-g">게스트</i>' : '') + '</b>' +
          '<span>' + (p.ovr || 0) + '</span>' +
          '<span>' + (+p.w || 0) + '-' + (+p.l || 0) + '</span>' +
          '<button class="duel-go" data-i="' + i + '"' + (busy ? ' disabled' : '') + '>' + (busy ? '신청함' : '대전 신청') + '</button>' +
          '</div>';
      });
      h += '<p class="duel-hint">3이닝 · 양쪽 현재 라인업으로 바로 시작합니다. 상대가 수락하면 자동으로 경기에 들어갑니다.</p>';
    }
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll('.duel-go'), function (b) {
      b.addEventListener('click', function () {
        var p = list[+b.getAttribute('data-i')];
        if (p) challenge(p);
      });
    });
  }

  /* ---------------- 신청 / 수락 ---------------- */
  function challenge(peer) {
    if (M.active) { say('이미 경기 중이에요'); return; }
    if (M.pending) { say('이미 신청을 보냈어요'); return; }
    var id = 'c' + nowMs().toString(36) + Math.random().toString(36).slice(2, 5);
    M.pending = { id: id, to: peer.id, nick: peer.nick || '상대', at: nowMs() };
    if (!send({ t: 'challenge', id: id, to: peer.id, me: meCard() })) { M.pending = null; say('연결이 아직 준비되지 않았어요'); return; }
    paintSheet();
    /* 상대가 그 사이 로그인해 presence id 가 바뀌었으면 그 신청은 아무에게도 닿지 않는다.
       3.5초 안에 목록에서 사라졌으면 조용히 기다리게 두지 않고 바로 알리고 목록을 새로 받는다. */
    var mine = M.pending;
    setTimeout(function () {
      if (M.pending !== mine || M.active) return;
      var still = peers().some(function (p) { return p.id === mine.to; });
      if (!still) {
        M.pending = null; clearInterval(M.pendT); paintSheet();
        say(mine.nick + '님 접속 정보가 갱신됐어요. 목록을 새로 받았으니 다시 신청해 주세요');
        openChannel();
      }
    }, 3500);
    var t0 = nowMs();
    clearInterval(M.pendT);
    M.pendT = setInterval(function () {
      if (!M.pending) { clearInterval(M.pendT); return; }
      if (nowMs() - t0 > CHAL_MS) {
        clearInterval(M.pendT);
        var to = M.pending.to, cid = M.pending.id;
        M.pending = null;
        send({ t: 'cancel', to: to, id: cid, why: 'timeout' });   /* id 를 실어야 상대 신청창이 바로 닫힌다 (1라운드 · 12-25) */
        paintSheet();
        say('30초 안에 수락하지 않아 신청을 취소했어요');
      } else paintPendingLeft(t0);
    }, 500);
  }
  function paintPendingLeft(t0) {
    var el = byId('duelPendT');
    if (!el) return;
    var left = Math.max(0, Math.ceil((CHAL_MS - (nowMs() - t0)) / 1000));
    el.textContent = left + '초';
  }
  function cancelPending() {
    if (!M.pending) return;
    var to = M.pending.to, cid = M.pending.id;
    M.pending = null;
    clearInterval(M.pendT);
    send({ t: 'cancel', to: to, id: cid });     /* 예전엔 id 가 없어 수신부(asks 매칭)가 못 지웠다 (1라운드 · 12-25) */
    paintSheet();
  }

  function showAsk(payload) {
    if (!payload || !payload.from) return;
    M.asks.push({ id: payload.id, from: payload.from, me: payload.me || { id: payload.from, nick: '상대', ovr: 0, w: 0, l: 0 } });
    paintAsk();
  }
  function meCard() {
    return { id: ME.id, nick: ME.nick, ovr: teamOvr(), w: +ME.w || 0, l: +ME.l || 0, guest: !!ME.guest };
  }
  function paintAsk() {
    var box = byId('duelAsk');
    if (!box) return;
    var q = M.asks[0];
    if (!q) { box.classList.remove('show'); return; }
    var f = q.me || {};
    byId('duelAskTxt').innerHTML = '<b>' + esc(f.nick || '상대') + '</b>님이 3이닝 실시간 대전을 신청했습니다!';
    /* 신청자 카운트다운(CHAL_MS=30초)과 같은 시간으로 통일 (1라운드 · 12-25) */
    byId('duelAskSub').textContent = 'OVR ' + (+f.ovr || 0) + ' · ' + (+f.w || 0) + '-' + (+f.l || 0) + (f.guest ? ' · 게스트' : '') + ' · ' + Math.round(CHAL_MS / 1000) + '초 안에 답해 주세요';
    box.classList.add('show');
    clearTimeout(M.askT);
    var qq = q;
    M.askT = setTimeout(function () {
      if (M.asks[0] === qq) { answerAsk(false, true); }
    }, CHAL_MS);
  }
  function answerAsk(ok, silent) {
    var q = M.asks.shift();
    clearTimeout(M.askT);
    if (!q) { paintAsk(); return; }
    if (!ok) {
      /* silent(시간 초과)는 '거절'과 다른 문구로 — 신청자 화면에 '응답 없음'으로 표시된다 */
      send({ t: 'reply', id: q.id, to: q.from, ok: false, why: silent ? 'timeout' : '' });
      if (silent) say('30초 안에 답하지 않아 신청이 취소됐어요');
      else say('대전 신청을 거절했어요');
      paintAsk();
      return;
    }
    if (M.active) {
      send({ t: 'reply', id: q.id, to: q.from, ok: false, why: 'busy' });
      paintAsk();
      return;
    }
    send({ t: 'reply', id: q.id, to: q.from, ok: true, lineup: myLineup(), me: meCard() });
    paintAsk();
    banner('수락!', '상대 라인업을 받는 중…');
    /* 수락 직전에 상대가 신청을 취소했다면 start 가 오지 않는다 — 그때를 대비해 유예 */
    M.await = { id: q.id, to: q.from, at: nowMs() };
    clearTimeout(M.awaitT);
    M.awaitT = setTimeout(function () {
      if (!M.await || M.active) return;
      var aw = M.await; M.await = null;
      if (nowMs() - aw.at >= 6000) { say('상대 응답이 없어 경기를 시작하지 못했어요. 다시 신청해 주세요'); }
    }, 6500);
  }

  /* ---------------- 라인업 교환 ---------------- */
  function packPlayer(p) {
    return {
      n: p.n, pos: p.pos, hand: p.hand, arm: p.arm, ht: p.ht, build: p.build,
      hairStyle: p.hairStyle, glasses: !!p.glasses, capBack: !!p.capBack, chair: !!p.chair,
      cap: p.cap, hair: p.hair, skin: p.skin, tee: p.tee, jean: p.jean, sleeve: p.sleeve,
      cv: p.cv || null, bat: p.bat, pow: p.pow, spd: p.spd, fld: p.fld,
      vel: p.vel, ctl: p.ctl, brk: p.brk, num: p.num, grade: p.grade, cardId: p.cardId, trait: p.trait
    };
  }
  function myLineup() {
    var lu = { nick: ME.nick, ovr: teamOvr(), name: (typeof MY_TEAM !== 'undefined' ? MY_TEAM.name : '나') };
    try {
      lu.players = (MY_TEAM.players || []).map(packPlayer);
      lu.bench = (MY_TEAM.bench || []).map(packPlayer);
      var s = MY_TEAM.staff || { start: [], bull: [] };
      lu.start = (s.start || []).map(packPlayer);
      lu.bull = (s.bull || []).map(packPlayer);
    } catch (e) { }
    return lu;
  }
  function applyOpp(lu) {
    if (!lu || !lu.players || lu.players.length < 9) return false;
    try {
      OP_TEAM.players = lu.players.map(function (p) { return Object.assign({}, p); });
      OP_TEAM.bench = (lu.bench || []).map(function (p) { return Object.assign({}, p); });
      var st = lu.start && lu.start.length ? lu.start : lu.players.filter(function (p) { return p.pos === 'P'; });
      var bl = lu.bull || [];
      OP_TEAM.staff = { start: st.map(function (p) { return Object.assign({}, p); }), bull: bl.map(function (p) { return Object.assign({}, p); }) };
      OP_TEAM.pitcher = OP_TEAM.staff.start[0] || OP_TEAM.staff.bull[0] || null;
      if (lu.name) OP_TEAM.name = String(lu.name).slice(0, 14);
      /* 내 팀과 이름이 같은 상대 선수는 ALL_PLAYERS 에 덮어쓰지 않는다 —
         같은 카드 이름(예: 같은 610장 풀의 선수)을 쓰는 두 사람이 만나면 내 팀 선수가
         상대 선수로 바뀌어 다음 경기 라인업이 어긋나는 것을 막는다. */
      var mine = {};
      try { (MY_TEAM.players || []).concat(MY_TEAM.bench || []).forEach(function (p) { if (p && p.n) mine[p.n] = 1; }); } catch (e) { }
      var all = OP_TEAM.players.concat(OP_TEAM.bench, OP_TEAM.staff.start, OP_TEAM.staff.bull);
      for (var i = 0; i < all.length; i++) if (all[i] && all[i].n && !mine[all[i].n] && typeof ALL_PLAYERS !== 'undefined') ALL_PLAYERS[all[i].n] = all[i];
      return true;
    } catch (e) { return false; }
  }

  /* ---------------- 경기 시작 ---------------- */
  function beginMatch(o) {
    /* o: {matchId, nick, id, lineup, top(내가 초 공격 여부)} */
    if (M.active) return;
    M.active = true; M.over = false; M.aborting = false;
    M.matchId = o.matchId; M.oppId = o.id; M.oppNick = o.nick || '상대';
    M.userTop = !!o.top; M.seq = 0; M.lastRx = nowMs(); M.waitT = nowMs();
    M.pvSeq = 0; M.pvWait = 0; M.pvSentAt = 0; M.pvGotSeq = 0; M.pvGotAt = 0; M.pvGotWait = 0;
    /* 연속 경기(새 상대와 재입장) — 앞 판의 남은 값·타이머가 새 판에 끼어들지 않게 비운다.
       특히 M.pi(플레이 번호)와 M.lastPi, 반이닝 예약(M.halfT), 이탈 유예(M.goneT),
       중단 사유(M.abortReason), 미러 시계(MIR/MIRW)는 판이 바뀌면 의미가 없다. */
    M.pi = 0; M.lastPi = 0; M.lastBat = ''; M.lastStateTag = null; M.lastStateAt = 0; M.lastMetaAt = 0;
    M.abortReason = ''; M.lastVerdict = ''; M.lastCmd = null; M.bstQ = 0; M.qSteal = [];
    MIRW = 0; MIR = { t: 1, dur: 0.24, last: 0, f: {}, ball: null };
    if (M.halfT) { clearTimeout(M.halfT); M.halfT = 0; }
    if (M.goneT) { clearTimeout(M.goneT); M.goneT = 0; }
    if (M.resumeT) { clearTimeout(M.resumeT); M.resumeT = 0; }
    clearInterval(M.pendT);
    closeSheet();
    byId('over') && byId('over').classList.remove('show');
    try {
      /* 내 라인업을 엔진에 다시 반영한 뒤 상대 라인업을 주입한다 */
      if (window.CardGame && window.CardGame.refreshTeam) { try { window.CardGame.refreshTeam(); } catch (e) { } }
      MY_TEAM.name = (ME.nick || '나').slice(0, 14);
      applyOpp(o.lineup);
      G.userTop = M.userTop;
      G.innings = 3; G.diff = 1; G.batPop = 100; G.errOn = true;
      G.opStart = null; G.opPlan = null;
      G.gameNo = 0;
      M.skipWalkSay = true;                /* newGame → startHalf 가 CPU 로스터로 부르는 소개 멘트는 쉬게 */
      newGame();
      M.skipWalkSay = false;
      /* newGame 이 CPU 로스터로 덮어썼으므로 다시 주입 */
      applyOpp(o.lineup);
      MY_TEAM.name = (ME.nick || '나').slice(0, 14);
      OP_TEAM.name = (M.oppNick || '상대').slice(0, 14);
      /* 두 사람의 원래 카드 색은 서로 비슷할 수 있다 — 실시간 대전에서는 내 팀 파랑,
         상대 팀은 확실히 대비되는 색(빨강·주황·노랑·초록)으로 다시 입힌다. */
      try { if (window.ensureKits) window.ensureKits(true, true); } catch (e) { }
      G.opStart = { starter: '', plan: { nm: '', tag: '' } };
      buildFielders();
      updateHud();
      patchHudNames();
      /* 나의 반이닝인지에 따라 시작 안내 */
      G.phase = 'ready';
      G.pitch = null;
      banner('실시간 대전', (M.userTop ? '초' : '말') + ' 공격 · vs ' + OP_TEAM.name + ' · 3이닝', '');
      say('실시간 3이닝 대전 시작! 상대 ' + OP_TEAM.name + ' · 라인업을 교환했습니다');
      paintChip();
      /* newGame → startHalf 가 CPU 로스터(곰)로 채운 타자 소개 카드·해설을 실제 상대 타자로 다시 그린다 (1라운드 · 12-25) */
      try { if (window.BYB_HOOKS && window.BYB_HOOKS.showWalkup) window.BYB_HOOKS.showWalkup(); } catch (e) { }
      startNet();
    } catch (e) {
      M.active = false;
      say('경기를 시작하지 못했어요: ' + (e && e.message));
    }
  }
  function patchHudNames() {
    try {
      var a = byId('tA'), b = byId('tB');
      if (a) a.textContent = MY_TEAM.name;
      if (b) b.textContent = OP_TEAM.name;
    } catch (e) { }
  }

  function startNet() {
    M.lastRx = nowMs();
    clearInterval(M.hbT);
    /* 상태 변경 감시 — 수비(호스트)는 볼카운트·아웃·타순이 바뀌면 0.22초 안에 흘려보낸다.
       2초 하트비트만 기다리면 상대 화면의 볼카운트가 최대 2초 늦게 보여 어긋난 것처럼 보였다
       (2026-12-10.12 라이브 검증에서 1.5~2초 불일치 1건). 바뀐 때만 보내므로 통신량은 거의 늘지 않는다. */
    clearInterval(M.watchT);
    M.watchT = setInterval(function () {
      if (!M.active || P.active) return;
      /* 양쪽이 자기 정본만 흘려보낸다 — 공격은 경기 기록(점수·주자·이닝별 점수),
         수비는 투구 판정(카운트·아웃·타순). 0.22초 안에 바뀐 것만 보낸다. */
      if (G.off === 'A' && P.active) return;
      var tg = (G.off === 'A') ? stateFullTag() : metaTag();
      if (tg === M.lastStateTag) return;
      M.lastStateTag = tg; M.lastStateAt = nowMs();
      if (G.off === 'A') send(stateOut()); else send(metaOut());
    }, 220);
    M.hbT = setInterval(function () {
      if (!M.active) return;
      send({ t: 'hb', st: stateTag() });
      /* 안전망: 기록 정본(공격)은 상태가 달라졌을 때만, 그대로면 5초에 한 번 다시 보낸다 */
      if (G.off === 'A' && !P.active) {
        var tg = stateFullTag();
        if (tg !== M.lastStateTag || nowMs() - (M.lastStateAt || 0) > 5000) {
          M.lastStateTag = tg; M.lastStateAt = nowMs();
          sendState(true);
        }
      }
      /* 투구 정본(수비)도 카운트·타순을 4초에 한 번 다시 알린다 */
      if (G.off === 'B' && !P.active && nowMs() - (M.lastMetaAt || 0) > 4000) {
        M.lastMetaAt = nowMs();
        send(metaOut());
      }
      /* 수비 측 미러가 스냅 없이 오래 굳어 있으면 판을 닫는다 (화면 멈춤 방지) */
      if (G.off === 'B' && P.active && MIRW && nowMs() - MIRW > 2600) { endMirrorPlay(); send({ t: 'sync', to: M.oppId }); }
      /* 플레이 표시만 남고 실제 판이 멈춘 경우 스스로 되돌린다 */
      if (G.off === 'B' && !P.active && G.phase === 'play') {
        endMirrorPlay();
      }
      /* 타석 정리 대기('ball')에 갇힌 경우 — 3초가 지나면 다시 던질 수 있게 푼다 */
      if (G.off === 'B' && !P.active && G.phase === 'ball') {
        if (!M.ballAt) M.ballAt = nowMs();
        else if (nowMs() - M.ballAt > 3000) {
          M.ballAt = 0;
          try { G.phase = 'ready'; G.pitch = null; (window.updateHudFast || updateHud)(); } catch (e) { }
        }
      } else M.ballAt = 0;
      /* 공수가 바뀌면 투구 대기 시계도 새로 시작한다 (기권 오판 방지) */
      if (G.off !== M.lastOff) { M.lastOff = G.off; M.waitT = nowMs(); M.warned = 0; }
      /* 공격 측이 5초 넘게 투구를 못 받으면 상태를 다시 달라고 한다 */
      if (G.off === 'A' && G.phase === 'ready' && !P.active && nowMs() - M.waitT > 5000 &&
          nowMs() - (M.lastSync || 0) > 3500) {
        M.lastSync = nowMs();
        send({ t: 'sync', to: M.oppId });
      }
      /* 준비 신호만 받고 실제 투구가 오지 않았다 — 판을 되돌리고 상태를 다시 청한다
         (투구 패킷 유실·상대 화면 이탈. 와인드업에 갇혀 서 있지 않게) */
      if (G.off === 'A' && G.phase === 'windup' && M.pvGotAt &&
          nowMs() - M.pvGotAt > (M.pvGotWait || 1800) + 2600) {
        M.pvGotAt = 0; M.pvGotWait = 0;
        M.waitT = nowMs();
        try { G.phase = 'ready'; G.windT = 0; G.pitch = null; updateHud(); } catch (e) { }
        send({ t: 'sync', to: M.oppId });
        M.lastSync = nowMs();
        try { diag('pvpPrepMiss', { seq: M.pvGotSeq }); } catch (e) { }
      }
      /* 회선이 끊긴 경우는 '기권'이 아니다 — 상대 화면에도 끊김으로 알린다 (.12 이전에는 resign 을 보내
         멀쩡한 상대가 '상대가 기권했습니다'로 보는 오해가 있었다) */
      if (nowMs() - M.lastRx > 16000) { abortMatch('상대 연결이 끊긴 것 같아요', 'gone'); return; }
      /* 공격 중인데 상대(투수)의 투구가 오지 않는다 — 바로 끊지 않고 한 번 되물어 본다
         (반이닝 교대 패킷을 놓친 경우가 대부분이라 sync 로 되살아난다)
         '준비(ready)'와 '타석 정리(ball)' 둘 다 기다리는 상태다. 공격 화면은 스윙하지 않은 공을
         받으면 판정을 수비에 맡기고 'ball' 로 서 있는데(투구가 와야만 풀린다), 여기서 'ready' 만
         보면 공 하나를 지나친 뒤 상대가 던지지 않을 때 감시가 아예 돌지 않아 화면이 그대로 멈춘다
         (2026-12-15 라이브 재현: 65초 넘게 중단도 경고도 없음). */
      if (G.off === 'A' && (G.phase === 'ready' || G.phase === 'ball') && !G.over && nowMs() - M.waitT > PITCH_WAIT_MS) {
        if (!M.warned) { M.warned = 1; M.waitT = nowMs(); send({ t: 'sync', to: M.oppId }); M.lastSync = nowMs(); }
        else abortMatch('상대 입력이 없어 경기를 마칩니다', 'stall');
      }
    }, 2000);
    M.waitT = nowMs();
  }

  function stateTag() { try { return G.inning + (G.top ? '초' : '말'); } catch (e) { return ''; } }
  function stateFullTag() {
    try {
      return G.inning + (G.top ? '초' : '말') + '|' + G.outs + '|' + G.balls + G.strikes + '|' +
        G.sc.A + ':' + G.sc.B + '|' + (G.runners || []).map(function (r) { return r.base; }).join('') +
        '|' + G.idx.A + ',' + G.idx.B;
    } catch (e) { return String(nowMs()); }
  }

  /* ---------------- 메시지 처리 ---------------- */
  function onMsg(m) {
    if (!m || !m.t) return;
    if (m.from && m.from === ME.id) return;
    if (M.active && m.t !== 'hb') { M.rx[m.t] = (M.rx[m.t] || 0) + 1; plog('rx', m); }
    if (m.to && m.to !== ME.id && m.t !== 'hb') return;    /* 나에게 온 것만 (hb는 무시) */
    if (!m.to || m.to === ME.id) M.lastRx = nowMs();       /* 상대 하트비트도 살아 있음의 증거 */

    if (m.t === 'hello') { if (M.active && m.mid === M.matchId) { send({ t: 'hb' }); } return; }

    if (m.t === 'challenge') {
      if (M.active || M.asks.length >= 3) { send({ t: 'reply', id: m.id, to: m.from, ok: false, why: 'busy' }); return; }
      showAsk(m);
      try { beep('catch'); } catch (e) { }
      return;
    }
    if (m.t === 'reply') {
      if (!M.pending || M.pending.id !== m.id) {
        /* 이미 취소·만료한 신청에 대한 늦은 응답 — 수락했는데 start 가 오지 않아
           '상대 라인업을 받는 중…' 에 멈춰 있는 상대에게 알려 준다 */
        if (m.ok) send({ t: 'gone', to: m.from, id: m.id });
        return;
      }
      var pend = M.pending;
      M.pending = null; clearInterval(M.pendT); paintSheet();
      if (!m.ok) {
        if (m.why === 'timeout') say(pend.nick + '님의 응답이 없어 신청이 취소됐어요');
        else say(pend.nick + '님이 대전 신청을 거절했어요');
        return;
      }
      /* 수락 → 내 라인업을 보내고 경기 시작(신청자가 초 공격) */
      var mid = 'm' + nowMs().toString(36);
      var lu = myLineup();
      send({ t: 'start', to: pend.to, id: mid, lineup: lu, top: true, me: meCard() });
      beginMatch({ matchId: mid, id: pend.to, nick: (m.me && m.me.nick) || pend.nick, lineup: m.lineup, top: true });
      return;
    }
    if (m.t === 'gone') {
      /* 내가 [수락]을 누른 직후 상대가 이미 신청을 취소함 — 기다리지 말고 바로 알린다 */
      if (M.await && M.await.id === m.id) {
        M.await = null; clearTimeout(M.awaitT);
        banner('신청 취소', '상대가 이미 신청을 취소했어요');
        say('상대가 신청을 취소했어요. 다시 신청해 주세요');
      }
      return;
    }
    if (m.t === 'cancel') {
      var why = m.why === 'timeout' ? '신청 시간이 지나 자동으로 취소됐어요' : '상대가 신청을 취소했어요', hit = false;
      if (M.pending && (M.pending.id === m.id || (!m.id && M.pending.to === m.from))) { M.pending = null; clearInterval(M.pendT); paintSheet(); hit = true; }
      /* id 로 매칭하고, id 가 없는 옛 패킷은 보낸 사람(from)으로 대신 찾는다 */
      var i = M.asks.findIndex(function (x) { return x.id === m.id || (!m.id && x.from === m.from); });
      if (i >= 0) { M.asks.splice(i, 1); clearTimeout(M.askT); paintAsk(); hit = true; }
      if (M.await && M.await.id === m.id) { M.await = null; clearTimeout(M.awaitT); banner('신청 취소', why); hit = true; }
      if (hit) say(why);
      return;
    }
    if (m.t === 'start') {
      if (M.active) return;
      if (M.await && M.await.id === m.id) { M.await = null; clearTimeout(M.awaitT); }
      beginMatch({ matchId: m.id, id: m.from, nick: (m.me && m.me.nick) || '상대', lineup: m.lineup, top: false });
      return;
    }

    /* ---- 경기 중 메시지 ---- */
    if (!M.active || m.mid !== M.matchId) return;
    if (m.t === 'hb') {
      if (M.pending) return;
      return;
    }
    if (m.t === 'bye') { oppGone(); return; }
    /* 상대가 오래 입력하지 않아 판을 닫았다 — 기권이 아니라 '입력 없음'으로 알린다
       (받는 쪽은 자기가 던지지 않은 쪽일 수도 있으니 누구 탓도 하지 않는 문구) */
    if (m.t === 'stall') { abortMatch('오래 입력이 없어 경기가 중단됐습니다', 'stall'); return; }
    if (m.t === 'pitchprep') { onPitchPrep(m); return; }
    if (m.t === 'pitch') { onPitchMsg(m); return; }
    if (m.t === 'swing') { onSwingMsg(m); return; }
    if (m.t === 'pstart') { onPStart(m); return; }
    if (m.t === 'snap') { onSnap(m); return; }
    if (m.t === 'state') { onState(m); return; }
    if (m.t === 'meta') { onMeta(m); return; }
    if (m.t === 'half') { onHalf(m); return; }
    if (m.t === 'playend') { onPlayEndMsg(m); return; }
    if (m.t === 'cmd') { onCmdMsg(m); return; }
    if (m.t === 'bst') { onBst(m); return; }
    if (m.t === 'bases') { onBases(m); return; }
    if (m.t === 'swap') { onSwapMsg(m); return; }
    if (m.t === 'sync') {
      /* 상대가 상태를 다시 청한다 — 각자 자기 정본을 답한다.
         공격 측은 반이닝 패킷을 '앞으로만' 보내 두 번 타지 않게 한다 (8차 보고 N8-2). */
      if (!M.active) return;
      if (G.off === 'A') { if (!P.active) sendState(true); }
      else {
        /* 수비 측이 미러 화면에 갈혀 있으면 먼저 판을 닫는다 —
           결과(playend) 한 건이 유실되면 양쪽이 서로 기다리다 경기가 끝났다 (.15) */
        if (P.active) { endMirrorPlay(); }
        send(metaOut()); send(stateOut()); sendR(halfOut(1), 1, 160);
      }
      return;
    }
    if (m.t === 'end') { onEndMsg(m); return; }
    if (m.t === 'resign') { onResign(m); return; }
  }

  /* ---------------- 투구(수비 → 공격) ---------------- */
  function pitchOut(p) {
    return {
      dur: p.dur, x0: p.x0, z0: p.z0, h0: p.h0, x1: p.x1, z1: p.z1, h1: p.h1,
      bend: p.bend, type: p.type, arc: p.arc, drop: p.drop, wob: p.wob,
      arm: p.arm, hand: p.hand, special: p.special || null, specPow: p.specPow === undefined ? 1 : p.specPow,
      /* 투수의 구속·제구(구위)·변화 — 공격 화면의 타격 판정(스위트스팟·정타)에 그대로 반영된다 (지시 54 · 2026-12-21.2) */
      pv: p.pv === undefined ? 3 : p.pv, pc: p.pc === undefined ? 3 : p.pc, pb: p.pb === undefined ? 3 : p.pb,
      stam: p.stam, wild: !!p.wild, inZone: !!p.inZone
    };
  }
  function onPitch() {                    /* 훅: 수비 측 투구 직후 */
    if (!M.active || G.off !== 'B' || !G.pitch) return;
    /* 준비 신호(pitchprep)에서 예약한 번호가 있으면 그 번호로 — 타자가 이미 그 번호를 기다리고 있다 */
    if (M.pvSeq) { M.seq = Math.max(M.seq, M.pvSeq); }
    else M.seq++;
    var gap = M.pvSentAt ? Math.round(nowMs() - M.pvSentAt) : 0;
    M.pvSeq = 0; M.pvWait = 0; M.pvSentAt = 0;
    G.pitch.__seq = M.seq;
    try { diag('pvpPitch', { seq: M.seq, gap: gap }); } catch (e) { }
    /* 방어가 던진 공의 파라미터 + 그 시점의 카운트·아웃·타순을 공격에 넘긴다.
       공격은 이 신호를 받자마자 지연 없이 로컬 비행·스윙 판정을 시작한다 (지시 34/35). */
    sendR({
      t: 'pitch', to: M.oppId, seq: M.seq, p: pitchOut(G.pitch),
      cnt: [G.balls, G.strikes], o: G.outs | 0, ib: idxOf(G.off), ip: idxOf(other(G.off)), bat: batName()
    }, PITCH_EXTRA, 220);
    /* 투구 직전에 도착해 있던 도루 지시가 있으면 이 공에 붙인다 */
    setTimeout(function () { safe(applyStealQueue); }, 40);
  }

  /* ---------------- 투구 준비 신호 (수비 → 공격) ----------------
     수비가 구종·코스를 정하면(수비 화면에서 존을 탭해 떼면) 곧바로 던지지 않는다.
       1) 상대 타자에게 '준비' 신호(pitchprep)만 먼저 보낸다 — 궤적·구종·코스는 싣지 않는다.
          (타자가 미리 볼 수 있으면 스포일러가 된다)
       2) 1~3초 뒤 실제 투구(pitch)를 보내고, 타자는 그때 비로소 공을 본다.
     seq 는 준비 신호에서 예약해 실제 투구가 같은 번호를 쓰고, 타자는 그 번호로 중복을 거른다. */
  function prepPitch(want) {
    if (!M.active || G.off !== 'B' || G.over) return 0;
    if (G.phase !== 'ready') return 0;                 /* 이미 준비 중·투구 중 — 중복 금지 */
    var d = want | 0;
    if (d < PDELAY_MIN || d > PDELAY_MAX) {
      d = PDELAY_MIN + Math.round(Math.random() * (PDELAY_MAX - PDELAY_MIN));
    }
    M.seq++;
    M.pvSeq = M.seq; M.pvWait = d; M.pvSentAt = nowMs();
    sendR({
      t: 'pitchprep', to: M.oppId, seq: M.seq, wait: d,
      cnt: [G.balls, G.strikes], o: G.outs | 0, ib: idxOf(G.off), ip: idxOf(other(G.off)), bat: batName()
    }, 1, 180);
    try { diag('pvpPrep', { wait: d, seq: M.seq }); } catch (e) { }
    return d;
  }
  /* 준비 신호를 취소한다 — 실제 투구가 나가지 않으면(반이닝 교대·기권 등) 예약 상태를 풀어
     다음 투구가 '준비 중'으로 막히지 않게 한다 */
  function cancelPrep() { M.pvSeq = 0; M.pvWait = 0; M.pvSentAt = 0; }
  function onPitchPrep(m) {
    if (!M.active || G.off !== 'A') return;             /* 내가 공격일 때만 */
    if (G.over) return;
    if (!m.seq) return;
    if (m.seq <= (M.curSeq | 0)) return;               /* 이미 지나간 투구의 준비 신호 */
    if (M.pvGotSeq === m.seq && M.pvGotAt) return;      /* 같은 신호의 재전송 */
    if (P.active || G.phase === 'pitch' || G.phase === 'play' || G.phase === 'contact') return;
    var wait = Math.max(800, Math.min(3200, (m.wait | 0) || 1800));
    /* 투수 와인드업 자세로 1~3초 기다린다 — 구종·코스는 아무것도 보이지 않는다 */
    G.phase = 'windup';
    G.windT = 0;
    G.windDur = Math.max(0.50, wait / 1000 - 0.35);
    G.pitch = null;
    G.swingAt = undefined;
    G.view = 'bat';
    M.pvGotSeq = m.seq | 0; M.pvGotAt = nowMs(); M.pvGotWait = wait;
    M.waitT = nowMs();
    if (m.cnt) { G.balls = m.cnt[0] | 0; G.strikes = m.cnt[1] | 0; }
    if (m.o !== undefined && m.o !== null) G.outs = m.o | 0;
    if (m.ib !== undefined && m.ib !== null) G.idx[G.off] = m.ib | 0;
    if (m.ip !== undefined && m.ip !== null) G.idx[other(G.off)] = m.ip | 0;
    try { updateHud(); } catch (e) { }
    try { diag('pvpPrepRx', { wait: wait, seq: m.seq }); } catch (e) { }
  }

  function onPitchMsg(m) {
    M.rx.pitch = (M.rx.pitch || 0) + 1;
    if (G.off !== 'A') return;            /* 내가 공격일 때만 받는다 */
    if (!m.p || !m.p.dur) return;
    if (G.over) return;
    if (m.seq && m.seq <= (M.curSeq || 0)) return;      /* 중복·지난 투구 */
    if (P.active || G.phase === 'play' || G.phase === 'contact') return;
    /* 같은 투구를 내 엔진에도 만든다 (파라미터가 같으면 궤적·판정이 같다) */
    var p = m.p;
    G.pitch = {
      t: 0, dur: p.dur, x0: p.x0, z0: p.z0, h0: p.h0, x1: p.x1, z1: p.z1, h1: p.h1,
      bend: p.bend, type: p.type, arc: p.arc, drop: p.drop, wob: p.wob,
      arm: p.arm, hand: p.hand,
      fire: false, special: p.special || null, specPow: p.specPow, freezeT: 0, frozen: false,
      pv: (p.pv === undefined ? 3 : p.pv), pc: (p.pc === undefined ? 3 : p.pc), pb: (p.pb === undefined ? 3 : p.pb),
      wild: !!p.wild, wildKind: null, stam: p.stam,
      resolved: false, cpuSwing: false, cpuSwingAt: 0,
      u: 0, x: 0, h: p.h0, z: p.z0, inZone: !!p.inZone, __seq: m.seq
    };
    G.phase = 'pitch';
    G.swingAt = undefined;
    G.aim = null;
    G.view = 'bat';
    P.active = false;
    M.curSeq = m.seq;
    M.pvGotAt = 0; M.pvGotWait = 0;                     /* 준비 신호 대기는 끝났다 */
    M.waitT = nowMs();
    if (m.cnt) { G.balls = m.cnt[0] | 0; G.strikes = m.cnt[1] | 0; }
    if (m.o !== undefined && m.o !== null && !P.active) G.outs = m.o | 0;
    if (m.ib !== undefined && m.ib !== null && !P.active) G.idx[G.off] = m.ib | 0;
    if (m.ip !== undefined && m.ip !== null && !P.active) G.idx[other(G.off)] = m.ip | 0;
    try { updateHud(); } catch (e) { }
    try {
      if (p.special === 'LAUGH') beep('laugh');
      else beep('pitch');
    } catch (e) { }
    /* 공이 떠난 뒤에야 예약해 둔 도루를 상대에게 알린다 (예고 누설 차단) */
    try { if (typeof pvpFlushSteals === 'function') pvpFlushSteals(); } catch (e) { }
  }

  /* ---------------- 스윙(공격 → 수비) ---------------- */
  function afterSwing(info) {             /* 훅: 내 스윙 판정 직후 */
    if (!M.active || G.off !== 'A') return;
    if (!info) return;
    var msg = { t: 'swing', to: M.oppId, seq: M.curSeq || 0, tau: +info.tau || 0, st: info.st || 'POWER', k: 'miss' };
    M.lastSwingAt = nowMs();
    if (info.pending) {
      msg.k = 'hit';
      msg.hit = {
        speed: info.pending.speed, ang: info.pending.ang, dir: info.pending.dir,
        swing: info.pending.swing, under: !!info.pending.under, cbunt: !!info.pending.cbunt,
        crazy: !!info.pending.crazy, award: info.pending.award || null, alu: !!info.pending.alu
      };
    } else if ((info.strikes | 0) > (info.st0 | 0)) msg.k = 'miss';
    else msg.k = 'foul';
    send(msg);
  }

  function onSwingMsg(m) {
    if (G.off !== 'B') return;            /* 내가 수비(투구)일 때만 적용 */
    var p = G.pitch;
    if (!p) return;
    if (m.seq && p.__seq && m.seq !== p.__seq) return;
    if (p.resolved) {
      /* 유예 시간을 넘겨 도착한 타격 결과 — 아직 타자가 바뀌지 않았으면 그 결과로 판정을 덮어준다 */
      if (m.k === 'hit' && m.hit) repairWithHit(m);
      return;
    }
    p.resolved = true;
    G.swingAt = G.clock;
    try { markTiming(m.tau); } catch (e) { }
    if (m.k === 'hit' && m.hit) { beginOppHit(m.hit); return; }
    if (m.k === 'miss') {
      try { swingMiss('B', m.tau); } catch (e) { }
      return;
    }
    try { foulBall('B', m.st, m.tau, '아쉬운 타구'); } catch (e) { }
  }
  /* 수비 측: 상대 타구는 내가 시뮬레이션하지 않는다. 공격 측이 확정한 장면(snap)을
     재생만 하고, 점수·아웃·주자는 공격이 보내는 결과(playend)로 맞춘다 (지시 34/35). */
  function beginOppHit(hit) {
    if (P.active) return;                   /* 이미 이 타구를 재생 중 */
    try {
      G.pendingHit = null;
      G.hitFx = null;
      G.swingT = 0;
      G.contactHold = 0.45;
      startMirrorPlay();
      P.hit = hit || {};
      P.verdict = null;
      /* 첫 스냅이 오기 전(공격 측 contact 연출 동안)에도 공을 하나 보이게 둔다 —
         전에는 이 짧은 사이에 수비 화면에 공이 아예 없었다. 첫 스냅은 MIR.fresh 로 그대로 맞춘다. */
      P.ball = { x: 0, z: 2.0, h: 2.7 };
      MIR.ball = { x: 0, z: 2.0, h: 2.7, tx: 0, tz: 2.0, th: 2.7 };
      FSCENE.ball = P.ball;
      beep('hit', 0.8);
    } catch (e) { }
  }
  /* 공격 측이 타격 직후 바로 보내는 '내가 쳤다' 신호 — 장면 시작을 앞당긴다 */
  function onPStart(m) {
    if (G.off !== 'B') return;
    if (P.active) return;
    if (pitchArmed()) return;             /* 다음 투구를 준비 중 — 지난 타격의 늦은 신호는 버린다 */
    if (m.seq && M.curSeq && m.seq < M.curSeq) return;
    beginOppHit(m.hit);
  }
  /* 판정 직전 상태 기억 — 늦은 타격으로 볼/스트라이크를 되돌릴 때 쓴다 */
  function beforeResolve() {
    try {
      M.pre = {
        seq: G.pitch ? G.pitch.__seq : 0, balls: G.balls, strikes: G.strikes, outs: G.outs,
        idxA: G.idx.A, idxB: G.idx.B, scA: G.sc.A, scB: G.sc.B,
        bat: (function () { try { return batterOf('B').n; } catch (e) { return ''; } })(),
        at: nowMs(), closed: false
      };
    } catch (e) { M.pre = null; }
  }
  function repairWithHit(m) {
    var pre = M.pre;
    if (!pre || pre.closed) return;
    if (nowMs() - pre.at > 2500) return;
    if (G.over || G.ending) return;
    if (G.phase === 'pitch' || G.phase === 'contact' || G.phase === 'play') return;   /* 이미 다음 공·플레이 */
    var bat = null;
    try { bat = batterOf('B'); } catch (e) { }
    if (!bat || (pre.bat && bat.n !== pre.bat)) return;        /* 삼진·볼넷으로 타자가 이미 바뀌었다 — 되돌리지 않는다 */
    pre.closed = true;
    /* 볼/스트라이크 판정을 되돌리고 타격 결과로 단일 판정 */
    try {
      G.balls = pre.balls; G.strikes = pre.strikes; G.outs = pre.outs;
      G.idx.A = pre.idxA; G.idx.B = pre.idxB;
      G.pitch = G.pitch || null;
      G.phase = 'ready';
      banner('판정 정정', '늦게 도착한 타격 결과로 맞춥니다');
      try { updateHud(); } catch (e) { }
      beginOppHit(m.hit);
      diag('pvpFix', { seq: m.seq, k: m.k });
    } catch (e) { }
  }

  /* ---------------- 주자·점수 정본 (수비 → 공격) ----------------
     볼넷·폭투처럼 '투구 판정(수비)' 쪽에서 주자가 움직이는 사건은 공격 측이 알 방법이
     없었다. 그래서 볼넷을 골라도 타자 주자가 상대(공격) 화면에는 서지 않고, 밀어내기
     득점도 반이닝이 끝날 때까지 0점으로 보였다 (신고 60 "볼넷 주자 없는데").
     주자 목록(이름까지)·점수·아웃·카운트를 한 통으로 보내 공격 화면을 즉시 맞춘다. */
  function baseList() {
    var out = [], ps = [];
    try { ps = teamOf(G.off).players || []; } catch (e) { }
    try {
      for (var i = 0; i < G.runners.length; i++) {
        var r = G.runners[i];
        if (!r || r.out || r.scored) continue;
        var b = r.base | 0;
        if (b < 1 || b > 3) continue;
        /* 같은 이름의 카드를 두 장 가진 라인업도 있으니 타순 위치(x)를 같이 보낸다 —
           받는 쪽은 이름이 겹쳐도 정확한 선수를 찾는다 */
        out.push({ b: b, n: (r.p && r.p.n) || '', x: ps.indexOf(r.p) });
      }
    } catch (e) { }
    return out;
  }
  function baseTag(list) {
    try {
      return (list || []).map(function (x) { return (x.b | 0) + ':' + (x.n || '') + (x.x === undefined ? '' : ('#' + x.x)); }).join(',');
    } catch (e) { return ''; }
  }
  /* 받은 주자 목록을 내 판에 그대로 세운다 — 이름으로 실제 선수를 찾아 붙인다 */
  function applyBases(list) {
    var out = [], ps = [];
    try { ps = teamOf(G.off).players || []; } catch (e) { }
    try {
      for (var i = 0; i < (list || []).length; i++) {
        var x = list[i];
        var b = (x && typeof x === 'object') ? (x.b | 0) : (x | 0);
        var nm = (x && typeof x === 'object') ? x.n : '';
        var ix = (x && typeof x === 'object') ? (x.x | 0) : -1;
        if (b < 1 || b > 3) continue;
        var pl = (ix >= 0 && ix < ps.length && ps[ix] && (!nm || ps[ix].n === nm)) ? ps[ix] : findRunner(nm);
        out.push({ id: 'pb' + b + '-' + i, base: b, from: b, u: 1, done: true, p: pl });
      }
    } catch (e) { }
    G.runners = out;
    try { buildMini(false); } catch (e) { }
  }
  function basesChanged() {
    if (!M.active || G.over) return;
    if (G.off !== 'B') return;           /* 주자 정본을 바꾼 쪽(투구 측)만 알린다 */
    if (P.active) return;                /* 플레이 중에는 playend 가 정본 */
    var at = nowMs();
    M.bpAt = at; M.bpTag = baseTag(baseList());
    /* 한 통이 유실되면 공격 화면은 반이닝이 끝날 때까지 주자·점수가 어긋난다 — 한 번 더 보낸다 */
    sendR({
      t: 'bases', to: M.oppId, at: at, bb: baseList(),
      sc: [G.sc.A, G.sc.B], outs: G.outs | 0, cnt: [G.balls, G.strikes], idx: [G.idx.A, G.idx.B]
    }, 1, 240);
  }
  function onBases(m) {
    if (G.off !== 'A' || G.over) return;        /* 공격 화면이 받는다 */
    if (P.active || G.steal) return;            /* 플레이·도루 장면 중에는 건드리지 않는다 */
    if (m.at && m.at < (M.bpAt | 0)) return;    /* 늦게 온 옛 소식 */
    if (m.at) M.bpAt = m.at | 0;
    applyBases(m.bb);
    applyScore(m.sc);
    if (m.outs !== undefined && m.outs !== null) G.outs = m.outs | 0;
    if (m.cnt) { G.balls = m.cnt[0] | 0; G.strikes = m.cnt[1] | 0; }
    if (m.idx) { G.idx.A = m.idx[1] | 0; G.idx.B = m.idx[0] | 0; }   /* sender(수비)의 [수비팀, 공격팀] → 내 화면은 [내 팀, 상대] 로 스왑 (1라운드 · 12-25) */
    try { (window.updateHudFast || updateHud)(); } catch (e) { }
  }

  /* ---------------- 경기 중 투수 교체 (수비 → 공격) ----------------
     수비(투구) 측이 투수를 바꾸면 상대(공격) 화면의 원수 이름·얼굴·스태프·구위가 그대로 옛 투수로
     남았다 (1라운드 · 12-25). 교체 직후 새 투수를 한 통 보내고, 상대는 OP_TEAM 을 다시 짜는다. */
  function afterPitcherSwap(p) {           /* 훅: 내가 교체에 성공한 직후 */
    if (!M.active || G.off !== 'B' || G.over || !p || !p.n) return;
    try {
      sendR({ t: 'swap', to: M.oppId, p: packPlayer(p) }, 1, 220);
      metaNow();                           /* 새 투수의 투구수·체력(pstatPack)도 바로 보낸다 */
    } catch (e) { }
  }
  function onSwapMsg(m) {
    if (G.off !== 'A' || !m || !m.p || !m.p.n) return;   /* 공격 화면이 상대 투수 교체를 받는다 */
    try {
      var np = Object.assign({}, m.p);
      var st = OP_TEAM.staff || (OP_TEAM.staff = { start: [], bull: [] });
      var cur = (st.start && st.start[0]) || OP_TEAM.pitcher || null;
      var curName = cur ? cur.n : '';
      if (curName === np.n) return;
      /* 수비 측 swapPitcherTo 와 같은 모양으로 투수진을 정리한다 */
      var rest = (st.start || []).filter(function (x) { return x && x.n !== np.n; });
      var bl = (st.bull || []).filter(function (x) { return x && x.n !== np.n; });
      if (cur) bl.push(Object.assign({}, cur));
      np.pos = 'P';
      st.start = [np].concat(rest);
      st.bull = bl;
      OP_TEAM.pitcher = np;
      if (OP_TEAM.players) {
        for (var i = 0; i < OP_TEAM.players.length; i++) {
          if (OP_TEAM.players[i] && OP_TEAM.players[i].n === curName) OP_TEAM.players[i] = Object.assign({}, np);
          else if (OP_TEAM.players[i] && OP_TEAM.players[i].n === np.n) OP_TEAM.players[i].pos = 'P';
        }
      }
      try { if (typeof ALL_PLAYERS !== 'undefined') ALL_PLAYERS[np.n] = np; } catch (e) { }
      try { pstatOf(np).entered = true; } catch (e) { }
      try { if (typeof markPitcher === 'function' && typeof ALL_PLAYERS !== 'undefined' && ALL_PLAYERS[np.n]) markPitcher('B', ALL_PLAYERS[np.n]); } catch (e) { }
      if (!P.active && typeof buildFielders === 'function') buildFielders();
      try { updateHud(); } catch (e) { }
      try {
        banner('상대 투수 교체', (curName || '투수') + ' → ' + np.n + (np.arm && typeof ARM_NAME !== 'undefined' && ARM_NAME[np.arm] ? ' · ' + ARM_NAME[np.arm] : ''));
      } catch (e) { }
    } catch (e) { }
  }

  /* ---------------- 상태(수비 → 공격) ---------------- */
  function snapOut() {
    var f = [], r = [];
    try {
      for (var i = 0; i < G.fielders.length; i++) {
        var x = G.fielders[i];
        /* 경량 패킷 — 제자리에 선 야수는 보내지 않는다 (받는 쪽은 그 자리에 그대로 둔다) */
        var moving = (x.pose && x.pose !== 'idle') || (x.run || 0) > 0 || x.chase || x.cover ||
          Math.abs(x.x - x.hx) > 0.4 || Math.abs(x.z - x.hz) > 0.4;
        if (!moving) continue;
        f.push({ p: x.p.pos, x: Math.round(x.x * 10) / 10, z: Math.round(x.z * 10) / 10, po: x.pose, r: Math.round(x.run || 0), c: x.chase ? 1 : 0, co: x.cover ? 1 : 0 });
      }
      for (var j = 0; j < P.runners.length; j++) {
        var rr = P.runners[j];
        if (rr.out) continue;            /* 아웃된 주자만 뺀다 */
        /* 베이스에 닿아 멈춘 주자(done)와 홈을 밟은 주자(scored)도 보낸다 —
           전에는 둘 다 빠져서 수비 화면에서 주자가 사라졌다(홈런 트롯 때 수비 화면에 주자가 아무도 없었다). */
        r.push({
          f: rr.from | 0, b: (rr.base | 0) || 0, u: Math.round((rr.u || 0) * 100) / 100,
          n: rr.p ? rr.p.n : '', k: rr.id || ('r' + j)
        });
      }
    } catch (e) { }
    var b = null;
    try {
      if (P.throw) { var tp = throwPos(); b = { x: tp.x, z: tp.z, h: tp.h || 1 }; }
      else if (P.ball) b = { x: P.ball.x, z: P.ball.z, h: P.ball.h };
      else if (P.loose) b = { x: P.loose.x, z: P.loose.z, h: P.loose.h };
    } catch (e) { }
    return {
      t: Math.round((P.t || 0) * 100) / 100, ph: P.phase, ty: P.type,
      b: b, f: f, r: r, v: (P.verdict && P.verdict.txt) ? P.verdict.txt : '',
      outs: G.outs, sc: [G.sc.A, G.sc.B], cnt: [G.balls, G.strikes]
    };
  }
  function sendSnap() {
    if (!M.active || G.off !== 'A') return;      /* 타구 장면의 정본은 공격 측 */
    send({ t: 'snap', to: M.oppId, s: snapOut() });
  }
  /* 도루 중 스냅샷 — 수비(호스트)가 주자·포수 송구를 그리는 동안 공격 측도 같은 장면을 본다 */
  function stealSnapOut() {
    var S = G.steal, r = [], b = null;
    if (!S) return null;
    for (var i = 0; i < S.entries.length; i++) {
      var e = S.entries[i];
      r.push({ f: e.from | 0, b: e.to | 0, u: Math.round((e.u || 0) * 100) / 100, n: e.r.p ? e.r.p.n : '', k: 's' + e.id });
    }
    try {
      if (S.throw) {
        var u = (S.t - S.throw.startAt) / S.throw.dur;
        if (u > 0 && u < 1 && typeof stealThrowPos === 'function') b = stealThrowPos(S.throw, u);
      }
    } catch (e) { }
    return { t: Math.round(S.t * 100) / 100, ph: 'rolling', ty: 'steal', b: b, f: [], r: r, v: '', outs: G.outs, sc: [G.sc.A, G.sc.B], cnt: [G.balls, G.strikes] };
  }
  function snapTick(dt) {                  /* 훅: 프레임마다(공격=플레이 정본) */
    if (!M.active) return;
    /* 스냅은 '실제 시간' 기준으로도 간격을 둔다 — G.speed 가 높을 때(테스트) 0.17초 게임 시간이
       한 프레임이 되어 초당 수십 통이 나가면 broadcast 가 밀리거나 유실된다. */
    var realGap = nowMs() - (M.lastSnapMs || 0);
    if (G.off === 'A' && !P.active && G.steal) {     /* 도루 장면도 상대에게 보여 준다 */
      SNAP_ACC += dt;
      if (SNAP_ACC >= SNAP_EVERY && realGap >= 45) {
        SNAP_ACC = 0; M.lastSnapMs = nowMs();
        var ss = stealSnapOut();
        if (ss) send({ t: 'snap', to: M.oppId, s: ss });
      }
      return;
    }
    if (G.off !== 'A' || !P.active) { SNAP_ACC = 0; return; }
    SNAP_ACC += dt;
    if (SNAP_ACC >= SNAP_EVERY && realGap >= 45) { SNAP_ACC = 0; M.lastSnapMs = nowMs(); sendSnap(); }
  }
  /* 도루가 끝난 뒤 — 공격(정본)은 결과 상태를 보내고, 수비는 미러 화면을 내린다 */
  function afterStealEnd() {
    if (!M.active) return;
    M.qSteal = [];
    if (G.off === 'A') { setTimeout(function () { if (M.active && G.off === 'A') sendState(); }, 80); }
    else if (P.active) setTimeout(function () { if (M.active && G.off === 'B') endMirrorPlay(); }, 320);
  }
  function mirStep() {
    var n = nowMs();
    var d = MIR.last ? (n - MIR.last) / 1000 : 0.24;
    if (!isFinite(d) || d <= 0) d = 0.24;
    MIR.last = n;
    MIR.dur = Math.max(0.10, Math.min(0.45, d));
    MIR.t = 0;
  }
  function mirFielder(f) {
    var m = MIR.f[f.p.pos];
    if (!m) { m = MIR.f[f.p.pos] = { x: f.x, z: f.z, tx: f.x, tz: f.z }; }
    m.x = f.x; m.z = f.z;
    return m;
  }
  function onSnap(m) {
    if (!m.s || G.off !== 'B') return;    /* 수비 측이 공격 측 장면을 재생한다 */
    /* 다음 투구를 준비 중인데 지난 장면의 스냅이 늦게 도착하면 무시한다 —
       늦은 스냅이 미러 플레이를 다시 열어 대기 중인 투구를 지우던 문제 (2026-12-11.3) */
    if (pitchArmed()) return;
    if (!P.active && M.mirEndAt && nowMs() - M.mirEndAt < 1200) return;
    if (!P.active) startMirrorPlay();
    var s = m.s;
    MIRW = nowMs();
    mirStep();
    P.t = s.t || 0;
    P.phase = 'flight';
    if (s.ty) P.type = s.ty;
    if (s.b) {
      if (MIR.fresh || !P.ball) {
        /* 플레이 첫 스냅샷 — 그 자리에 그대로 (역방향 보간 금지) */
        P.ball = { x: s.b.x, z: s.b.z, h: s.b.h };
        MIR.ball = { x: s.b.x, z: s.b.z, h: s.b.h, tx: s.b.x, tz: s.b.z, th: s.b.h };
        MIR.fresh = false;
        MIR.t = 0; MIR.last = 0;
      } else {
        var pb = P.ball;
        MIR.ball = { x: pb.x, z: pb.z, h: pb.h, tx: s.b.x, tz: s.b.z, th: s.b.h };
      }
    } else { MIR.ball = null; MIR.fresh = false; P.ball = null; FSCENE.ball = null; }
    var seen = {};
    if (s.f) for (var i = 0; i < s.f.length; i++) {
      var d = s.f[i], f = null;
      for (var k = 0; k < G.fielders.length; k++) if (G.fielders[k].p.pos === d.p) { f = G.fielders[k]; break; }
      if (!f) continue;
      seen[d.p] = 1;
      var mm = mirFielder(f);
      mm.tx = d.x; mm.tz = d.z;
      f.pose = d.po || 'idle'; f.run = d.r || 0;
      f.chase = !!d.c; f.cover = !!d.co; f.flip = d.x > 0;
    }
    /* 이번 패킷에 없는 야수 = 제자리 — 서 있던 자리로 걸어 돌아간다 */
    for (var q = 0; q < G.fielders.length; q++) {
      var ff = G.fielders[q];
      if (!ff || seen[ff.p.pos]) continue;
      if (Math.abs(ff.x - ff.hx) > 0.4 || Math.abs(ff.z - ff.hz) > 0.4) {
        var m2 = mirFielder(ff);
        m2.tx = ff.hx; m2.tz = ff.hz;
        ff.pose = 'idle'; ff.run = 0; ff.chase = false; ff.cover = false;
      }
    }
    if (s.r) {
      var list = [];
      for (var j = 0; j < s.r.length; j++) {
        var qq = s.r[j], key = qq.k || ('x' + j);
        var run = RR[key];
        if (!run) {
          run = { id: key, p: findRunner(qq.n), base: qq.b || 0, from: qq.f || 0, u: qq.u || 0, dir: 1, run: 0, _u: qq.u || 0, _tu: qq.u || 0 };
          RR[key] = run;
        }
        /* 베이스가 바뀐 순간(한 루를 밟음)은 보간하지 않고 바로 맞춘다 — 뒤로 미끄러지는 것처럼 보이지 않게 */
        if (run.from !== qq.f || run.base !== qq.b) { run._u = qq.u || 0; run.u = qq.u || 0; }
        else { run._u = run.u; run._tu = qq.u || 0; }
        run.from = qq.f; run.base = qq.b;
        list.push(run);
      }
      P.runners = list;
    }
    /* 아웃은 타구 판정 정본(공격)을 따른다. 카운트는 투구 정본(이 화면)이 이미 맞으므로
       공격 측이 한 박자 늦게 보낸 값으로 되돌리지 않는다. */
    if (s.outs != null && s.outs !== G.outs) G.outs = s.outs;
    applyScore(s.sc);
    if (s.v && s.v !== M.lastVerdict) {
      M.lastVerdict = s.v;
      try { banner('판정', s.v); } catch (e) { }
    }
    /* 상태 패킷마다 updateHud 전체(얼굴 SVG 등)를 다시 그리면 모바일에서 프레임이 끊긴다 */
    try { (window.updateHudFast || updateHud)(); } catch (e) { }
  }
  function findRunner(name) {
    try {
      var t = teamOf(G.off);            /* 지금 공격(주루)하는 팀의 선수 */
      var ps = t.players || [];
      for (var i = 0; i < ps.length; i++) if (ps[i].n === name) return ps[i];
      var b = (t.bench || []);
      for (var j = 0; j < b.length; j++) if (b[j].n === name) return b[j];
      return batterOf(G.off);
    } catch (e) { return null; }
  }
  function startMirrorPlay() {
    RR = {}; M.lastVerdict = '';
    MIR.f = {}; MIR.ball = null; MIR.t = 1; MIR.last = 0;
    MIRW = nowMs();
    /* 새 플레이의 첫 스냅샷은 보간하지 않고 그 자리에 그대로 놓는다.
       전에는 직전 플레이의 공 위치(예: 홈런 뒤 담장 밖)에서 새 타구 위치로
       보간해 공이 담장에서 홈으로 거꾸로 날아오는 장면이 생겼다 (2026-12-10.13). */
    MIR.fresh = true;
    P.ball = null;
    P.active = true; P.t = 0; P.phase = 'flight'; P.type = '';
    P.hit = P.hit || {}; P.chaser = null; P.throw = null; P.verdict = null;
    P.outsOnPlay = 0; P.endAt = 0;
    /* 첫 스냅이 오기 전(0.1~0.3초)에도 베이스에 서 있던 주자를 그대로 보여 준다 —
       전에는 이 사이 주자가 화면에서 통째로 사라졌다 */
    P.runners = [];
    try {
      for (var i = 0; i < G.runners.length; i++) {
        var r = G.runners[i];
        if (!r || !(r.base >= 1 && r.base <= 3)) continue;
        P.runners.push({ id: 'seed' + i, p: r.p, from: r.base | 0, base: r.base | 0, u: 0, done: true, out: false, scored: false, dir: 1 });
      }
    } catch (e) { }
    G.phase = 'play';
    G.view = 'field'; G.viewFade = 1;
    FSCENE.trail = []; FSCENE.dust = []; FSCENE.sparks = [];
    try { showThrowPad(false); } catch (e) { }
  }
  function endMirrorPlay() {
    P.active = false; P.runners = []; FSCENE.ball = null; RR = {};
    MIR.f = {}; MIR.ball = null; MIR.t = 1; MIR.fresh = true; MIRW = 0;
    M.mirEndAt = nowMs();
    /* 미러 플레이가 끝나면 야수의 남은 추격·커버 플래그를 끄고 자기 자리로 돌려보낸다.
       스냅샷의 chase/cover 가 마지막으로 켜진 채 남아 야수가 엉뚱한 자리에 서 있던 문제 (신고 39) */
    try {
      for (var i = 0; i < G.fielders.length; i++) {
        var f = G.fielders[i];
        if (!f) continue;
        if (f.chase || f.cover) { f.chase = false; f.cover = false; f.role = ''; }
        f.tx = f.hx; f.tz = f.hz; f.retHome = true;
      }
    } catch (e) { }
    /* 수비가 구종·코스를 정하고 투구를 기다리는 중이면 판을 'ready' 로 되돌리지 않는다 —
       늦게 끝난 미러 플레이가 준비 동작을 지워 그 공이 사라졌다 (BUILD 2026-12-11.3) */
    if (!pitchArmed()) { G.phase = 'ready'; G.view = 'bat'; }
    M.waitT = nowMs();
    try { updateHud(); } catch (e) { }
  }
  /* 내가 지금 '구종·코스를 정했고 아직 던지지 않은' 상태인가 */
  function pitchArmed() { return !!(M.active && G.off === 'B' && M.pvSeq); }

  /* 경기 상태 — 스코어·아웃·카운트·주자·타순·이닝·이닝별 점수 (공격 측 = 기록 정본) */
  function stateOut(withStats) {
    return {
      t: 'state', to: M.oppId,
      st: {
        inn: G.inning, top: G.top ? 1 : 0, outs: G.outs, b: G.balls, s: G.strikes,
        scA: G.sc.A, scB: G.sc.B, iA: G.idx.A, iB: G.idx.B,
        bases: baseList(), over: G.over ? 1 : 0, ending: G.ending ? 1 : 0,
        hs: [G.hs.A, G.hs.B], err: [G.err.A, G.err.B], ks: [G.ks.A, G.ks.B],
        line: lineOut(), hc: G.halfClosed ? 1 : 0,
        st: withStats ? statPack() : undefined,
        ph: G.phase, bat: (function () { try { return batterOf(G.off).n; } catch (e) { return ''; } })()
      }
    };
  }
  function sendState(withStats) {
    if (!M.active) return;
    if (G.off === 'A') sendR(stateOut(withStats), STATE_EXTRA, 260);     /* 기록의 정본(공격 측)만 상태를 보낸다 */
  }
  /* 투구 판정 정본(수비 측)이 보내는 가벼운 상태 — 카운트·아웃·타순만.
     타구 결과(점수·안타·이닝별 점수)는 공격 측이 보내므로 서로 덮어쓰지 않는다. */
  function metaOut() {
    return {
      t: 'meta', to: M.oppId,
      st: {
        b: G.balls | 0, s: G.strikes | 0, outs: G.outs | 0,
        iB: idxOf(G.off), iP: idxOf(other(G.off)), bat: batName(),
        ksP: G.ks[other(G.off)] | 0, inn: G.inning, top: G.top ? 1 : 0,
        ps: pstatPack(), bb: baseList(), sc: [G.sc.A, G.sc.B], at: M.bpAt | 0
      }
    };
  }
  function sendMeta() { if (M.active && G.off === 'B') send(metaOut()); }
  /* 카운트·아웃이 방금 바뀐 순간 바로 알린다 — 220ms 감시 주기를 기다리지 않아
     공격 화면의 볼카운트가 한 박자 늦게 보이지 않는다 */
  function metaNow() {
    if (!M.active || G.off !== 'B') return;
    M.lastMetaAt = nowMs();
    send(metaOut());
  }
  function metaTag() {
    try {
      return G.inning + (G.top ? '초' : '말') + '|' + G.outs + '|' + G.balls + G.strikes + '|' +
        G.idx.A + ',' + G.idx.B + '|' + (G.ks[other(G.off)] | 0) + '|' + psTag();
    } catch (e) { return String(nowMs()); }
  }
  function onMeta(m) {
    var s = m.st;
    if (!s || G.off !== 'A') return;      /* 공격 측이 수비 측의 투구 판정을 받아들인다 */
    if (m.ps || s.ps) { try { applyPstat(s.ps || m.ps); } catch (e) { } }
    if (P.active) return;                 /* 플레이 중에는 내 기록이 우선 */
    /* 주자 목록 수리 — 볼넷·폭투 패킷이 유실돼도 4초 안에 다시 맞춘다 */
    if (s.bb && !G.steal) {
      var tg = baseTag(s.bb);
      if (tg !== baseTag(baseList())) { applyBases(s.bb); M.bpAt = Math.max(M.bpAt | 0, s.at | 0); }
    }
    if (s.sc) applyScore(s.sc);      /* 밀어내기·폭투 득점도 여기서 수리된다 */
    var moved = false;
    if (s.b !== undefined) { if (G.balls !== (s.b | 0)) moved = true; G.balls = s.b | 0; }
    if (s.s !== undefined) { if (G.strikes !== (s.s | 0)) moved = true; G.strikes = s.s | 0; }
    if (s.outs !== undefined && G.outs !== (s.outs | 0)) { G.outs = s.outs | 0; moved = true; }
    if (s.iB !== undefined) { if (G.idx[G.off] !== (s.iB | 0)) moved = true; G.idx[G.off] = s.iB | 0; }
    if (s.iP !== undefined) G.idx[other(G.off)] = s.iP | 0;
    if (s.ksP !== undefined) G.ks[other(G.off)] = Math.max(G.ks[other(G.off)] | 0, s.ksP | 0);
    if (moved) { try { (window.updateHudFast || updateHud)(); } catch (e) { } }
  }
  /* 상대가 보낸 경기 상태.
     · 공격 측은 언제나 호스트(수비 측)의 상태를 따른다.
     · 수비 측(호스트)도 '반이닝이 다른' 상태만은 받아들인다 — 내가 교대를 놓쳐도
       상대가 새 반이닝을 알려 오면 그쪽이 정본이다 (BUILD 2026-12-10.9). */
  /* 반이닝 순번 — 앞으로만 갈 수 있다. 1회초=0, 1회말=1, 2회초=2 …
     늦게 도착한 과거 반이닝 패킷이 지금 반이닝을 덮으면 양쪽이 서로를 되돌리는
     무한 진동(데드락)이 생겼다 (8차 보고 N8-2). */
  function halfIdxOf(inn, top) { return (inn | 0) * 2 + (top ? 0 : 1); }
  function halfIdxCur() { return halfIdxOf(G.inning, G.top); }
  function onState(m) {
    var s = m.st;
    if (!s) return;
    var hNew = halfIdxOf(s.inn, s.top), hCur = halfIdxCur();
    if (hNew < hCur) { mergeLine(s.line); return; }  /* 과거 반이닝은 흐름을 되돌리지 않는다 (점수판만 보충) */
    if (G.off === 'A' && hNew === hCur) return;     /* 기록 정본(공격 측)은 같은 반이닝 상태를 받지 않는다 */
    adoptState(s);
  }
  function onHalf(m) {
    var s = m.st;
    if (!s) return;
    if (s.st) applyStats(s.st);
    var hNew = halfIdxOf(s.inn, s.top), hCur = halfIdxCur();
    if (hNew <= hCur) {
      /* 이미 같은/더 앞선 반이닝이면 늦은 교대 패킷이다 — 흐름은 무시하되
         점수·이닝별 점수는 받아 둔다 (박스스코어 빈칸 방지 · N9-1) */
      applyScore([s.scA, s.scB]);
      mergeLine(s.line);
      M.halfFrom = '';
      /* 2라운드(12-25): 수비측이 3아웃으로 반이닝을 마감해 보낸 패킷(m.closed)이면
         공격 화면의 주자 표시도 그 자리에서 비운다. 전에는 교대 패킷(약 1.4초 뒤)까지
         주자가 남아 있어 수비 화면과 달랐다. */
      if (m.closed && !P.active) {
        if (G.runners && G.runners.length) {
          G.runners = [];
          G.steal = null; G.stealPlans = [];
          try { buildMini(false); } catch (e) { }
          try { updateHud(); } catch (e) { }
        }
      }
      return;
    }
    adoptState(s);
  }

  /* 반이닝 교대가 확정된 뒤 양쪽이 같은 (이닝·초말) 로 서게 한다.
     교대를 '아는' 쪽(방금 수비를 마친 팀)이 이 패킷을 여러 번 보내고,
     받는 쪽은 반이닝이 다르면 무조건 받아들인다. */
  function halfOut(auth, closed) {
    var st = {
      inn: G.inning, top: G.top ? 1 : 0, outs: 0, b: 0, s: 0, bases: [], over: G.over ? 1 : 0, ph: 'ready', bat: '',
      /* 점수·타순·이닝별 점수는 양쪽이 같은 값을 갖도록 늘 싫어 보낸다 (받는 쪽은 최댓값으로 맞춘다) */
      scA: G.sc.A, scB: G.sc.B, iA: G.idx.A, iB: G.idx.B, line: lineOut(), st: statPack()
    };
    return { t: 'half', to: M.oppId, st: st, pi: M.pi, auth: auth ? 1 : 0, closed: closed ? 1 : 0 };
  }
  function announceHalf() {
    if (!M.active) return;
    /* 교대를 아는 쪽이 점수·이닝별 점수까지 실어 보낸다 (양쪽 박스스코어 일치 · N9-1) */
    sendR(halfOut(1), 3, 240);
    if (G.off === 'A') setTimeout(function () { if (M.active) sendState(); }, 60);
  }
  /* 수비(투구) 측이 어떤 이유로든(삼진 3아웃 포함) 반이닝을 마감한 순간 — 이닝별 점수를 바로 알린다.
     교대 패킷(1.4초 뒤 startHalf)까지 기다리면 공격 화면의 이닝 칸이 그동안 비어 있어 두 화면의
     점수판이 1.5초쯤 달라 보였다. 같은 반이닝 패킷이라 받는 쪽은 흐름을 바꾸지 않고 점수판만 채운다
     (onHalf 의 hNew <= hCur 가지). */
  function lineChanged() {
    if (!M.active || G.over || G.off !== 'B') return;
    sendR(halfOut(1, true), 1, 200);
  }

  function adoptState(s) {
    var sInn = s.inn | 0, sTop = !!s.top;
    if (s.st) applyStats(s.st);
    /* 팀 기록(안타·탈삼진·실책)도 패킷마다 큰 값으로 맞춘다 —
       결과 판 한 건이 유실되면 R/H/E 칸이 1씩 어긋났다 (.15) */
    try {
      if (s.hs) { G.hs.B = Math.max(G.hs.B | 0, s.hs[0] | 0); G.hs.A = Math.max(G.hs.A | 0, s.hs[1] | 0); }
      if (s.err) { G.err.B = Math.max(G.err.B | 0, s.err[0] | 0); G.err.A = Math.max(G.err.A | 0, s.err[1] | 0); }
      if (s.ks) { G.ks.B = Math.max(G.ks.B | 0, s.ks[0] | 0); G.ks.A = Math.max(G.ks.A | 0, s.ks[1] | 0); }
    } catch (e) { }
    var halfChanged = (sInn !== G.inning) || (sTop !== G.top);
    if (halfChanged) {
      /* 떠나는 반이닝의 점수는 투구 측(교대를 아는 쪽)이 이미 마감해 보내 왔다 —
         그 점수판을 그대로 받는다 (9차 보고 N9-1). */
      G.inning = sInn; G.top = sTop;
      G.outs = 0; G.balls = 0; G.strikes = 0;
      applyScore([s.scA, s.scB]);
      mergeLine(s.line);
      if (s.iA !== undefined && s.iA !== null) { G.idx.A = s.iB | 0; G.idx.B = s.iA | 0; }
      G.runners = [];
      G.steal = null; G.stealPlans = [];
      G.squeezeGo = null; G.cpuBunt = false; G.pickoffFx = null; G.armSpec = null;
      G.off = (G.top === G.userTop) ? 'A' : 'B';
      G.halfBase = G.sc[G.off];
      G.halfClosed = false;
      if (M.halfT) { clearTimeout(M.halfT); M.halfT = 0; }   /* 늦은 자체 교대 예약 취소 (N8-2) */
      M.lastPi = 0;                     /* 새 반이닝은 플레이 번호를 새로 센다 */
      M.lastVerdict = '';
      endMirrorPlay();
      beginRemoteHalf(s);
      plog('half', { t: 'adopt', st: s });
      return;
    }
    G.inning = sInn; G.top = sTop;
    G.outs = s.outs | 0;
    applyScore([s.scA, s.scB]);
    mergeLine(s.line);
    if (s.iA !== undefined && s.iA !== null) { G.idx.A = s.iB | 0; G.idx.B = s.iA | 0; }
    var newOff = (G.top === G.userTop) ? 'A' : 'B';
    var offChanged = (newOff !== G.off);
    G.off = newOff;
    /* halfClosed 는 반이닝 시작(startHalf/교대)에서만 리셋한다.
       반이닝 도중 상태 패킷마다 리셋하면 이미 마감한 점수판을 다시 닫아 이닝 칸이 하나 더 생긴다 (N9-1). */
    G.balls = s.b | 0; G.strikes = s.s | 0;
    /* 주자 */
    if (!P.active) buildMirrorRunners(s.bases || []);
    if (offChanged) {
      endMirrorPlay();
      G.runners = [];
      G.balls = 0; G.strikes = 0; G.outs = 0;
      G.steal = null; G.stealPlans = [];
      G.halfBase = G.sc[G.off];
      G.halfClosed = false;
      beginRemoteHalf(s);
      return;
    }
    if (s.over && !G.over) { finishRemote(); return; }
    /* 반이닝 진행 중 카운트/아웃/타순 반영 — 날아오는 공은 건드리지 않는다 */
    if (P.active && s.ph !== 'play') endMirrorPlay();
    /* 'ball' 은 방금 타석이 끝나 카운트를 정리하는 짧은 사이(post-pitch pause)다.
       여기서 'ready' 로 되돌리면 삼진 직후에 또 던질 수 있게 되어 아웃이 더 세어졌다. */
    if (!P.active && G.phase !== 'pitch' && G.phase !== 'contact' && G.phase !== 'windup' && G.phase !== 'ball') {
      G.phase = 'ready'; G.pitch = null; G.view = 'bat';
    }
    if (s.bat && s.bat !== M.lastBat) { M.lastBat = s.bat; M.waitT = nowMs(); }
    try { updateHud(); } catch (e) { }
  }
  function buildMirrorRunners(bases) {
    var out = [], ps = [];
    try { ps = teamOf(G.off).players || []; } catch (e) { }
    for (var i = 0; i < (bases || []).length; i++) {
      var x = bases[i];
      var b = (x && typeof x === 'object') ? (x.b | 0) : (x | 0);
      var nm = (x && typeof x === 'object') ? x.n : '';
      var ix = (x && typeof x === 'object') ? (x.x | 0) : -1;
      if (b < 1 || b > 3) continue;
      /* 이름이 실려 오면 그 선수를 그대로 세운다 — 전에는 베이스 번호만 받아
         타순과 무관한 선수(예: 1루 주자가 늘 같은 이름)로 보였다. */
      var pl = (ix >= 0 && ix < ps.length && ps[ix] && (!nm || ps[ix].n === nm)) ? ps[ix] : findRunner(nm);
      out.push({ id: 'm' + b + '-' + i, base: b, from: b, u: 1, done: true, p: pl || findRunnerAtBase(b) });
    }
    G.runners = out;
    try { buildMini(false); } catch (e) { }
  }
  function findRunnerAtBase(b) {
    try {
      var ps = (teamOf(G.off).players) || [];
      var i = 0;
      for (i = 0; i < ps.length; i++) if (ps[i].pos === 'DH') continue;
      return ps[(b - 1) % ps.length] || ps[0];
    } catch (e) { return null; }
  }
  /* 3아웃을 내 쪽에서 먼저 셌을 때의 교대(playend 가 유실돼도 진행되게 하는 보조 경로).
     호스트의 상태가 오면 그쪽이 정본이므로 adoptState 가 다시 맞춘다. */
  function selfHalfChange() {
    if (!M.active || G.over) return;
    if (M.halfT) { clearTimeout(M.halfT); M.halfT = 0; }
    closeHalfLocal();                    /* 떠나는 반이닝의 점수를 남긴다 (N9-1) */
    if (G.top) G.top = false;
    else { G.inning++; G.top = true; }
    G.outs = 0; G.balls = 0; G.strikes = 0; G.runners = [];
    G.steal = null; G.stealPlans = []; G.squeezeGo = null; G.cpuBunt = false;
    G.off = (G.top === G.userTop) ? 'A' : 'B';
    G.halfBase = G.sc[G.off]; G.halfClosed = false;
    M.lastPi = 0;
    beginRemoteHalf({ inn: G.inning, top: G.top ? 1 : 0 });
    /* 새 반이닝의 수비 팀이 되었으면 내가 투구 정본이다 — 상태를 알린다. */
    sendR(halfOut(0), 3, 240);
    if (G.off === 'A') setTimeout(function () { if (M.active) sendState(); }, 80);
  }
  function scheduleSelfHalf(msg) {
    if (!M.active || G.over) return;
    if (M.halfT) return;                 /* 이미 예약됨 */
    M.halfT = setTimeout(function () {
      M.halfT = 0;
      if (M.active && !G.over) selfHalfChange();
    }, 2100);
  }
  function beginRemoteHalf(s) {
    /* 상대(정본)가 알려 준 반이닝 시작 상태로 내 판을 맞춘다 */
    try {
      G.phase = 'ready'; G.view = 'bat'; G.pitch = null;
      P.active = false; P.runners = [];
      M.pvGotAt = 0; M.pvGotWait = 0;
      cancelPrep();
      G.halfHits = 0; G.lastHalf = null; G.dashFrom = null;
      G.replay = null; G.callFx = null;
      showThrowPad(false);
      M.waitT = nowMs();
      buildFielders();
      try { buildActs(); } catch (e) { }
      updateHud();
      patchHudNames();
      banner('공수 교대', G.inning + '회 ' + (G.top ? '초' : '말') + ' · ' + (G.off === 'A' ? '우리 공격' : '우리 수비'), '');
      /* 공수교대마다 5초 오류 신고 안내 (지시 49·50 · BUILD 2026-12-21.1) */
      try { if (window.BYB_HOOKS && window.BYB_HOOKS.reportPromo) window.BYB_HOOKS.reportPromo(); } catch (e) { }
      if (G.off === 'B') {
        setTimeout(function () { try { banner('수비!', '존을 끌어 조준 · 떼면 투구 · 야수를 탭해 대시'); } catch (e) { } }, 700);
      }
    } catch (e) { }
  }
  function finishRemote() {
    /* 상대가 보낸 최종 스코어로 내 결과 판을 띄운다 */
    try {
      if (G.over) return;
      G.phase = 'over';
      try { gameOver(); } catch (e) { }
    } catch (e) { }
  }

  /* ---------------- 이벤트 훅 ---------------- */
  function afterPlayStart() {              /* 훅: startPlay 끝 — 공격(플레이 정본)이 장면을 알린다 */
    if (!M.active) return;
    if (G.off !== 'A') return;
    SNAP_ACC = 0;
    MIRW = nowMs();
    sendSnap();
  }
  function afterPlayEnd(info) {            /* 훅: endPlay 끝 — 공격 측이 결과를 확정해 보낸다 */
    if (!M.active) return;
    if (G.off !== 'A') return;
    M.pi++;
    /* 플레이가 길어져도 투구 대기 시계는 새로 시작한다 —
       전에는 긴 플레이 뒤에 다음 투구를 기다리는 시간까지 누적돼 바로 기권으로 끝났다 (.15) */
    M.waitT = nowMs(); M.warned = 0;
    var bases = [];
    try {
      for (var i = 0; i < G.runners.length; i++) {
        var r = G.runners[i];
        if (r && !r.out && !r.scored && r.base >= 1 && r.base <= 3) bases.push({ b: r.base | 0, n: (r.p && r.p.n) || '' });
      }
    } catch (e) { }
    var halfEnd = (G.outs | 0) >= 3 || !!(info && info.half);
    sendR({
      t: 'playend', to: M.oppId, pi: M.pi,
      ty: (P && P.type) || '', runs: (info && info.runs) | 0, outs: G.outs | 0,
      sc: [G.sc.A, G.sc.B], hr: G.hr | 0,
      hs: [G.hs.A, G.hs.B], err: [G.err.A, G.err.B], ks: [G.ks.A, G.ks.B],
      idx: [G.idx.A, G.idx.B], bases: bases, line: lineOut(),
      st: statPack(),
      halfEnd: halfEnd ? 1 : 0, over: G.over ? 1 : 0
    }, 1, 300);
    sendSnap();
    sendState(true);
  }
  function onPlayEndMsg(m) {
    M.rx.playend = (M.rx.playend || 0) + 1;
    if (G.off !== 'B') return;               /* 수비 측이 공격의 결과를 받는다 */
    if (m.pi && m.pi <= M.lastPi) return;    /* 중복 수신 */
    if (m.pi) M.lastPi = m.pi;
    /* 수비 측: 공격이 확정한 점수·아웃·주자·기록을 그대로 맞춘다 (양쪽 결과가 갈리지 않게) */
    try {
      var ty = m.ty || '';
      var isHit = ty === 'hr' || ty === 'single' || ty === 'double' || ty === 'triple';
      var prevOuts = G.outs | 0;
      applyScore(m.sc);
      if (m.outs !== undefined && m.outs !== null) G.outs = m.outs | 0;
      if (m.hs) { G.hs.A = Math.max(G.hs.A | 0, m.hs[1] | 0); G.hs.B = Math.max(G.hs.B | 0, m.hs[0] | 0); }
      if (m.err) { G.err.A = Math.max(G.err.A | 0, m.err[1] | 0); G.err.B = Math.max(G.err.B | 0, m.err[0] | 0); }
      if (m.ks) { G.ks.A = Math.max(G.ks.A | 0, m.ks[1] | 0); G.ks.B = Math.max(G.ks.B | 0, m.ks[0] | 0); }
      if (m.idx) { G.idx.A = m.idx[1] | 0; G.idx.B = m.idx[0] | 0; }
      mergeLine(m.line);
      /* 남은 주자를 공격이 확정한 자리에 그대로 세운다 */
      if (m.bases) {
        var out = [];
        for (var i = 0; i < m.bases.length; i++) {
          var bb = m.bases[i];
          if (!bb || !bb.b) continue;
          out.push({ id: 'mb' + bb.b + '-' + i, base: bb.b | 0, from: bb.b | 0, u: 1, done: true, p: findRunner(bb.n) });
        }
        G.runners = out;
      }
      if (!m.halfEnd) { G.balls = 0; G.strikes = 0; }
      /* 내 투수 기록의 정본은 이 화면(투구 측)이다 — 상대 타구의 피안타·실점·아웃을 여기서 더한다.
         삼진·볼넷·투구 수는 투구할 때 이미 셌다. 전에는 타구 결과가 빠져 결과 판의
         '최우수 투수'가 양쪽에서 다른 투수·다른 이닝으로 보였다 (.15). */
      try {
        var pd = G.pitcher ? pstatOf(G.pitcher) : null;
        if (pd) {
          var dOut = (G.outs | 0) - prevOuts;
          if (dOut > 0) pd.outs = (pd.outs | 0) + dOut;
          if (isHit) pd.h = (pd.h | 0) + 1;
          pd.r = (pd.r | 0) + (m.runs | 0);
        }
      } catch (e) { }
      if (m.st) applyStats(m.st);
      try { updateHud(); } catch (e) { }
      var txt = ty === 'hr' ? '홈런!' : ty === 'single' ? '안타' : ty === 'double' ? '2루타' : ty === 'triple' ? '3루타'
        : ty === 'flyout' ? '뜬공 아웃' : ty === 'ground' ? '땅볼 아웃' : ty === 'out' ? '아웃' : '';
      if (m.runs) banner(txt + ' ' + m.runs + '점', '스코어 ' + G.sc.A + ' : ' + G.sc.B);
      else if (txt) banner(txt, '');
      beep(m.runs ? 'cheer' : isHit ? 'safe' : 'out');
    } catch (e) { }
    M.lastVerdict = '';
    /* 3라운드(12-25): 수비측 미러 종료 꼬리 단축 — 마지막 스냅샷의 보간이 끝나면(보통 0.10~0.17초)
       바로 미러를 내린다. 전에는 500/700ms 를 기다려 수비측 화면이 공격측보다 0.7~1.0초 길었다. */
    var mirLeft = 120;
    try { mirLeft = Math.max(0, ((MIR.dur || 0.12) - (MIR.t || 0)) * 1000); } catch (e) { }
    /* 4라운드(12-25): 3아웃(halfEnd) 꼬리 소폭 단축 — 440 → 340ms.
       교대(endHalf) 타이머는 playend + 700ms 그대로라 미러 종료 뒤 360ms 여유가 남는다. */
    var mirWait = m.halfEnd ? 340 : Math.round(Math.min(240, mirLeft + 90));
    setTimeout(function () { if (M.active && P.active) endMirrorPlay(); }, mirWait);
    repaintOver();
    M.waitT = nowMs(); M.warned = 0;
    /* 갱신된 내 투수 기록(피안타·실점·이닝)을 바로 상대에게 알린다 — 결과 판 수치 일치 */
    setTimeout(function () { if (M.active && G.off === 'B') send(metaOut()); }, 60);
    if (m.halfEnd) {
      /* 3아웃 — 교대는 수비(투구) 측이 몰고 간다. 플레이 장면이 끝난 뒤 엔진의 endHalf 를 부른다. */
      setTimeout(function () {
        if (!M.active || G.off !== 'B' || G.over) return;
        if ((G.outs | 0) < 3) return;
        try {
          if (window.BYB_HOOKS && window.BYB_HOOKS.endHalf) window.BYB_HOOKS.endHalf();
          else scheduleSelfHalf(m);
        } catch (e) { }
      }, 700);
    }
  }
  function afterHalfStart() {              /* 훅: startHalf 끝(호스트) */
    if (!M.active) return;
    M.waitT = nowMs(); M.lastOff = G.off; M.lastBat = ''; M.warned = 0;
    M.lastPi = 0;
    /* 교대를 아는 쪽은 상대에게 새 반이닝을 확실히 알린다 —
       새 반이닝의 수비 팀(방금 공격하던 쪽)이 아직 모르면 여기서 깨어난다. */
    announceHalf();
  }
  function afterGameOver() {               /* 훅: gameOver 안에서 */
    if (!M.active) return;
    send({ t: 'end', to: M.oppId, sc: [G.sc.A, G.sc.B], line: lineOut(),
      hs: [G.hs.A, G.hs.B], err: [G.err.A, G.err.B], ks: [G.ks.A, G.ks.B],
      st: statPack(), ps: pstatPack() });
    finishLocalMatch();
  }
  function onEndMsg(m) {
    if (G.over) return;
    try {
      applyScore(m.sc);
      mergeLine(m.line);
      if (m.st) applyStats(m.st);
      if (m.ps) applyPstat(m.ps);
      repaintOver();
      if (m.hs) { G.hs.A = Math.max(G.hs.A | 0, m.hs[1] | 0); G.hs.B = Math.max(G.hs.B | 0, m.hs[0] | 0); }
      if (m.err) { G.err.A = Math.max(G.err.A | 0, m.err[1] | 0); G.err.B = Math.max(G.err.B | 0, m.err[0] | 0); }
      if (m.ks) { G.ks.A = Math.max(G.ks.A | 0, m.ks[1] | 0); G.ks.B = Math.max(G.ks.B | 0, m.ks[0] | 0); }
      G.phase = 'over';
      gameOver();
      try { if (window.BYB_HOOKS && window.BYB_HOOKS.paintOver) window.BYB_HOOKS.paintOver(); } catch (e) { }
    } catch (e) { }
  }
  function finishLocalMatch() {
    /* 결과 판이 뜬 뒤 칩을 정리 */
    setTimeout(function () {
      M.active = false;
      clearInterval(M.hbT); clearInterval(M.watchT);
      paintChip();
    }, 1200);
  }
  function onResign(m) { abortMatch(M.oppNick + '님이 기권했습니다'); }

  /* ---------------- 기권/연결 끊김 ---------------- */
  function oppGone() {
    /* Presence 'leave' 는 상대 화면이 잠깐 멈추거나 회선이 끊겼다 붙을 때도 뜬다
       (모바일 Wi-Fi↔LTE 전환, 앱 전환, 스크린샷·화면 녹화처럼 렌더러가 막히는 순간).
       6초만 보고 끊으면 양쪽이 서로 '상대가 나갔다'며 판을 닫아 버렸다 —
       실제로는 둘 다 살아 있는데 경기가 중단되는 가장 흔한 경로였다.
       → 9초까지 기다리고, 그 사이 패킷이 한 건이라도 왔으면 살아 있는 것으로 본다.
         플레이 장면이 방금까지 갱신됐거나 지금 내가 플레이 중이면 더 기다린다. */
    if (!M.active || M.goneT) return;
    M.goneT = setTimeout(function () {
      M.goneT = 0;
      if (!M.active) return;
      if (nowMs() - M.lastRx < 9000) return;              /* 그 사이 교신이 있었다 */
      if (P.active && nowMs() - M.lastRx < 15000) {       /* 플레이 중 — 한 번 더 기다린다 */
        oppGone(); return;
      }
      abortMatch('상대 연결이 끊겨 경기를 마칩니다', 'gone');
    }, 9000);
  }
  function abortMatch(reason, kind) {
    if (!M.active || M.aborting) return;
    M.aborting = true;
    M.abortReason = reason;
    try { if (window.console) console.log('[pvp] abort:', reason); } catch (e) { }
    clearInterval(M.hbT); clearInterval(M.watchT);
    M.pvSeq = 0; M.pvWait = 0; M.pvSentAt = 0; M.pvGotAt = 0;
    /* 회선 문제(bye)·무응답(stall)으로 끝는 경우에는 'resign(기권)'을 보내지 않는다 —
       상대는 아직 멀쩡한데 기권으로 보이거나, 서로 기권을 주고받아 판이 같이 죽었다.
       연결이 끊긴 쪽은 bye 만 알리고, 상대는 자기 하트비트 한도로 조용히 정리한다. */
    send({ t: kind === 'gone' ? 'bye' : kind === 'stall' ? 'stall' : 'resign', to: M.oppId, why: reason });
    M.active = false;
    paintChip();
    try {
      G.over = true; G.phase = 'over';
      P.active = false;
      var ttl = byId('overTtl'), fin = byId('overFin'), box = byId('overBox'), lines = byId('overLines'), tabs = byId('ovTabs');
      if (byId('over')) {
        try { if (typeof setOverMode === 'function') setOverMode(true); } catch (e) { }
        byId('over').classList.add('show');
        if (ttl) { ttl.textContent = '경기 중단'; ttl.style.color = '#ffd08a'; }
        if (fin) fin.textContent = reason;
        if (tabs) tabs.classList.add('hide');
        if (box) box.innerHTML = '<div style="font-family:var(--ui);font-size:11px;line-height:1.7;color:#f3ecd2;text-align:center;padding:8px 4px">' +
          '이 판은 기록에 남기지 않았어요.<br>다시 <b>실시간 대전</b>을 열어 새 상대와 시작할 수 있습니다.</div>';
        if (lines) lines.innerHTML = '';
      }
      banner('경기 중단', reason, 'warn');
      beep('out');
    } catch (e) { }
    M.matchId = '';
  }

  /* ---------------- 주루 지시 전달 ---------------- */
  function forwardRun(cmd) {
    if (!M.active || G.off !== 'A') return false;
    send({ t: 'cmd', to: M.oppId, c: cmd });
    return true;
  }
  function forwardSteal(to) { return forwardStealList([to]); }
  /* 공격 측이 '투구가 시작된 뒤' 보내는 도루 지시 — 예고가 아니라 출발 그 자체다.
     수비 화면에는 예약 표시·배너를 띄우지 않고, 투수가 그 공을 던진 순간 주자가 움직인다. */
  function forwardStealList(list) {
    if (!M.active || G.off !== 'A') return false;
    var arr = (list || []).map(function (x) { return x | 0; }).filter(function (x) { return x >= 2 && x <= 4; }).slice(0, 3);
    if (!arr.length) return false;
    send({ t: 'cmd', to: M.oppId, c: 'steal', list: arr });
    return true;
  }
  function onCmdMsg(m) {
    if (G.off !== 'B') return;
    M.lastCmd = { c: m.c, list: m.list, to2: m.to2, at: nowMs() };
    if (!P.active && m.c !== 'steal') return;
    if (m.c === 'steal') {
      var arr = (m.list && m.list.length) ? m.list : (m.to2 ? [m.to2] : []);
      for (var i = 0; i < arr.length && M.qSteal.length < 3; i++) {
        var to = arr[i] | 0;
        if (to >= 2 && to <= 4) M.qSteal.push({ to: to, at: nowMs() });
      }
      safe(applyStealQueue);
      return;
    }
    try { runCommand(m.c, true); } catch (e) { }
  }
  /* 대기 중인 도루 지시를 지금 투구에 붙인다. 주자를 실제로 찾아 G.stealPlans 에 넣고
     beginSteal 을 바로 돌린다 — 수비 화면에는 '예약' 표시가 남지 않는다. */
  function applyStealQueue() {
    if (!M.active || G.off !== 'B' || !M.qSteal.length) return;
    if (!(G.phase === 'pitch' && G.pitch) || G.pitch.resolved || P.active) return;
    var now = nowMs(), plans = [];
    M.qSteal = M.qSteal.filter(function (q) { return now - q.at < 2500; });
    for (var i = 0; i < M.qSteal.length; i++) {
      var to = M.qSteal[i].to, r = null;
      for (var j = 0; j < G.runners.length; j++) {
        var rr = G.runners[j];
        /* 베이스에 서 있는 주자는 done:true 다 — done 을 빼면 실제 주자를 못 찾는다 */
        if ((rr.base | 0) === to - 1 && !rr.out && !rr.scored) { r = rr; break; }
      }
      if (r) plans.push({ id: r.id, to: to });
    }
    M.qSteal = [];
    if (!plans.length) return;
    G.stealPlans = plans;
    try { beginSteal(true); } catch (e) { }
  }

  /* ---------------- 훅 ---------------- */
  function inMatch() { return M.active; }
  function blockAutoPitch() { return M.active; }
  function pitchGrace() { return (M.active && G.off === 'B') ? PITCH_GRACE : 0; }
  function mirrorWaits() { return M.active && G.off === 'A'; }
  function mirrorFreeze() { return M.active && G.off === 'B' && P.active; }
  /* 반이닝 교대 단독 주자 = 수비(투구) 측. 공격 측 엔진의 교대는 막는다. */
  function blockHalf() { return M.active && G.off === 'A'; }
  /* 스냅샷 사이를 잇는 보간 — 매 프레임 호출된다(frame 의 pvpFrozen 가지). */
  function mirrorTick(dt) {
    if (!M.active) return;
    MIR.t += (dt || 0);
    var k = MIR.dur > 0 ? Math.min(1, MIR.t / MIR.dur) : 1;
    try {
      for (var i = 0; i < G.fielders.length; i++) {
        var f = G.fielders[i], m = MIR.f[f.p.pos];
        if (!m) continue;
        f.x = m.x + (m.tx - m.x) * k;
        f.z = m.z + (m.tz - m.z) * k;
      }
      if (MIR.ball) {
        var b = MIR.ball;
        var tx = b.x + (b.tx - b.x) * k, tz = b.z + (b.tz - b.z) * k, th = b.h + (b.th - b.h) * k;
        /* 스냅샷이 늦게 오면 보간이 한 프레임에 수십 ft 를 건너뛰어 공이 튀어 보였다 —
           공 속도를 최대 210ft/s 로 제한해 따라가게 한다 (2026-12-10.13). */
        if (P.ball) {
          var dx = tx - P.ball.x, dz = tz - P.ball.z, dh = th - P.ball.h;
          var step = Math.sqrt(dx * dx + dz * dz + dh * dh * 0.36);
          var maxStep = 210 * (dt || 0.016);
          if (step > maxStep && step > 0.001) {
            var sc = maxStep / step;
            tx = P.ball.x + dx * sc; tz = P.ball.z + dz * sc; th = P.ball.h + dh * sc;
          }
        }
        P.ball = { x: tx, z: tz, h: th };
        FSCENE.ball = P.ball;
      }
      for (var j = 0; j < P.runners.length; j++) {
        var r = P.runners[j];
        if (r._tu === undefined || r._u === undefined) continue;
        r.u = r._u + (r._tu - r._u) * k;
      }
    } catch (e) { }
  }
  function takeContact(hit) {
    if (!M.active) return false;
    if (G.off !== 'A') return true;        /* 수비 측은 타격하지 않는다 */
    /* 공격 측 = 플레이 정본(지시 34/35). 상대(수비)가 보낸 투구 신호에 바로 로컬로
       비행·착지·진루를 확정한다 — 상대 왕복을 기다리지 않아 화면이 빠르다.
       수비에는 '내가 쳤다'만 먼저 알리고, 장면은 snap, 결과는 playend 로 넘긴다. */
    try {
      send({
        t: 'pstart', to: M.oppId, seq: M.curSeq || 0,
        hit: { speed: hit.speed, ang: hit.ang, dir: hit.dir, swing: hit.swing, n: (hit.batter && hit.batter.n) || '' }
      });
    } catch (e) { }
    return false;                          /* → index.html 이 startPlay(hit) 로 로컬 플레이를 시작한다 */
  }
  function pauseCpuAi() { return M.active; }
  /* beginMatch 가 CPU 로스터로 반을 여는 동안 타자 소개 해설을 잠재운다 (index showWalkup 이 본다) */
  function quietWalkup() { return !!M.skipWalkSay; }

  /* ---------------- UI ---------------- */
  function closeSheet() {
    var s = byId('duelSheet');
    if (s) s.classList.remove('show');
  }
  function openSheet() {
    var s = byId('duelSheet');
    if (!s) return;
    if (M.active) { say('이미 실시간 대전 중이에요'); return; }
    refreshMe();
    if (!ch || chState !== 'on') { if (!ch) connect(); else openChannel(); }
    s.classList.add('show');
    paintSheet();
    try { beep('catch'); } catch (e) { }
  }
  function paintSheet() {
    var s = byId('duelSheet');
    if (!s) return;
    var pend = byId('duelPending');
    if (pend) {
      if (M.pending) {
        pend.style.display = '';
        byId('duelPendTxt').innerHTML = '<b>' + esc(M.pending.nick) + '</b>님의 수락을 기다리는 중… <i id="duelPendT">30초</i>';
        byId('duelPendCancel').style.display = '';
      } else {
        pend.style.display = 'none';
      }
    }
    renderPeers();
  }
  function paintChip() {
    var c = byId('duelChip');
    if (!c) return;
    if (!M.active) { c.classList.remove('show'); return; }
    c.classList.add('show');
    byId('duelChipTxt').innerHTML = '⚔ 실시간 대전 · vs <b>' + esc(M.oppNick) + '</b>';
    byId('duelChipInn').textContent = stateTag();
  }
  function updateChipInn() {
    var c = byId('duelChip');
    if (!c || !c.classList.contains('show')) return;
    var e = byId('duelChipInn');
    if (e) e.textContent = stateTag() + ' · ' + G.sc.A + ':' + G.sc.B;
  }

  /* ---------------- 초기화 ---------------- */
  function init() {
    refreshMe();
    var b = byId('duelBtn');
    if (b) b.addEventListener('click', openSheet);
    var x = byId('duelX');
    if (x) x.addEventListener('click', closeSheet);
    var rf = byId('duelRefresh');
    if (rf) rf.addEventListener('click', function () { openChannel(); setTimeout(paintSheet, 400); });
    var cc = byId('duelPendCancel');
    if (cc) cc.addEventListener('click', cancelPending);
    var ya = byId('duelAskYes');
    if (ya) ya.addEventListener('click', function () { answerAsk(true); });
    var na = byId('duelAskNo');
    if (na) na.addEventListener('click', function () { answerAsk(false); });
    var q = byId('duelQuit');
    if (q) q.addEventListener('click', function () {
      if (!M.active) return;
      if (window.confirm && !window.confirm('실시간 대전을 기권할까요? 이 판은 기록에 남지 않습니다.')) return;
      abortMatch('내가 기권했습니다');
    });
    var ov = byId('over');
    if (ov) ov.addEventListener('click', function () { if (!M.active) paintChip(); });
    setInterval(function () {
      if (!M.active) return;
      updateChipInn();
      paintChip();
    }, 900);
    if (sb === null) connect();
    document.addEventListener('byb:auth', function () {
      /* 경기 중에는 내 id·별명을 바꾸지 않는다 — 상대가 이미 그 id 로 통신 중이다 */
      if (M.active) return;
      /* 로그인/로그아웃으로 내 id 가 바뀌면 presence 키도 새 id 로 다시 잡는다.
         이미 보낸 신청은 옛 id 로 답이 오므로 취소하고 다시 보내게 안내한다. */
      var before = ME.id;
      refreshMe();
      if (before !== ME.id && M.pending) {
        M.pending = null; clearInterval(M.pendT);
        say('로그인 정보가 갱신되어 신청을 다시 보내 주세요');
      }
      if (!ch) return;
      if (before !== ME.id) { openChannel(); setTimeout(paintSheet, 400); }
      else track();
    });
    setTimeout(function () { if (chState !== 'on') connect(); }, 1200);
  }

  window.BYB_PVP = {
    connect: connect,
    open: openSheet,
    me: function () { return ME; },
    inMatch: inMatch,
    blockAutoPitch: blockAutoPitch,
    pitchGrace: pitchGrace,
    beforeResolve: beforeResolve,
    mirrorWaits: mirrorWaits,
    mirrorFreeze: mirrorFreeze,
    mirrorTick: mirrorTick,
    onPitch: onPitch,
    prepPitch: prepPitch,
    cancelPrep: cancelPrep,
    pitchDelayRange: function () { return [PDELAY_MIN, PDELAY_MAX]; },
    afterSwing: afterSwing,
    afterPitcherSwap: afterPitcherSwap,
    takeContact: takeContact,
    afterPlayStart: afterPlayStart,
    afterPlayEnd: afterPlayEnd,
    afterHalfStart: afterHalfStart,
    afterGameOver: afterGameOver,
    blockHalf: blockHalf,
    snapTick: snapTick,
    forwardRun: forwardRun,
    forwardSteal: forwardSteal,
    forwardStealList: forwardStealList,
    batterStat: batterStat,
    applyLineup: applyOpp,
    applyOpp: applyOpp,
    basesChanged: basesChanged,
    metaNow: metaNow,
    afterStealEnd: afterStealEnd,
    lineChanged: lineChanged,
    pauseCpuAi: pauseCpuAi,
    quietWalkup: quietWalkup,
    _debug: function () { return { me: ME, m: M, ch: chState, peers: peers(), stealNow: applyStealQueue }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})();
