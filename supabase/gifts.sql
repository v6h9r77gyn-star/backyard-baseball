-- 동네 뒷마당 야구 — 관리자 선물(카드팩) 스키마
-- schema.sql 8장과 같은 내용입니다.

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

comment on table public.gifts is '동네 뒷마당 야구 관리자 선물(카드팩)';

/* 2026-12-10: 다이아·플래티넘·레전드 팩과 그 선택팩(choice_diamond·choice_platinum·choice_legend)까지 허용.
   2026-12-11(BUILD 2026-12-11.4): 스타(⭐) 선물 'stars' 추가 — 1개 = 100⭐.
   예전 제약이 남아 있으면 관리자 선물이 gifts_pack_type_check 에서 거부된다(오류 23514). */
alter table public.gifts drop constraint if exists gifts_pack_type_check;
alter table public.gifts add constraint gifts_pack_type_check
  check (pack_type in ('bronze', 'silver', 'gold', 'silvergold', 'diamond', 'platinum', 'legend', 'choice_bronze', 'choice_silver', 'choice_gold', 'choice_diamond', 'choice_platinum', 'choice_legend', 'points', 'stars', 'retrain'));

comment on constraint gifts_pack_type_check on public.gifts is
  '관리자 선물 종류 — 뽑기팩 6종 · 선수 선택팩 6종 · 포인트·스타·재훈련권 (2026-12-11)';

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
