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
| `index.html` | 사이트 첫 화면 |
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
