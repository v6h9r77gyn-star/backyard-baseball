# 동네 뒷마당 야구 (Backyard Baseball)

피클(Pickle) 없이도 웹 주소로 들어와 바로 플레이하고, 본인 전적·라인업·시즌 기록을
계정에 저장하는 독립 웹 버전.

- 사이트: https://v6h9r77gyn-star.github.io/backyard-baseball/
- 저장소: https://github.com/v6h9r77gyn-star/backyard-baseball (public)
- 호스팅: GitHub Pages (`gh-pages` 브랜치 루트)
- 로그인·기록 저장: Supabase (Auth + Postgres)
- DB 스키마: [`supabase/schema.sql`](supabase/schema.sql)

## Supabase 프로젝트

| 항목 | 값 |
| --- | --- |
| 프로젝트 | `backyard-baseball` (ref `vzgezvutnrujomvypukm`) |
| 조직 | 동네 뒷마당 야구 (Free 플랜) |
| 리전 | Asia-Pacific |
| Project URL | `https://vzgezvutnrujomvypukm.supabase.co` |
| 공개 키(anon) | `config.js` 의 `BYB_CONFIG.anonKey` (publishable key) |
| Auth | Email/Password, **Confirm email 꺼짐**(가입 즉시 로그인) |
| Site URL | `https://v6h9r77gyn-star.github.io/backyard-baseball/` |
| 대시보드 | https://supabase.com/dashboard/project/vzgezvutnrujomvypukm |

실서버에서 확인한 동작(2026-12-08): 가입 즉시 세션 발급 → `save`(insert) → `load` →
재저장(update, 라인업 유지) → 랭킹 조회(anon) → `signOut` 모두 정상,
다른 계정이 남의 행을 읽거나 고치는 것은 RLS로 차단됨.

## 선수 카드 · 보관함 · 랜덤팩 (2026-12-08 추가)

`cards.js` 가 게임 본편 뒤에 붙어 카드 시스템을 맡습니다(게임 본편 로직은 그대로 두고
`lineupSave` / `applyLineup` / `openBullpen` / `saveRecord` 를 감싸는 방식).

| 위치 | 내용 |
| --- | --- |
| 카드 풀 | **213장** = MLB 200장(`H001~H120` 타자 120 · `P001~P080` 투수 80, 첨부 엑셀 그대로) + 시작 기본 13장(`B001~B013`, 브론즈 40~50대) |
| 기본 13장 | 타자 9명(포지션별) + 투구폼 4종 투수 4명(오버·쓰리쿼터·사이드·**언더**) · 첫 방문 시 자동 보유 + **웰컴 랜덤팩 2개** |
| 타이틀 버튼 | `🃏 선수 보관함`(보유 수) · `🎁 카드 뽑기`(보유 팩 수) |
| 보관함 | 전체 213장을 **보유/미획득 · 등급(골드·실버·브론즈) · 타자/투수** 로 필터. 보유 카드는 컬러 + `보유 ×n`, 미획득 카드는 회색 + 🔒 로 잠기고 **상세에서 라인업 버튼이 없으며 선택 시도도 거부**된다 |
| 카드 상세 | 40~99 스탯 4종(타자 파워·정확·주루·수비 / 투수 구속·구위·변화·수비) 막대, 등급·포지션·투구폼, 보유 수량, `라인업에 넣기` |
| 뽑기 | 팩 1개 = 1장. **골드 5% · 실버 25% · 브론즈 70%**. 중복은 조각/TP 없이 **보관함 보유 수량(×n)** 만 올라간다 |
| 보상 | 경기 1판 완료 시 **랜덤팩 +1**, 승리 시 **+1 더**(결과 화면에 `카드 보상 · 랜덤팩 +n`) |
| 라인업 | 9자리(포지션 8 + 선발 P) + **자동 불펜 3명**(라인업 밖 보유 투수 중 구위 순). 자리 선택 → **보유 카드만** 목록에 뜨고, 카드가 이미 다른 타순에 있으면 자리를 맞바꾼다. ▲▼ 타순, 포지션 칩으로 수비 위치 교체 |
| 경기 반영 | 카드 스탯이 엔진 등급으로 매핑된다 — 40 → 1.90, 60 → 2.95, 80 → 4.00, 99 → 5.00 (`cards.js` 의 `rat()`). 타자 `정확→bat`, `파워→pow`, `주루→spd`, 수비→`fld`, 투수 `구속→vel`, `구위→ctl`, `변화→brk`(변화구 휘는 폭·타자 속임수), 투구폼 4종은 투구 모션·릴리스 높이·궤적, 타석 좌/우/양타는 타격 자세에 반영 |
| 저장 | `localStorage['byb.cardstate.v1']` → 로그인 시 `player_saves.lineup` jsonb 의 `{ cardLineup, cards:{ ownedCards, packs } }` 로 자동 upsert, 로그인/새로고침 시 복원. `stats` 는 전적 숫자만 남겨 **공개 랭킹 뷰에 카드 정보가 노출되지 않는다** |
| 미니앱 신기능 | 결과 판 **3페이지**(Game Summary · Team Statistics · Pitching Stats, ◀▶/←→), 투수 기록 IP·H·R·SO·BB·PT, 최우수 투수, 상대 선발 로테이션, 경기 중 **벤치 3명 대타·수비**, 3이닝/6이닝/9이닝 부제 — 모두 카드 라인업 위에서 그대로 동작 |

