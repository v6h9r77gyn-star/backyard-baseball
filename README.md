# 동네 뒷마당 야구 (Backyard Baseball)

피클(Pickle) 없이도 웹 주소로 들어와 바로 플레이하고, 본인 전적·라인업·시즌 기록을
계정에 저장하는 독립 웹 버전.

- 사이트: https://v6h9r77gyn-star.github.io/backyard-baseball/
- 호스팅: GitHub Pages (`main` 브랜치 루트, 공개 저장소)
- 로그인·기록 저장: Supabase (Auth + Postgres)
- DB 스키마: [`supabase/schema.sql`](supabase/schema.sql)

## 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 사이트 첫 화면 |
| `config.js` | Supabase 프로젝트 URL / anon key (공개용 값) |
| `supabase/schema.sql` | `player_saves` 테이블 + RLS 정책 + 랭킹 뷰 |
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
