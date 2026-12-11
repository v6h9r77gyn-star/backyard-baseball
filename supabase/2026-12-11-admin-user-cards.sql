-- ─────────────────────────────────────────────────────────────
-- 동네 뒷마당 야구 — 관리자: 특정 유저의 보유 카드·팩 지우기 (BUILD 2026-12-11.11)
--   2026-12-11 지시: "관리자가 특정유저의 카드 지우는 기술 추가"
--
-- player_saves 는 RLS 로 **본인 행만** update 할 수 있어서 관리자도 남의 카드를 못 고친다.
-- 그래서 SECURITY DEFINER 함수 하나로만 고치고, 함수 첫 줄에서 호출자가
-- admin@baseball.com 인지 확인한다(아니면 42501 로 거절 — 일반 유저는 호출 불가).
--
-- 지우는 곳
--   lineup.cards.ownedCards   카드 ID → 수량
--   lineup.cards.packs / packsBy  (clear_packs = true 면 전부 0)
--   lineup.cardLineup         지운 카드가 라인업에 있으면 통째로 null → 클라이언트가 자동 재편성
--   stats.roster.own / ownq / train / enh / rest   같은 카드의 기록도 함께 정리
--   lineup.cards.cardsAt      미래 시각으로 올려, 대상 유저가 새로고침하면 서버 상태를 정본으로 채택
--
-- 등급 일괄 삭제(레전드 전체 등)는 카드 등급표가 클라이언트(cards.js)에만 있으므로
-- 관리자 화면이 해당 등급의 카드 ID를 풀어 remove_ids 로 보낸다.
--
-- 호출 예
--   select public.admin_user_cards('<uuid>', array['H121'], null, false, null);
--   select public.admin_user_cards('<uuid>', null, array['H121'], false, null);   -- 되돌리기
--   select public.admin_user_cards('<uuid>', null, null, true, null);             -- 팩 초기화
-- ─────────────────────────────────────────────────────────────