주의: 보유 카드·팩은 `stats` 가 아니라 `lineup` jsonb 에 들어갑니다(랭킹 뷰가 `stats` 를
공개하므로). 예전에 `stats.ownedCards` 로 저장된 행도 읽을 수 있게 `applyCloud()` 가
두 형태를 모두 받습니다.

## 게임 안의 계정 기능 (2026-12-08 추가)

`index.html` 은 `mini-apps/backyard-baseball/index.html` 의 게임 본편을 그대로 가져와,
피클 미니앱용 4자리 날짜 잠금만 걷어내고 계층을 붙인 것입니다.
이 웹 사본의 기준 스냅샷: **2026-12-08 04:20 KST 미니앱 버전**
(`md5 f5d34d7cd13be7395c80c3e8754fbc5f`, 525,619 bytes · 11,010줄 — G1~G6 7차 피드백 반영분).
미니앱 본편이 더 바뀌면 `tmp/index.before.html` 처럼 직전 스냅샷을 하나 남겨 두고
`git merge-file --diff3` 3-way 병합으로 맞추면 됩니다(이번 동기화도 그 방식):

```bash
git merge-file -p --diff3 -L base -L web -L mini web/index.html base.html mini/index.html > merged.html
```

병합 뒤 손으로 맞춰야 하는 지점은 두 곳뿐입니다.
1. `showHud` 의 `#batStats`(웹 카드용 dispStat) ↔ 미니앱의 `#batToday` — 미니앱 쪽을 채택
2. `boot()` 뒤 `entry gate`(웹은 제거) ↔ `if (DEBUG) {` 테스트 훅 래퍼 — 게이트는 빼고 DEBUG 래퍼는 유지

그리고 아래 “계정 기능” 4종과 카드 계층이 그대로 살아 있는지 확인합니다 — ① `<meta charset>` 뒤 `?debug=1` 오류 수집기
② `</style>` 앞 계정·랭킹·카드 CSS 와 `</style>` 뒤 `supabase-js / config.js / byb-cloud.js` 스크립트
③ `<div class="lock" id="lock">…</div>` 잠금 마크업·게이트 스크립트·관련 CSS 제거
④ `</body>` 앞 계정 스크립트(로그인·저장·랭킹 연결) 와 타이틀의 `#acctBar`·`#acctNote`·시트 마크업

### 카드 계층과 미니앱 신기능이 만나는 곳 (2026-12-08 7차 동기화)

`cards.js` 가 라인업을 대신 그리기 때문에(`W.openLineup/renderLineup/applyLineup` 교체),
미니앱에서 새로 들어온 **벤치 3명 + 경기 중 대타·수비** 와 **경기 시작 시 로스터 초기화** 는
아래처럼 이어 붙였습니다.

| 지점 | 처리 |
| --- | --- |
| `renderLineup2()` | 끝에서 `syncBenchStrip()` — `LU.readOnly/bench/draft` 를 카드 상태에 맞추고 `renderBenchStrip()` 호출 |
| 경기 전 라인업 | `#luBench` 를 `display:none` — 경기 전 로스터 관리는 카드 라인업이 맡는다 |
| 경기 중 라인업(읽기 전용) | 벤치 3명 띠 + `대타`/`수비` 버튼. 타석 중에 누르면 `G.pendingSub` 로 예약되고 다음 타자에서 적용 |
| `rowHTML()` | 경기 중에는 `MY_TEAM.players[i].n`(실제 타자)을 보여 준다 — 대타로 바뀐 이름이 목록에도 반영 |
| `W.resetRosters` | 미니앱이 경기 시작 때 kid 로스터로 되돌리므로, 감싸서 카드 라인업이 있으면 곧바로 `applyTeam()` 재적용 |
| `applySub()` | 카드 선수는 `ROSTER_POS` 에 없어서 `out.pos = ROSTER_POS[out.n] || out.pos` 로 원래 자리를 지킨다 |

