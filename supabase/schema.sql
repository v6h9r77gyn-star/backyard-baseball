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

-- ─────────────────────────────────────────────────────────────
-- 7. 채팅 — 전체 단체방 + 1:1 대화 (2026-12-08 추가)
--    room_id: 'global' | 'dm:{작은uid}:{큰uid}'
--    supabase/chat.sql 과 같은 내용입니다.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.chat_messages (
  id          bigserial   primary key,
  room_id     text        not null,
  sender_id   uuid        not null references auth.users (id) on delete cascade,
  sender_nick text        not null default '',
  is_admin    boolean     not null default false,
  body        text        not null,
  created_at  timestamptz not null default now()
);

comment on table public.chat_messages is '동네 뒷마당 야구 채팅 (단체방 global · 1:1 dm:)';

create index if not exists byb_chat_room_idx on public.chat_messages (room_id, id desc);

alter table public.chat_messages enable row level security;

/* 읽기: 단체방은 누구나(비로그인 포함), 1:1 방은 당사자만 */
drop policy if exists "byb chat select" on public.chat_messages;
create policy "byb chat select" on public.chat_messages
  for select to anon, authenticated
  using (
    room_id = 'global'
    or (sender_id = auth.uid())
    or (position(coalesce(auth.uid()::text, '') in room_id) > 0)
  );

/* 쓰기: 로그인 사용자가 자기 이름으로만, 단체방 또는 자기가 낀 1:1 방에만 */
drop policy if exists "byb chat insert" on public.chat_messages;
create policy "byb chat insert" on public.chat_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and char_length(body) between 1 and 500
    and room_id ~ '^(global|dm:[0-9a-f-]{36}:[0-9a-f-]{36})$'
    and is_admin = (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com')
    and (room_id = 'global' or position(auth.uid()::text in room_id) > 0)
  );

/* 관리자만 삭제(욕설·도배 정리) */
drop policy if exists "byb chat delete admin" on public.chat_messages;
create policy "byb chat delete admin" on public.chat_messages
  for delete to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

grant select on public.chat_messages to anon;
grant select, insert, delete on public.chat_messages to authenticated;
grant usage on sequence public.chat_messages_id_seq to authenticated;

/* 1:1 상대 고르기용 회원 목록 (닉네임 + user_id 만, 로그인 사용자에게만) */
create or replace view public.chat_members as
select user_id, nickname
from public.player_saves
where coalesce(nickname, '') <> '';

comment on view public.chat_members is '동네 뒷마당 야구 채팅 상대 고르기용 회원 목록(닉네임·user_id)';

grant select on public.chat_members to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 8. 관리자 선물(카드팩) — 2026-12-08 추가
--    supabase/gifts.sql 과 같은 내용입니다.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.gifts (
  id             bigserial   primary key,
  recipient_id   uuid        references auth.users (id) on delete cascade,  -- null = 전체
  recipient_nick text,
  pack_type      text        not null check (pack_type in ('bronze', 'silver', 'gold', 'silvergold', 'diamond', 'platinum', 'legend', 'choice_bronze', 'choice_silver', 'choice_gold', 'choice_diamond', 'choice_platinum', 'choice_legend', 'points', 'stars', 'retrain')),
  amount         integer     not null default 1 check (amount between 1 and 10),
  message        text        not null default '',
  created_by     uuid,
  created_at     timestamptz not null default now()
);

/* 2026-12-09: 선수 선택팩(choice_*)에 이어 포인트·재훈련권(points·retrain)까지 허용.
   예전 제약이 남아 있으면 관리자 선물이 gifts_pack_type_check 에서 거부된다. */
alter table public.gifts drop constraint if exists gifts_pack_type_check;
alter table public.gifts add constraint gifts_pack_type_check
  check (pack_type in ('bronze', 'silver', 'gold', 'silvergold', 'diamond', 'platinum', 'legend', 'choice_bronze', 'choice_silver', 'choice_gold', 'choice_diamond', 'choice_platinum', 'choice_legend', 'points', 'stars', 'retrain'));

comment on table public.gifts is '동네 뒷마당 야구 관리자 선물(카드팩)';

create table if not exists public.gift_claims (
  gift_id    bigint      not null references public.gifts (id) on delete cascade,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  pack_type  text        not null,
  amount     integer     not null,
  claimed_at timestamptz not null default now(),
  primary key (gift_id, user_id)
);

comment on table public.gift_claims is '동네 뒷마당 야구 선물 수령 기록 (1인 1회)';

create index if not exists byb_gift_claims_user_idx on public.gift_claims (user_id);

alter table public.gifts enable row level security;
alter table public.gift_claims enable row level security;

-- 선물: 받는 사람(또는 전체)과 관리자만 읽고, 보내기는 관리자만
drop policy if exists "byb gift select" on public.gifts;
create policy "byb gift select" on public.gifts
  for select to authenticated
  using (
    recipient_id is null
    or recipient_id = auth.uid()
    or coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com'
  );

drop policy if exists "byb gift insert admin" on public.gifts;
create policy "byb gift insert admin" on public.gifts
  for insert to authenticated
  with check (
    coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com'
    and created_by = auth.uid()
  );

