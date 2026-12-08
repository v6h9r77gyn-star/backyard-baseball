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

  async function currentUser() {
    need();
    const { data } = await sb.auth.getUser();
    rememberSession();
    return data ? data.user : null;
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
    const u = await currentUser();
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
    const u = await currentUser();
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
    let res = await sb
      .from("bug_reports")
      .select("id, kind, title, body, context, nickname, email, created_at, diag")
      .order("created_at", { ascending: false })
      .limit(limit || 50);
    /* diag 컬럼이 없는 예전 스키마면 컬럼 없이 다시 읽는다 */
    if (res.error && /diag/i.test(res.error.message || "")) {
      res = await sb
        .from("bug_reports")
        .select("id, kind, title, body, context, nickname, email, created_at")
        .order("created_at", { ascending: false })
        .limit(limit || 50);
    }
    if (res.error) throw res.error;
    return res.data || [];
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
    saveKeepalive: saveKeepalive,
    rememberSession: rememberSession,
    session: function () { return SESSION; },
    reportBug: reportBug,
    bugReports: bugReports,
    notices: notices,
    sendNotice: sendNotice,
    members: members
  };
})();
