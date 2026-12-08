-- 동네 뒷마당 야구 — 채팅(전체 단체방 + 1:1) 스키마
-- schema.sql 7장과 같은 내용입니다. 대시보드 SQL Editor 에서 그대로 실행해도 안전합니다.

create table if not exists public.chat_messages (
  id          bigserial   primary key,
  room_id     text        not null,            -- 'global' | 'dm:{작은uid}:{큰uid}'
  sender_id   uuid        not null references auth.users (id) on delete cascade,
  sender_nick text        not null default '',
  is_admin    boolean     not null default false,
  body        text        not null,
  created_at  timestamptz not null default now()
);

comment on table public.chat_messages is '동네 뒷마당 야구 채팅 (단체방 global · 1:1 dm:)';

create index if not exists byb_chat_room_idx on public.chat_messages (room_id, id desc);

alter table public.chat_messages enable row level security;

-- 읽기: 단체방은 누구나(비로그인 포함), 1:1 방은 당사자만
drop policy if exists "byb chat select" on public.chat_messages;
create policy "byb chat select" on public.chat_messages
  for select to anon, authenticated
  using (
    room_id = 'global'
    or (sender_id = auth.uid())
    or (position(coalesce(auth.uid()::text, '') in room_id) > 0)
  );

-- 쓰기: 로그인 사용자가 자기 이름으로만, 단체방 또는 자기가 낀 1:1 방에만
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

-- 관리자만 삭제(욕설·도배 정리)
drop policy if exists "byb chat delete admin" on public.chat_messages;
create policy "byb chat delete admin" on public.chat_messages
  for delete to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

grant select on public.chat_messages to anon;
grant select, insert, delete on public.chat_messages to authenticated;
grant usage on sequence public.chat_messages_id_seq to authenticated;

-- 1:1 상대 고르기용 회원 목록 (닉네임 + user_id 만, 로그인 사용자에게만)
create or replace view public.chat_members as
select user_id, nickname
from public.player_saves
where coalesce(nickname, '') <> '';

comment on view public.chat_members is '동네 뒷마당 야구 채팅 상대 고르기용 회원 목록(닉네임·user_id)';

grant select on public.chat_members to authenticated;