drop policy if exists "byb gift delete admin" on public.gifts;
create policy "byb gift delete admin" on public.gifts
  for delete to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

-- 수령: 본인 기록만 넣고, 선물의 팩 종류·수량과 같은 값만
drop policy if exists "byb gift claim select" on public.gift_claims;
create policy "byb gift claim select" on public.gift_claims
  for select to authenticated
  using (user_id = auth.uid() or coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

drop policy if exists "byb gift claim insert" on public.gift_claims;
create policy "byb gift claim insert" on public.gift_claims
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and pack_type = (select g.pack_type from public.gifts g where g.id = gift_id)
    and amount = (select g.amount from public.gifts g where g.id = gift_id)
    and exists (
      select 1 from public.gifts g
      where g.id = gift_id and (g.recipient_id is null or g.recipient_id = auth.uid())
    )
  );

grant select, insert, delete on public.gifts to authenticated;
grant select, insert on public.gift_claims to authenticated;
grant usage on sequence public.gifts_id_seq to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 8. 오류 신고 자동 진단 로그 (2026-12-09 추가)
-- ─────────────────────────────────────────────────────────────
alter table public.bug_reports add column if not exists diag jsonb;
alter table public.bug_reports add column if not exists status      text        not null default 'open';  -- open(대기 중) | done(완료) — 2026-12-14 (지시 41)
alter table public.bug_reports add column if not exists resolved_at timestamptz;
alter table public.bug_reports add column if not exists note        text;                                  -- 관리자 처리 메모

drop policy if exists "byb bug select own" on public.bug_reports;
create policy "byb bug select own" on public.bug_reports
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "byb bug update admin" on public.bug_reports;
create policy "byb bug update admin" on public.bug_reports
  for update to authenticated
  using (auth.email() = 'admin@baseball.com');

grant update on public.bug_reports to authenticated;
comment on column public.bug_reports.diag is '신고 시점 자동 진단 로그(블랙박스): build, screen, state, events[], errors[]';
-- 표 단위 insert 권한이 이미 있어 anon 도 diag 를 함께 넣을 수 있다.

-- ─────────────────────────────────────────────────────────────
-- 9. 비로그인(익명) 게스트 접속·플레이 기록 (2026-12-09 추가)
--    로그인하지 않은 플레이어도 브라우저마다 고유 id(g_...)와 표시명(게스트 #1234)을 만들어
--    접속 상태·활동·경기 기록을 남긴다. 관리자(admin@baseball.com)만 읽는다.
--    쓰기는 byb_guest_touch() RPC 하나로만 — 게스트 id 형식은 서버 함수가 검사하고,
--    표에 직접 insert/update 하는 권한은 anon 에게 주지 않는다.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.guest_sessions (
  guest_id   text primary key,
  label      text,
  activity   jsonb       not null default '{}'::jsonb,   -- {s, d, at} 현재 화면·활동
  stats      jsonb       not null default '{}'::jsonb,   -- {g,w,l,t,hr,runs,inn,...recent[],sessions[]}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.guest_sessions is '동네 뒷마당 야구 비로그인(익명) 게스트 접속·플레이 기록';
comment on column public.guest_sessions.stats is '게스트 전적·최근 경기·플레이 구간 (byb.guest)';

create index if not exists byb_guest_sessions_updated_idx on public.guest_sessions (updated_at desc);

drop trigger if exists byb_guest_sessions_touch on public.guest_sessions;
create trigger byb_guest_sessions_touch
  before update on public.guest_sessions
  for each row execute function public.byb_touch_updated_at();

alter table public.guest_sessions enable row level security;

/* 읽기·삭제: 관리자만 */
drop policy if exists "byb guest select admin" on public.guest_sessions;
create policy "byb guest select admin" on public.guest_sessions
  for select to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

drop policy if exists "byb guest delete admin" on public.guest_sessions;
create policy "byb guest delete admin" on public.guest_sessions
  for delete to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

grant select, delete on public.guest_sessions to authenticated;

/* 쓰기 통로 — 게스트 id 형식을 서버에서 검사하고 upsert 한다.
   anon 에게는 표 권한을 주지 않고 이 함수 실행 권한만 준다. */
create or replace function public.byb_guest_touch(
  p_guest text, p_label text, p_activity jsonb, p_stats jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_guest is null or p_guest !~ '^g_[0-9a-z]{8,40}$' then
    raise exception 'byb: invalid guest id';
  end if;
  insert into public.guest_sessions (guest_id, label, activity, stats, updated_at)
  values (p_guest, left(coalesce(p_label, ''), 40),
          coalesce(p_activity, '{}'::jsonb), coalesce(p_stats, '{}'::jsonb), now())
  on conflict (guest_id) do update
    set label = excluded.label,
        activity = excluded.activity,
        stats = excluded.stats,
        updated_at = now();
end;
$$;

revoke all on function public.byb_guest_touch(text, text, jsonb, jsonb) from public;
grant execute on function public.byb_guest_touch(text, text, jsonb, jsonb) to anon, authenticated;
revoke insert, update on public.guest_sessions from anon, authenticated;
