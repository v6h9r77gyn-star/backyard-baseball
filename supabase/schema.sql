-- 동네 뒷마당 야구 — 플레이 기록 저장 스키마
-- Supabase Dashboard > SQL Editor 에서 그대로 실행하세요. (여러 번 실행해도 안전)

-- ─────────────────────────────────────────────────────────────
-- 1. 세이브 테이블: 한 사람당 한 행
-- ─────────────────────────────────────────────────────────────
create table if not exists public.player_saves (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nickname   text,
  stats      jsonb       not null default '{}'::jsonb,  -- {games, wins, losses, ties, hrs, best}
  lineup     jsonb       not null default '[]'::jsonb,  -- [{n, pos}, ...]
  updated_at timestamptz not null default now()
);

comment on table public.player_saves is '동네 뒷마당 야구 플레이어 세이브';
comment on column public.player_saves.stats is '전적: games, wins, losses, ties, hrs, best';

-- ─────────────────────────────────────────────────────────────
-- 2. updated_at 자동 갱신
-- ─────────────────────────────────────────────────────────────
create or replace function public.byb_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists byb_player_saves_touch on public.player_saves;
create trigger byb_player_saves_touch
  before update on public.player_saves
  for each row execute function public.byb_touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 3. RLS: 로그인한 본인 행만 읽고/쓰기
-- ─────────────────────────────────────────────────────────────
alter table public.player_saves enable row level security;

drop policy if exists "byb select own" on public.player_saves;
create policy "byb select own" on public.player_saves
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "byb insert own" on public.player_saves;
create policy "byb insert own" on public.player_saves
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "byb update own" on public.player_saves;
create policy "byb update own" on public.player_saves
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "byb delete own" on public.player_saves;
create policy "byb delete own" on public.player_saves
  for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.player_saves to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 4. 랭킹 뷰: 닉네임과 전적만 공개 (user_id 비노출)
--    비로그인 방문자도 순위는 볼 수 있게 anon 에 select 허용
-- ─────────────────────────────────────────────────────────────
create or replace view public.leaderboard as
select
  nickname,
  stats,
  updated_at
from public.player_saves
where coalesce(nickname, '') <> '';

grant select on public.leaderboard to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 5. 오류 신고 테이블 (2026-12-08 추가)
--    누구나(비로그인 포함) 신고를 넣을 수 있고, 목록은 관리자만 읽는다.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.bug_reports (
  id         bigserial   primary key,
  title      text        not null,
  body       text        not null default '',
  context    text,                      -- 화면·이닝·점수·난이도 등 당시 상황
  nickname   text,                      -- 로그인 사용자면 닉네임
  email      text,                      -- 로그인 사용자면 이메일
  user_id    uuid,
  screen     text,
  created_at timestamptz not null default now()
);

comment on table public.bug_reports is '동네 뒷마당 야구 오류 신고';

alter table public.bug_reports enable row level security;

drop policy if exists "byb bug insert anyone" on public.bug_reports;
create policy "byb bug insert anyone" on public.bug_reports
  for insert to anon, authenticated
  with check (true);

drop policy if exists "byb bug select admin" on public.bug_reports;
create policy "byb bug select admin" on public.bug_reports
  for select to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

grant insert on public.bug_reports to anon, authenticated;
grant select on public.bug_reports to authenticated;
grant usage on sequence public.bug_reports_id_seq to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 6. 오류·민원 구분 + 실시간 5초 공지 (2026-12-08 추가)
-- ─────────────────────────────────────────────────────────────
alter table public.bug_reports add column if not exists kind text not null default 'bug';  -- bug | suggest

create table if not exists public.notices (
  id         bigserial   primary key,
  message    text        not null,
  target     text,                      -- null = 전체, 값이 있으면 그 닉네임에게만
  created_at timestamptz not null default now()
);

comment on table public.notices is '동네 뒷마당 야구 실시간 5초 공지';

alter table public.notices enable row level security;

drop policy if exists "byb notice select all" on public.notices;
create policy "byb notice select all" on public.notices
  for select to anon, authenticated
  using (true);

drop policy if exists "byb notice insert admin" on public.notices;
create policy "byb notice insert admin" on public.notices
  for insert to authenticated
  with check (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

grant select on public.notices to anon, authenticated;
grant insert on public.notices to authenticated;
grant usage on sequence public.notices_id_seq to authenticated;
