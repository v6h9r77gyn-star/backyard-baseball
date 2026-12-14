-- 동네 뒷마당 야구 — 오류 신고 처리 상태 (BUILD 2026-12-14.2 · 관리자 지시 41)
--   "오류 신고 완료여부 확인가능하게"
--
-- 2026-12-14 에 실제 프로젝트(vzgezvutnrujomvypukm)에 아래 상태로 반영했다.
--   · 컬럼 status / resolved_at / note 추가 — 대시보드 Table Editor(bug_reports → Edit table)
--   · 정책 2개 — 대시보드 Policies 에서 생성
--     - byb bug select own  : select to authenticated using (user_id = auth.uid())
--     - byb bug update admin: update to authenticated using (auth.email() = 'admin@baseball.com')
--   · 기존 65행의 기본값에 따옴표가 섞여 들어간 값("'open'", "''")은 'open' / '' 로 정리했다.
-- 이 파일은 새 프로젝트나 스키마를 다시 세울 때 한 번 실행하면 같은 상태가 된다(여러 번 실행해도 안전).

alter table public.bug_reports add column if not exists status      text        not null default 'open';
alter table public.bug_reports add column if not exists resolved_at timestamptz;
alter table public.bug_reports add column if not exists note        text;   -- 관리자 처리 메모(없으면 null)

comment on column public.bug_reports.status      is '처리 상태: open(대기 중) | done(완료)';
comment on column public.bug_reports.resolved_at is '완료 처리한 시각 (되돌리면 null)';
comment on column public.bug_reports.note        is '관리자 처리 메모 — 신고한 본인 화면에도 보인다';

-- 상태 값 제한 (이미 있으면 건너뛴다)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bug_reports_status_check') then
    alter table public.bug_reports
      add constraint bug_reports_status_check check (status in ('open', 'done'));
  end if;
end $$;

create index if not exists byb_bug_status_idx on public.bug_reports (status, id desc);

-- 신고한 본인은 자기 신고를 읽을 수 있다 (신고 창의 '내가 보낸 신고' · 처리 상태 확인)
drop policy if exists "byb bug select own" on public.bug_reports;
create policy "byb bug select own" on public.bug_reports
  for select to authenticated
  using (user_id = auth.uid());

-- 관리자만 처리 상태·메모를 바꿀 수 있다
drop policy if exists "byb bug update admin" on public.bug_reports;
create policy "byb bug update admin" on public.bug_reports
  for update to authenticated
  using (auth.email() = 'admin@baseball.com');

grant update on public.bug_reports to authenticated;

-- 확인용
-- select status, count(*) from public.bug_reports group by status;
-- select id, status, resolved_at, note from public.bug_reports order by id desc limit 10;
