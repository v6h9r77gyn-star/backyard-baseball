-- 동네 뒷마당 야구 — 관리자 "어시스턴트 수정 지시사항" 스키마
-- Supabase 대시보드 → SQL Editor 에서 한 번 실행하면 됩니다. (schema.sql 9장과 같은 내용)
--
-- 관리자(admin@baseball.com)만 읽기/쓰기/수정할 수 있습니다.
-- 어시스턴트는 아래 테이블을 읽어 지시사항을 처리하고, 처리한 항목은
--   status = 'done', note = '처리 메모', resolved_at = now() 로 남깁니다.

create table if not exists public.admin_directives (
  id          bigserial   primary key,
  content     text        not null check (char_length(content) between 1 and 600),
  status      text        not null default 'pending' check (status in ('pending', 'done')),
  note        text        not null default '',
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

comment on table public.admin_directives is '동네 뒷마당 야구 — 관리자가 남기는 수정 지시사항 (어시스턴트가 확인해 처리)';

create index if not exists byb_dir_status_idx on public.admin_directives (status, id desc);

alter table public.admin_directives enable row level security;

-- 관리자만 조회
drop policy if exists "byb dir select" on public.admin_directives;
create policy "byb dir select" on public.admin_directives
  for select to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

-- 관리자만 등록
drop policy if exists "byb dir insert" on public.admin_directives;
create policy "byb dir insert" on public.admin_directives
  for insert to authenticated
  with check (
    coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com'
    and status = 'pending'
  );

-- 관리자만 상태·메모 수정
drop policy if exists "byb dir update" on public.admin_directives;
create policy "byb dir update" on public.admin_directives
  for update to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com')
  with check (coalesce(auth.jwt() ->> 'email', '') = 'admin@baseball.com');

grant select, insert, update on public.admin_directives to authenticated;
grant usage, select on sequence public.admin_directives_id_seq to authenticated;

-- 확인용: 남은 지시사항
-- select id, status, content, note, created_at, resolved_at
--   from public.admin_directives order by id desc limit 30;