| 위치 | 내용 |
| --- | --- |
| 타이틀 우측 상단 | `로그인 · 가입` (비로그인 시) / `닉네임` 배지 + `로그아웃` (로그인 시), `랭킹` |
| 로그인 시트 | 로그인 / 회원가입 탭 — 이메일 + 비밀번호 + (가입 시) 닉네임, `로그인 없이 그냥 플레이` |
| 랭킹 시트 | `BYBCloud.leaderboard()` 로 닉네임·경기·승·패·홈런·최고득점 TOP 20 (승리 → 최고득점 순, 내 행 강조) |
| 저장 시점 | 경기 종료(`saveRecord`)·라인업 적용(`lineupSave`) 직후 자동 `upsert`, 화면 아래 `저장됨` 토스트 |
| 복원 시점 | 로그인·새로고침 시 `BYBCloud.load()` → `byb.games/wins/losses/ties/hrs/best` 와 `byb.lineup` 복원 |

- 새로 가입하면 **그 브라우저에 쌓인 게스트 기록**이 그대로 계정에 올라갑니다(서버에 이미 기록이 있으면 서버 기록이 기준).
- 비로그인(게스트)도 그대로 플레이할 수 있고, 기록은 브라우저 localStorage 에만 남습니다.
- 비밀번호는 Supabase Auth(`auth.users`)에만 저장되고 `player_saves` 에는 저장되지 않습니다(비밀번호 컬럼 자체가 없음).
- `index.html?debug=1` 로 열면 `window.__errs` 에 콘솔 오류가 수집됩니다(평소 방문에는 수집기 자체가 켜지지 않음).

## 배포 방법 (중요)

Pages 는 `gh-pages` 브랜치를 배포 소스로 쓰도록 설정되어 있습니다
(Pickle 의 GitHub 연결에는 Pages 설정 변경·워크플로 추가 권한이 없어서,
`gh-pages` 브랜치를 만들어 올리는 방식으로 자동 활성화했습니다).

그래서 파일을 고쳤을 때는 **`main` 과 `gh-pages` 두 브랜치에 모두** 올려야 사이트가 갱신됩니다:

```bash
git add -A && git commit -m "..."
git push origin HEAD:main HEAD:gh-pages
```

제출 후 20~60초 안에 https://v6h9r77gyn-star.github.io/backyard-baseball/ 에 반영됩니다.

## 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 게임 본편 + 로그인·랭킹 UI + 카드 화면 마크업 (외부 CDN: `@supabase/supabase-js@2`) |
| `cards.js` | 200장 카드 데이터·보관함·뽑기·라인업 연결·엔진 스탯 매핑 |
| `config.js` | Supabase 프로젝트 URL / anon key (공개용 값) |
| `supabase/schema.sql` | `player_saves` 테이블 + RLS 정책 + 랭킹 뷰 |
| `byb-cloud.js` | 로그인·세이브·랭킹 클라이언트 (supabase-js v2) |
| `.nojekyll` | Jekyll 빌드 없이 정적 파일 그대로 배포 |

## 저장 구조

`player_saves` 한 행이 한 사람의 세이브입니다.

- `user_id` — `auth.users(id)` 참조, 기본키 (1인 1세이브)
- `nickname` — 화면에 보이는 이름
- `stats` — 전적 `{games, wins, losses, ties, hrs, best}` (jsonb)
- `lineup` — 카드 라인업 `{ cardLineup:{order:[{id,pos}...9]}, cards:{ownedCards:{id:수량}, packs:n} }` (jsonb)
  (예전 형식 `[{n, pos}, ...]` 도 계속 읽습니다)
- `updated_at` — 마지막 저장 시각

RLS로 **본인 행만** 읽고 쓸 수 있고, 랭킹용으로 공개 뷰 `leaderboard`가
`nickname`, `stats`만 노출합니다 (user_id 비노출).

## 2026-12-08 업데이트 — 화면 잘림 · 로그인 · 카드 · 랭킹/마스터 · 관리자

- **타이틀 화면 레이아웃**: 짧은 모바일 뷰포트(390x600~660)에서도 위아래가 잘리지 않게 스크롤/컴팩트 처리.
  상단 계정 줄(로그인·가입 / 내 기록 / 랭킹 / 관리자)을 제목과 겹치지 않는 흐름 안 1행으로 정리.
  구장 선택 카루셀은 한 화면에 카드 4장이 정확히 맞고 스크롤 스냅으로 넘어간다.
