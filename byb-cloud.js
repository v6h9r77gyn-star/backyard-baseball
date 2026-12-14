/* 동네 뒷마당 야구 — 로그인·기록 저장 클라이언트
 *
 * CDN:
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 *   <script src="config.js"></script>
 *   <script src="byb-cloud.js"></script>
 *
 * 쓰는 법:
 *   await BYBCloud.signUp(email, password, nickname)   // 가입 + 즉시 로그인
 *   await BYBCloud.signIn(email, password)
 *   await BYBCloud.currentUser()                       // 로그인한 유저 or null
 *   await BYBCloud.save({ nickname, stats, lineup })   // 내 세이브 덮어쓰기(upsert)
 *   const row = await BYBCloud.load()                  // 내 세이브 or null
 *   const top = await BYBCloud.leaderboard(20)         // 랭킹(닉네임+전적만)
 *   await BYBCloud.signOut()
 *   BYBCloud.onAuthChange(cb)
 */
(function () {
  const cfg = window.BYB_CONFIG || {};
  const configured = !!(cfg.url && cfg.anonKey);
  let sb = null;
  let SESSION = null;                 /* pagehide 직후 동기 저장에 쓰는 마지막 세션 */

  if (configured && window.supabase) {
    sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }

  function need() {
    if (!configured) throw new Error("Supabase 설정(config.js)이 비어 있습니다.");
    if (!sb) throw new Error("supabase-js 스크립트가 로드되지 않았습니다.");
  }

  async function signUp(email, password, nickname) {
    need();
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) throw error;
    // 이메일 확인이 꺼져 있으면 바로 세션이 생깁니다.
    if (data.session && nickname) {
      await save({ nickname });
    }
    return data;
  }

  async function signIn(email, password) {
    need();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }

  async function signOut() {
    need();
    const { error } = await sb.auth.signOut();
    if (error) throw error;
  }

  /* 세션 확정 — 토큰 만료·네트워크 순단으로 로그인 상태를 잃지 않게 한다.
     ① 저장된 세션을 먼저 읽고 ② 곷 만료면 refresh ③ 서버 확인이 401일 때만 한 번 더 refresh.
     네트워크 오류는 '로그아웃'이 아니라 '일시 오류'로 본다. */
  async function resolveUser() {
    need();
    let s = null;
    try { var r = await sb.auth.getSession(); s = (r && r.data) ? r.data.session : null; } catch (e) { s = null; }
    if (!s) { SESSION = null; return null; }
    SESSION = s;
    var exp = s.expires_at ? s.expires_at * 1000 : 0;
    if (exp && exp - Date.now() < 90000) {
      try {
        var rr = await sb.auth.refreshSession();
        if (rr && rr.data && rr.data.session) SESSION = rr.data.session;
      } catch (e) { }
    }
    try {
      var g = await sb.auth.getUser();
      if (g && g.data && g.data.user) return g.data.user;
      var err = g && g.error;
      var code = err ? (err.status || err.code) : 0;
      if (code === 401 || code === '401' || (err && /jwt|token|expired/i.test(String(err.message || '')))) {
        try {
          var r2 = await sb.auth.refreshSession();
          if (r2 && r2.data && r2.data.session && r2.data.session.user) { SESSION = r2.data.session; return r2.data.session.user; }
        } catch (e) { }
        SESSION = null;
        return null;
      }
    } catch (e) {
      /* 네트워크 순단 — 저장된 세션의 사용자를 그대로 신뢰한다 */
    }
    return (SESSION && SESSION.user) ? SESSION.user : null;
  }

  async function currentUser() {
    return await resolveUser();
  }

  function onAuthChange(cb) {
    if (!sb) return function () {};
    const { data } = sb.auth.onAuthStateChange(function (_evt, session) {
      if (session) SESSION = session;
      cb(session ? session.user : null);
    });
    return function () { try { data.subscription.unsubscribe(); } catch (e) {} };
  }

  async function save(payload) {
    need();
    const u = await resolveUser();
    if (!u) throw new Error("로그인이 필요합니다.");
    const row = {
      user_id: u.id,
      nickname: payload.nickname !== undefined ? payload.nickname : undefined,
      stats: payload.stats !== undefined ? payload.stats : undefined,
      lineup: payload.lineup !== undefined ? payload.lineup : undefined
    };
    Object.keys(row).forEach(function (k) { if (row[k] === undefined) delete row[k]; });
    const { data, error } = await sb.from("player_saves").upsert(row, { onConflict: "user_id" }).select().maybeSingle();
    if (error) throw error;
    rememberSession();
    return data;
  }

  /* 페이지를 닫는 순간(pagehide/beforeunload)에 쓰는 동기 전송.
     async/await 없이 keepalive fetch 로 바로 보내므로 탭이 사라져도 저장이 살아남는다.
     (경기 종료 직후 탭을 닫으면 450ms 디바운스 푸시가 유실되던 문제 — 1차 테스트 보고서 B4) */
  async function rememberSession() {
    if (!sb) return;
    try {
      const { data } = await sb.auth.getSession();
      SESSION = (data && data.session) ? data.session : null;
    } catch (e) { }
  }
  function saveKeepalive(payload) {
    if (!configured || !SESSION || !SESSION.access_token || !SESSION.user) return false;
    const row = { user_id: SESSION.user.id };
    if (payload && payload.nickname !== undefined) row.nickname = payload.nickname;
    if (payload && payload.stats !== undefined) row.stats = payload.stats;
    if (payload && payload.lineup !== undefined) row.lineup = payload.lineup;
    try {
      fetch(cfg.url + "/rest/v1/player_saves?on_conflict=user_id", {
        method: "POST",
        keepalive: true,
        headers: {
          apikey: cfg.anonKey,
          Authorization: "Bearer " + SESSION.access_token,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify(row)
      }).catch(function () { });
      return true;
    } catch (e) { return false; }
  }

  async function load() {
    need();
    const u = await resolveUser();
    if (!u) return null;
    const { data, error } = await sb.from("player_saves").select("*").eq("user_id", u.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function leaderboard(limit) {
    need();
    const { data, error } = await sb
      .from("leaderboard")
      .select("nickname, stats, updated_at")
      .order("updated_at", { ascending: false })
      .limit(limit || 20);
    if (error) throw error;
    return data || [];
  }

  /* ---------- 비로그인(익명) 게스트 세션 ----------
   * 로그인하지 않은 플레이어도 브라우저마다 고유 id(g_...)와 표시명(게스트 #1234)을 만들어
   * 접속 상태·활동·경기 기록을 guest_sessions 에 남긴다. 읽기는 관리자(admin@baseball.com)만.
   * 쓰기는 byb_guest_touch() RPC 하나로만 한다 — 게스트 id 형식은 서버 함수가 검사하고,
   * 표에 직접 insert/update 하는 권한은 anon 에게 주지 않는다. */
  const GUEST_ID_RE = /^g_[0-9a-z]{8,40}$/;
  function guestStore(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key) || "";
      localStorage.setItem(key, val);
    } catch (e) { }
    return "";
  }
  function guestInfo() {
    let id = guestStore("byb.guest_id");
    if (!GUEST_ID_RE.test(id)) {
      const abc = "0123456789abcdefghijklmnopqrstuvwxyz";
      let t = "", buf = null;
      try { buf = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(buf); } catch (e) { buf = null; }
      for (let i = 0; i < 12; i++) t += abc[(buf ? buf[i] : Math.floor(Math.random() * 256)) % 36];
      id = "g_" + t;
      guestStore("byb.guest_id", id);
    }
    let label = guestStore("byb.guest_label");
    if (!/^게스트 #[0-9]{4}$/.test(label)) {
      label = "게스트 #" + ("000" + Math.floor(Math.random() * 10000)).slice(-4);
      guestStore("byb.guest_label", label);
    }
    return { id: id, label: label };
  }
  function guestRow(payload) {
    const g = guestInfo();
    return {
      p_guest: g.id,
      p_label: g.label,
      p_activity: (payload && payload.activity) || {},
      p_stats: (payload && payload.stats) || {}
    };
  }
  async function guestTouch(payload) {
    need();
    const res = await sb.rpc("byb_guest_touch", guestRow(payload));
    if (res.error) throw res.error;
    return true;
  }
  /* 탭을 닫거나 앱을 전환하는 순간의 마지막 전송 (동기 keepalive) */
  function guestTouchKeepalive(payload) {
    if (!configured) return false;
    try {
      fetch(cfg.url + "/rest/v1/rpc/byb_guest_touch", {
        method: "POST",
        keepalive: true,
        headers: {
          apikey: cfg.anonKey,
          Authorization: "Bearer " + cfg.anonKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(guestRow(payload))
      }).catch(function () { });
      return true;
    } catch (e) { return false; }
  }
  /* 관리자 패널용 — 최근 순 게스트 목록 (RLS: admin@baseball.com 만 읽힌다) */
  async function guestSessions(limit) {
    need();
    const { data, error } = await sb
      .from("guest_sessions")
      .select("guest_id, label, activity, stats, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(limit || 200);
    if (error) throw error;
    return data || [];
  }
  /* 관리자 — 오래된 게스트 행 정리 (id 를 지정해서만 지운다) */
  async function guestDelete(ids) {
    need();
    if (!ids || !ids.length) return false;
    const { error } = await sb.from("guest_sessions").delete().in("guest_id", ids);
    if (error) throw error;
    return true;
  }

  /* 오류 신고 / 민원 — 로그인하지 않아도 접수된다(RLS insert 허용). 목록은 관리자만 읽힌다.
     payload.diag: 신고 시점의 자동 진단 로그(블랙박스). bug_reports.diag(jsonb) 컬럼에 그대로 저장한다.
     컬럼이 없는 예전 스키마에서도 신고가 유실되지 않도록, 실패하면 context 끝에 JSON 을 붙여 다시 보낸다. */
  async function reportBug(payload) {
    need();
    const row = {
      title: String((payload && payload.title) || "").slice(0, 120),
      body: String((payload && payload.body) || "").slice(0, 2000),
      context: String((payload && payload.context) || "").slice(0, 600),
      nickname: (payload && payload.nickname) ? String(payload.nickname).slice(0, 40) : null,
      email: (payload && payload.email) ? String(payload.email).slice(0, 120) : null,
      user_id: (payload && payload.user_id) ? payload.user_id : null,
      screen: (payload && payload.screen) ? String(payload.screen).slice(0, 40) : null,
      kind: (payload && payload.kind === 'suggest') ? 'suggest' : 'bug'
    };
    const diag = (payload && payload.diag) ? payload.diag : null;
    if (diag) row.diag = diag;
    let res = await sb.from("bug_reports").insert(row);
    if (res.error && diag && /diag|column|schema/i.test(res.error.message || "")) {
      delete row.diag;
      row.context = (row.context + ' · diag=' + JSON.stringify(diag)).slice(0, 60000);
      res = await sb.from("bug_reports").insert(row);
    }
    if (res.error) throw res.error;
    return true;
  }

  async function bugReports(limit) {
    need();
    const base = "id, kind, title, body, context, nickname, email, user_id, created_at, diag";
    const full = "id, kind, title, body, context, nickname, email, user_id, created_at, diag, status, resolved_at, note";
    let res = await sb
      .from("bug_reports")
      .select(full)
      .order("created_at", { ascending: false })
      .limit(limit || 50);
    /* status/resolved_at/note 컬럼이 없는 예전 스키마면 컬럼 없이, 그다음 diag 도 없이 다시 읽는다 */
    if (res.error && /status|resolved_at|note|column|schema/i.test(res.error.message || "")) {
      res = await sb
        .from("bug_reports")
        .select(base)
        .order("created_at", { ascending: false })
        .limit(limit || 50);
    }
    if (res.error && /diag/i.test(res.error.message || "")) {
      res = await sb
        .from("bug_reports")
        .select("id, kind, title, body, context, nickname, email, user_id, created_at")
        .order("created_at", { ascending: false })
        .limit(limit || 50);
    }
    if (res.error) throw res.error;
    return res.data || [];
  }

  /* 내가 보낸 신고 + 처리 상태 (BUILD 2026-12-14.2 · 지시 41)
   * 로그인 사용자 본인의 신고만 RLS 로 읽힌다(bug_reports select own).
   * 컬럼(status·resolved_at·note)이 없는 예전 스키마에서는 상태 없이 목록만 돌려준다. */
  async function myBugReports(limit) {
    need();
    const u = await currentUser();
    if (!u) return [];
    let res = await sb
      .from("bug_reports")
      .select("id, kind, title, status, resolved_at, note, created_at")
      .eq("user_id", u.id)
      .order("created_at", { ascending: false })
      .limit(limit || 20);
    if (res.error && /status|resolved_at|note|column|schema/i.test(res.error.message || "")) {
      res = await sb
        .from("bug_reports")
        .select("id, kind, title, created_at")
        .eq("user_id", u.id)
        .order("created_at", { ascending: false })
        .limit(limit || 20);
    }
    if (res.error) throw res.error;
    return res.data || [];
  }

  /* 관리자 — 신고 처리 상태 바꾸기 (BUILD 2026-12-14.2 · 지시 41)
   *   resolveBug({ id: 65, status: 'done' | 'open', note: '처리 메모(선택)' })
   * bug_reports update 는 RLS 정책(byb bug update admin)이 admin@baseball.com 만 허용한다. */
  async function resolveBug(o) {
    need();
    const opt = o || {};
    const id = Math.round(+opt.id || 0);
    if (!id) throw new Error('신고 번호가 없어요');
    const done = opt.status !== 'open';
    const row = done
      ? { status: 'done', resolved_at: new Date().toISOString() }
      : { status: 'open', resolved_at: null };
    if (opt.note !== undefined && opt.note !== null) row.note = String(opt.note).slice(0, 500);
    const res = await sb.from("bug_reports").update(row).eq("id", id)
      .select("id, status, resolved_at, note").maybeSingle();
    if (res.error) throw res.error;
    return res.data;
  }

  /* 관리자 — 특정 유저의 보유 카드·팩 지우기 (BUILD 2026-12-11.11)
   * player_saves 는 RLS 로 본인 행만 고칠 수 있어서, 서버의 SECURITY DEFINER 함수
   * public.admin_user_cards 가 대신 고친다. 함수 안에서 호출자가 admin@baseball.com 인지
   * 다시 검사하므로 일반 유저가 불러도 42501 로 거절된다.
   *   o = { uid, removeIds: ['H121'], addIds: null, clearPacks: false } */
  async function adminCards(o) {
    need();
    const opt = o || {};
    const res = await sb.rpc("admin_user_cards", {
      target_uid: opt.uid,
      remove_ids: (opt.removeIds && opt.removeIds.length) ? opt.removeIds : null,
      add_ids: (opt.addIds && opt.addIds.length) ? opt.addIds : null,
      clear_packs: !!opt.clearPacks,
      set_cards_at: opt.cardsAt || null
    });
    if (res.error) throw res.error;
    return res.data;
  }

  /* 채팅·선물 대상 고르기용 회원 목록 (닉네임 + user_id 만, 로그인 사용자만 볼 수 있다) */
  async function members(limit) {
    need();
    const { data, error } = await sb
      .from("chat_members")
      .select("user_id, nickname")
      .order("nickname", { ascending: true })
      .limit(limit || 200);
    if (error) throw error;
    return data || [];
  }

  /* 실시간 5초 공지 */
  async function notices(limit) {
    need();
    const { data, error } = await sb
      .from("notices")
      .select("id, message, target, created_at")
      .order("id", { ascending: false })
      .limit(limit || 10);
    if (error) throw error;
    return data || [];
  }

  async function sendNotice(message, target) {
    need();
    const row = {
      message: String(message || "").slice(0, 200),
      target: target ? String(target).slice(0, 40) : null
    };
    const { data, error } = await sb.from("notices").insert(row).select("id, created_at").maybeSingle();
    if (error) throw error;
    return data;
  }

  window.BYBCloud = {
    configured: configured,
    client: sb,
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    currentUser: currentUser,
    onAuthChange: onAuthChange,
    save: save,
    load: load,
    leaderboard: leaderboard,
    guestInfo: guestInfo,
    guestTouch: guestTouch,
    guestTouchKeepalive: guestTouchKeepalive,
    guestSessions: guestSessions,
    guestDelete: guestDelete,
    saveKeepalive: saveKeepalive,
    rememberSession: rememberSession,
    session: function () { return SESSION; },
    reportBug: reportBug,
    bugReports: bugReports,
    myBugReports: myBugReports,
    resolveBug: resolveBug,
    notices: notices,
    sendNotice: sendNotice,
    members: members,
    adminCards: adminCards
  };
})();
