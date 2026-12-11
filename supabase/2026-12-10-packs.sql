-- 동네 뒷마당 야구 — 관리자 선물 팩 종류 확장 (2026-12-10, BUILD 2026-12-10.3)
-- ※ 2026-12-11.4 이후로는 supabase/gifts.sql 이 정본이다(같은 제약 + stars·silvergold).
-- 610장 카드·6등급 반영에 따라 gifts.pack_type 제약에 다이아·플래티넘·레전드 팩과
-- 그 선수 선택팩을 추가한다. 예전 제약(gifts_pack_type_check)이 남아 있으면
-- 관리자 선물이 check constraint 에서 거부된다(오류 코드 23514).
--
-- 실행: Supabase 대시보드 > SQL Editor 에 붙여 넣고 Run. (anon 키로는 DDL 을 실행할 수 없다)

alter table public.gifts drop constraint if exists gifts_pack_type_check;
alter table public.gifts add constraint gifts_pack_type_check
  check (pack_type in (
    'bronze', 'silver', 'gold',
    'diamond', 'platinum', 'legend',
    'choice_bronze', 'choice_silver', 'choice_gold',
    'choice_diamond', 'choice_platinum', 'choice_legend',
    'points', 'retrain',
    -- 2026-12-11(BUILD 2026-12-11.4): 스타 선물·상점 새 팩도 함께 허용 (이 파일만 실행해도 제약이 최신이 된다)
    'stars', 'silvergold'
  ));

comment on constraint gifts_pack_type_check on public.gifts is
  '관리자 선물 팩 종류 — 뽑기팩 6종(브론즈·실버·골드·다이아·플래티넘·레전드) + 선수 선택팩 6종 + 포인트·재훈련권 (2026-12-10)';

-- 확인용: 제약에 들어간 값
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'gifts_pack_type_check';
