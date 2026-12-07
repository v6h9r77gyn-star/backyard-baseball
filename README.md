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

## 게임 안의 계정 기능 (2026-12-08 추가)

`index.html` 은 `mini-apps/backyard-baseball/index.html` 의 게임 본편을 그대로 가져와,
피클 미니앱용 4자리 날짜 잠금만 걷어내고 계층을 붙인 것입니다.
이 웹 사본의 기준 스냅샷: **2026-12-08 00:27 KST 미니앱 버전**
(`md5 f0d8931239a27e5923550c177a73d9c7`, 439,442 bytes).
미니앱 본편이 더 바뀌면 같은 방식으로 다시 맞추면 됩니다:

1. `mini-apps/backyard-baseball/index.html` 을 이 폴더 `index.html` 로 복사
2. 아래 “계정 기능” 4종을 다시 붙임 — ① `<meta charset>` 뒤 `?debug=1` 오류 수집기
   ② `</style>` 앞 계정·랭킹 CSS 와 `</style>` 뒤 `supabase-js / config.js / byb-cloud.js` 스크립트
   ③ `<div class="lock" id="lock">…</div>` 잠금 마크업·게이트 스크립트·관련 CSS 제거
   ④ `</body>` 앞 계정 스크립트(로그인·저장·랭킹 연결) 와 타이틀의 `#acctBar`·`#acctNote`·시트 마크업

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
| `index.html` | 게임 본편 + 로그인·랭킹 UI (외부 CDN: `@supabase/supabase-js@2`) |
| `config.js` | Supabase 프로젝트 URL / anon key (공개용 값) |
| `supabase/schema.sql` | `player_saves` 테이블 + RLS 정책 + 랭킹 뷰 |
| `byb-cloud.js` | 로그인·세이브·랭킹 클라이언트 (supabase-js v2) |
| `.nojekyll` | Jekyll 빌드 없이 정적 파일 그대로 배포 |

## 저장 구조

`player_saves` 한 행이 한 사람의 세이브입니다.

- `user_id` — `auth.users(id)` 참조, 기본키 (1인 1세이브)
- `nickname` — 화면에 보이는 이름
- `stats` — 전적 `{games, wins, losses, ties, hrs, best}` (jsonb)
- `lineup` — 라인업 `[{n, pos}, ...]` (jsonb)
- `updated_at` — 마지막 저장 시각

RLS로 **본인 행만** 읽고 쓸 수 있고, 랭킹용으로 공개 뷰 `leaderboard`가
`nickname`, `stats`만 노출합니다 (user_id 비노출).