create or replace function public.admin_user_cards(
  target_uid   uuid,
  remove_ids   text[]  default null,    -- 지울 카드 ID
  add_ids      text[]  default null,    -- 되돌리기용 카드 ID (관리자 실수 복구·테스트 원복)
  clear_packs  boolean default false,   -- 보유 팩 전부 0
  set_cards_at bigint  default null     -- cardsAt 강제 지정(없으면 지금+10분 / 기존값+1초 중 큰 값)
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  caller    text := coalesce(auth.jwt() ->> 'email', '');
  lu        jsonb;
  st        jsonb;
  cards     jsonb;
  roster    jsonb;
  owned     jsonb;
  new_owned jsonb := '{}'::jsonb;
  rms       text[] := '{}'::text[];
  adds      text[] := '{}'::text[];
  k         text;
  at        bigint;
  removed   int := 0;
  added     int := 0;
  packs_out jsonb;
begin
  -- ① 관리자 검증 — 이 함수가 유일한 문이고, 문 안에서 잠근다
  if caller <> 'admin@baseball.com' then
    raise exception 'not admin' using errcode = '42501';
  end if;
  if target_uid is null then
    raise exception 'target_uid required' using errcode = '22004';
  end if;

  select lineup, stats into lu, st
    from public.player_saves where user_id = target_uid;
  if not found then
    raise exception 'no save row for %', target_uid using errcode = 'P0002';
  end if;

  if jsonb_typeof(lu) is distinct from 'object' then lu := '{}'::jsonb; end if;
  if jsonb_typeof(st) is distinct from 'object' then st := '{}'::jsonb; end if;
  cards := case when jsonb_typeof(lu -> 'cards') = 'object' then lu -> 'cards' else '{}'::jsonb end;
  owned := case when jsonb_typeof(cards -> 'ownedCards') = 'object' then cards -> 'ownedCards' else '{}'::jsonb end;

  -- ② 받은 ID 목록 정리(null·공백 제거, 길이 제한)
  if remove_ids is not null then
    select coalesce(array_agg(distinct trim(x)), '{}'::text[]) into rms
      from unnest(remove_ids) as x
     where x is not null and trim(x) <> '' and length(trim(x)) <= 24;
  end if;
  if add_ids is not null then
    select coalesce(array_agg(distinct trim(x)), '{}'::text[]) into adds
      from unnest(add_ids) as x
     where x is not null and trim(x) <> '' and length(trim(x)) <= 24;
  end if;

  -- ③ 보유 카드에서 지우기
  for k in select jsonb_object_keys(owned) loop
    if k = any(rms) then
      removed := removed + 1;
    else
      new_owned := new_owned || jsonb_build_object(k, owned -> k);
    end if;
  end loop;

  -- ④ 되돌리기(추가) — 없던 카드는 1장으로
  if array_length(adds, 1) is not null then
    foreach k in array adds loop
      if not (new_owned ? k) then added := added + 1; end if;
      new_owned := jsonb_set(new_owned, array[k],
        to_jsonb(greatest(1, coalesce((new_owned ->> k)::int, 0))), true);
    end loop;
  end if;

  cards := cards || jsonb_build_object('ownedCards', new_owned);

  -- ⑤ 팩 초기화
  if clear_packs then
    cards := cards || jsonb_build_object(
      'packs', 0,
      'packsBy', jsonb_build_object('bronze', 0, 'silver', 0, 'gold', 0,
                                    'diamond', 0, 'platinum', 0, 'legend', 0));
  end if;

  -- ⑥ cardsAt — 미래로 올려 대상 유저가 새로고침하면 서버 값을 정본으로 채택하게 한다
  --    실제로 바뀐 것이 없으면 올리지 않는다(빈 호출이 기기의 새 카드를 덮지 않게)
  at := coalesce((cards ->> 'cardsAt')::bigint, 0);
  if removed > 0 or added > 0 or clear_packs or set_cards_at is not null then
    at := coalesce(set_cards_at,
          greatest(round(extract(epoch from now()) * 1000)::bigint + 600000, at + 1000));
  end if;
  cards := cards || jsonb_build_object('cardsAt', at);
  lu := lu || jsonb_build_object('cards', cards);

  -- ⑦ 라인업에 지운 카드가 있으면 cardLineup 을 비운다 → 클라이언트 autoLineup 재편성
  if array_length(rms, 1) is not null and jsonb_typeof(lu -> 'cardLineup') = 'object' then
    if exists (
      select 1 from jsonb_array_elements(coalesce(lu -> 'cardLineup' -> 'order', '[]'::jsonb)) as o
        where (o ->> 'id') = any(rms)
      union all
      select 1 from jsonb_array_elements_text(coalesce(lu -> 'cardLineup' -> 'bench', '[]'::jsonb)) as t(v)
        where v = any(rms)
      union all
      select 1 from jsonb_array_elements_text(coalesce(lu -> 'cardLineup' -> 'start', '[]'::jsonb)) as t(v)
        where v = any(rms)
      union all
      select 1 from jsonb_array_elements_text(coalesce(lu -> 'cardLineup' -> 'bull', '[]'::jsonb)) as t(v)
        where v = any(rms)
    ) then
      lu := lu || jsonb_build_object('cardLineup', 'null'::jsonb);
    end if;
  end if;

  -- ⑧ stats.roster — 공개 랭킹 뷰·관리자 목록이 보는 사본도 같은 카드를 지운다
  if jsonb_typeof(st -> 'roster') = 'object' and array_length(rms, 1) is not null then
    roster := st -> 'roster';
    if jsonb_typeof(roster -> 'own') = 'array' then
      roster := roster || jsonb_build_object('own', coalesce((
        select jsonb_agg(v) from jsonb_array_elements_text(roster -> 'own') as t(v)
         where v <> all(rms)), '[]'::jsonb));
    end if;
    if jsonb_typeof(roster -> 'ownq') = 'object' then
      roster := roster || jsonb_build_object('ownq', (roster -> 'ownq') - rms);
    end if;
    if jsonb_typeof(roster -> 'train') = 'object' then
      roster := roster || jsonb_build_object('train', (roster -> 'train') - rms);
    end if;
    if jsonb_typeof(roster -> 'enh') = 'object' then
      roster := roster || jsonb_build_object('enh', (roster -> 'enh') - rms);
    end if;
    if jsonb_typeof(roster -> 'rest') = 'object' then
      roster := roster || jsonb_build_object('rest', (roster -> 'rest') - rms);
    end if;
    if clear_packs then
      roster := roster || jsonb_build_object('packsBy', cards -> 'packsBy');
    end if;
    st := st || jsonb_build_object('roster', roster);
  end if;

  -- ⑨ 저장(updated_at 은 트리거가 갱신)
  update public.player_saves
     set lineup = lu,
         stats  = st
   where user_id = target_uid;

  packs_out := jsonb_build_object(
    'packs', coalesce((cards ->> 'packs')::int, 0),
    'packsBy', coalesce(cards -> 'packsBy', '{}'::jsonb));

  return jsonb_build_object(
    'ok', true,
    'uid', target_uid,
    'removed', removed,
    'added', added,
    'remaining', (select count(*) from jsonb_object_keys(new_owned)),
    'owned', new_owned,
    'packs', packs_out -> 'packs',
    'packsBy', packs_out -> 'packsBy',
    'cardsAt', at);
end;
$$;

comment on function public.admin_user_cards(uuid, text[], text[], boolean, bigint)
  is '동네 뒷마당 야구 — 관리자(admin@baseball.com)만: 특정 유저의 보유 카드·팩 정리. cardsAt 을 미래로 올려 대상 기기가 서버 상태를 채택하게 한다.';

-- anon 에게는 실행 권한을 주지 않는다(함수 안의 관리자 검증과 이중 잠금)
revoke all on function public.admin_user_cards(uuid, text[], text[], boolean, bigint) from public;
revoke all on function public.admin_user_cards(uuid, text[], text[], boolean, bigint) from anon;
grant execute on function public.admin_user_cards(uuid, text[], text[], boolean, bigint) to authenticated;

-- 확인용
--   select lineup -> 'cards' from public.player_saves where user_id = '<uuid>';
--   (아무것도 지우지 않는 호출은 cardsAt 을 올리지 않으므로 상태 조회로도 안전하다)

-- ─────────────────────────────────────────────────────────────
-- 지키개 — 서버 cardsAt 이 기기보다 나중이면 기기의 저장이
--   카드·팩·라인업·roster 를 되돌리지 못하게 한다.
--
--   로그인한 기기는 12초마다 하트비트로 자기 저장을 통째로 올린다. 그 기기가 아직
--   새로고침 전이면 옛 카드 목록을 그대로 다시 써서 관리자의 삭제가 몇 초 만에 되살아난다.
--   그래서 클라이언트의 applyCloud 와 같은 규칙(서버 cardsAt 이 더 나중이면 서버가 정본)을
--   쓰기 쪽에도 둔다. 기기는 새로고침해 서버 값을 받아 가면 cardsAt 이 같이 올라가므로
--   그 뒤의 정상 저장은 그대로 통과한다.
-- ─────────────────────────────────────────────────────────────
create or replace function public.byb_guard_newer_cards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_at bigint := 0;
  old_at bigint := 0;
begin
  if jsonb_typeof(old.lineup) = 'object' and jsonb_typeof(old.lineup -> 'cards') = 'object'
     and (old.lineup -> 'cards' ->> 'cardsAt') ~ '^[0-9]{1,19}$' then
    old_at := (old.lineup -> 'cards' ->> 'cardsAt')::bigint;
  end if;
  if old_at <= 0 then
    return new;                     -- 서버에 cardsAt 기록이 없으면 그냥 통과(옛 저장 호환)
  end if;
  if jsonb_typeof(new.lineup) = 'object' and jsonb_typeof(new.lineup -> 'cards') = 'object'
     and (new.lineup -> 'cards' ->> 'cardsAt') ~ '^[0-9]{1,19}$' then
    new_at := (new.lineup -> 'cards' ->> 'cardsAt')::bigint;
  end if;
  if new_at >= old_at then
    return new;                     -- 기기가 서버보다 새 상태 — 그대로 받는다
  end if;

  -- 서버가 더 나중 — 카드·팩·라인업과 그에서 파생한 stats.roster 만 서버 값을 유지한다
  if jsonb_typeof(new.lineup) is distinct from 'object' then
    new.lineup := '{}'::jsonb;
  end if;
  new.lineup := jsonb_set(new.lineup, '{cards}', old.lineup -> 'cards', true);
  if old.lineup ? 'cardLineup' then
    new.lineup := jsonb_set(new.lineup, '{cardLineup}', old.lineup -> 'cardLineup', true);
  end if;
  if jsonb_typeof(old.stats) = 'object' and (old.stats ? 'roster')
     and jsonb_typeof(new.stats) = 'object' then
    new.stats := jsonb_set(new.stats, '{roster}', old.stats -> 'roster', true);
  end if;
  return new;
end;
$$;

comment on function public.byb_guard_newer_cards()
  is '동네 뒷마당 야구 — 서버 cardsAt 이 더 나중이면 기기 저장이 카드·팩·라인업을 되돌리지 못하게 한다(관리자 카드 삭제 유지).';

drop trigger if exists byb_player_saves_cards_guard on public.player_saves;
create trigger byb_player_saves_cards_guard
  before update on public.player_saves
  for each row execute function public.byb_guard_newer_cards();