- **카드팩**: 로그인 계정에서만 지급·개봉(게스트는 안내만). 등급은 실버 28% · 브론즈 72% (골드 미출현).
- **내 기록**: 경기·승·패·무·이닝·득점·홈런·최고점 + 최근 경기 6건 + 랭킹 마스터 전적. 계정에 자동 저장.
- **라인업/투수진**: 타자 9명(지명타자 포함) + 후보 3명, 선발 4명 + 불펜 4명. player_saves 에 저장되어 재로그인·새로고침에도 유지.
- **순위표**: 일반/랭킹 마스터 탭. 이닝 표시, 플레이어를 누르면 보유 카드·라인업·전적 조회. 관리자(👑)는 항상 1위, QA 계정은 순위표에서 제외.
- **랭킹 마스터**: 상대 덱과 9이닝 자동 대결(AI vs AI). 이닝별 점수표·주요 장면·레이팅(ELO) 반영.
- **관리자**: `admin`(admin@baseball.com) / 123456 · 닉네임 관리자 · 전체 213장 보유 · 전체 회원 패널.
- **QA**: `qabot@baseball.com` / 123456 · 닉네임 QA봇. 이 계정은 경기 시작 시 자동 플레이(자동 스윙·자동 투구·자동 송구)로 화면을 검증한다.
- **타격 보조 기본 OFF**: 스윙 스팟·피치 로케이터를 기본으로 꺼서 공의 궤적을 직접 보고 친다(Game Options에서 켤 수 있음).


## 2026-12-08 업데이트 2 — 랭킹 마스터 진입 · 난이도별 상대/보상 · OVR/등급 색 · 오류·민원 · 접속 현황 · 5초 공지

- **랭킹 마스터 전용 버튼**: 타이틀 `PLAY BALL` 옆 `⚔ 랭킹 마스터` 버튼 → `랭킹 마스터` 탭이 바로 열린다.
  마스터 기록이 없는 일반 회원까지 **대결 가능한 전체 상대 목록**(QA 제외)이 나오고, `⚔`를 누르면 바로 9이닝 자동 대결.
- **난이도별 상대 팀**: 쉬움 `옆집 꼬마들`(브론즈 9) · 보통 `옆집 라이벌`(브론즈+실버) · 어려움 `옆집 올스타`(실버+골드 에이스 Skubal).
  타이틀 부제(상대 … ▸ 라인업)를 누르면 상대 타순 9명 + 선발 + 불펜을 등급 색·평균 능력치와 함께 볼 수 있고, 경기에 실제로 이 선수들이 나온다.
- **난이도별 승리 보상 팩 3종**: 이기면 쉬움 `브론즈 팩`(브론즈만) · 보통 `브론즈·실버 팩`(실버 28%) · 어려움 `하드 팩`(실버 55%) 1개.
  패배·무승부는 보상 없음. 팩 개수는 종류별로 `player_saves.lineup.cards.packsBy` 에 저장·복원된다(예전 `packs` 값은 브론즈·실버 팩으로 이전).
- **OVR(카드 평균)**: 타자 `(파워+정확+주루)/3`, 투수 `(구속+구위+변화)/3`. 보관함 타일·카드 상세·라인업(타순/후보/선발/불펜)·선수 선택·팩 개봉·다른 플레이어 라인업까지 모두 표시.
- **등급 색 강화**: 브론즈=구리/갈색, 실버=쿨그레이 은색, 골드=선명한 황금색으로 카드 배경·테두리·평균 배지 색을 맞췄다(미획득 카드도 등급 색을 흐리게 유지).
- **오류·민원**: 타이틀 상단 `🐞 오류·민원` 버튼과 경기 중 `TIME OUT` 패널에서 작성. 유형(오류/민원)·제목·내용 + 현재 화면·이닝·점수·난이도가 `bug_reports` 에 저장되고 비로그인도 접수된다.
  관리자 패널에서 `[오류]`/`[민원]` 태그와 작성자·시각·내용을 본다.
- **접속 현황**: 로그인 중이면 현재 화면(타이틀/보관함/팩/라인업/경기 중 난이도·회·점수/랭킹 마스터 …)을 `stats.activity` 로 6초·12초 간격 저장.
  관리자 패널 상단에 🟢 온라인(최근 30초) / 마지막 접속 시각과 현재 활동이 4초마다 갱신된다.
- **5초 공지**: 관리자 패널 입력창 + 대상(전체/특정 회원) → `notices` 저장. 접속 중인 화면은 4초 폴링으로 받아 최상위(z 90) 배너로 5초 표시 후 자동으로 사라진다(중복 표시 없음).
- **DB 추가**: `bug_reports`(kind 포함), `notices` 테이블 + RLS(신고 insert는 anon 허용·목록은 admin@baseball.com 만 / 공지 select 전체·insert는 관리자만). `supabase/schema.sql` 참고.
