-- 동네 뒷마당 야구 — 관리자 스타(⭐) 선물 추가 (2026-12-11, BUILD 2026-12-11.4)
--
-- 관리자 패널 선물 드롭다운에 `스타(⭐) · 1개 = 100⭐`(pack_type = 'stars')와
-- 상점 신규 팩 '실버·골드·다이아 팩'(pack_type = 'silvergold')이 추가되었다.
-- 이 값이 gifts_pack_type_check 에 없으면 insert 가 23514 로 거부된다.
--
-- 2026-12-10-packs.sql 의 팩 종류(다이아·플래티넘·레전드 + 선택팩 3종)도 함께 넣어
-- 두 파일 중 무엇을 실행했어도 제약이 하나로 맞도록 한다.
--
-- 실행: Supabase 대시보드 > SQL Editor 에 붙여 넣고 Run. (anon 키로는 DDL 을 실행할 수 없다)

alter table public.gifts drop constraint if exists gifts_pack_type_check;
alter table public.gifts add constraint gifts_pack_type_check
  check (pack_type in (
    'bronze', 'silver', 'gold', 'silvergold',
    'diamond', 'platinum', 'legend',
    'choice_bronze', 'choice_silver', 'choice_gold',
    'choice_diamond', 'choice_platinum', 'choice_legend',
    'points', 'stars', 'retrain'
  ));

comment on constraint gifts_pack_type_check on public.gifts is
  '관리자 선물 종류 — 뽑기팩 7종(브론즈·실버·골드·실버골드다이아·다이아·플래티넘·레전드) + 선수 선택팩 6종 + 포인트·스타·재훈련권 (2026-12-11)';

-- 확인용: 제약에 들어간 값
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'gifts_pack_type_check';
