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
    return data ? data.user : null;
  }

  function onAuthChange(cb) {
    if (!sb) return function () {};
    const { data } = sb.auth.onAuthStateChange(function (_evt, session) {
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
    return data;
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
    leaderboard: leaderboard
  };
})();
