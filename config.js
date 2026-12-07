/* 동네 뒷마당 야구 — Supabase 연결 설정
 * 프로젝트: backyard-baseball (조직: 동네 뒷마당 야구 / Free / Asia-Pacific)
 * 두 값 모두 브라우저에 공개되어도 되는 값입니다. 실제 보호는 테이블 RLS가 합니다.
 * service_role(secret) 키는 절대 여기에 넣지 마세요.
 */
window.BYB_CONFIG = {
  url: "https://vzgezvutnrujomvypukm.supabase.co",

  // Publishable key (sb_publishable_...) — supabase-js v2 최신판에서 동작
  anonKey: "sb_publishable_7h44Tw3RBkl5sZx2ahAL5Q_idxm7y2l"

  // 예전 방식의 anon JWT 키 (클라이언트가 구버전일 때 대체용):
  // "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ6Z2V6dnV0bnJ1am9tdnlwdWttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NTIyODIsImV4cCI6MjExMjIyODI4Mn0._1t60D2oef-F3LyMyRAT-fHxHMY1nhsPQy93HG6ZYuY"
};
