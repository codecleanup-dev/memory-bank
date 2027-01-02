# 해소 큐의 게이트된 정리 (relation resolve)

- 날짜: 2026-10-05
- 브랜치: `feature/261005-relation-resolution`
- 배경: `memory-bank consistency` 는 활성-활성 CONTRADICTS/SUPERSEDES 쌍을 보고만 한다(report-first). 이 머신에서 그 큐가 CONTRADICTS 1,229쌍, SUPERSEDES 693쌍으로 정체돼 있었다. `docs/2026-07-25-principle-contradicts.md` 가 허용한 "명시적으로 게이트된 파이프라인" 을 추가한다.

## 측정 (2026-10-05, 활성 쌍 40개 무작위)

- consolidator 는 살아 있고 커서가 최신이다. 다만 유사도 0.95 이상 중복만 다루어 0.89~0.95 구간의 관계 쌍은 대상이 아니다.
- haiku 단일 판정은 CONTRADICTS 32쌍 중 25쌍을 TRUE_CONFLICT 로 찍었지만 사람이 보면 대부분 서로 무관한 두 사실이다("블로그는 HTML explain-box" 와 "기술 설명은 한국어 JSON" 을 0.95 확신으로 충돌). 진짜 충돌은 6~8쌍이다.
- SUPERSEDES 표본 8쌍 중 7쌍은 같은 날 추출된 거의 같은 문장이거나 명백한 대체였다.

## 설계

두 축을 비대칭으로 다룬다.

| 축 | 팩트 변경 | 간선 변경 | 사람 몫 |
| --- | --- | --- | --- |
| CONTRADICTS | 없음 | UNRELATED → 삭제(아카이브), RELATED_NOT_CONFLICTING → INFLUENCES, 중복 모양 → SUPERSEDES 로 재분류 | TRUE_CONFLICT 는 큐에 남긴다 |
| SUPERSEDES | 위원회 ≥ 0.9, 같은 scope, 패자가 더 많이 확인되지 않았을 때만 패자 `is_active=0` + `fact_revisions` 기록 | BOTH_VALID → INFLUENCES, UNRELATED → 삭제 | dry-run 목록을 보고 `--apply` 를 내리는 것 |

- 임계값: 간선 행동(삭제·재분류) 0.6, 팩트 퇴역 0.9. 간선 행동은 로그로 되돌릴 수 있어 낮은 확신으로 충분하다. 처음엔 0.8 이었는데 라이브 실측(459쌍 중 "무관/충돌 아님" 374쌍이 0.55~0.75)에서 큐의 80% 를 손대지 못해 2026-10-05 Lucy 결정으로 0.6 으로 내렸다. 임계값을 바꾼 뒤에는 `--replan` 으로 이미 기록된 판정에 새 정책을 다시 적용한다(모델 호출 없음, 판정 입력이 기록과 같은 쌍만).
- 판정은 `principle-check` 와 같은 위원회(기본 3표, 과반, 표마다 순서 섞기). confidence 는 합의한 표의 **하위 중앙값**이다. 짝수 표에서 위쪽 가운데를 고르면 0.99 한 표가 0.1 표를 끌고 퇴역 기준을 넘길 수 있어서, 위원회는 덜 확신하는 절반만큼만 확신한다고 본다. 기본 모델은 추출보다 강한 `sonnet` (`--model` 로 변경). 표 하나가 같은 쌍에 서로 다른 판정을 내면 그 쌍에 대해 무효표이고, confidence 가 [0, 1] 의 유한수가 아닌 항목은 집계에서 뺀다(보정하지 않는다). 단일 판정이 한 쌍에 두 판정을 내면 그 쌍은 행동 없이 넘어간다.
- 모든 변경은 `relation_resolution_log` 테이블에 변경 전 상태(간선 행, 두 팩트 원문, 판정)와 함께 **같은 트랜잭션으로** 기록된다. 기록 없는 변경은 생길 수 없다. `<index-dir>/relation-resolution.jsonl` 은 그 행의 best-effort 미러이고, 미러 쓰기 실패는 집계만 한다. 되돌리기는 이 기록으로 사람이 한다. 간선 재분류의 reasoning 에도 `was <type>: <원문>` 을 남긴다.
- 행동은 `BEGIN IMMEDIATE` 트랜잭션 안에서 간선과 두 팩트를 다시 읽고, 판정에 쓴 필드(간선 reasoning, 두 팩트의 본문·카테고리·scope·확인 횟수·활성 여부)가 스캔 때와 전부 같을 때만 수행한다. 자기 참조 간선(source = target)은 어떤 판정이든 사람에게 남긴다. 하나라도 다르면 `skipped-changed`. 쓰기 락을 먼저 잡으므로 재확인과 변경 사이에 다른 프로세스가 끼어들 수 없다.
- 판정기는 팩트를 2,000자까지 본다. 그보다 긴 팩트는 잘린 시야로 판정된 것이므로 퇴역시키지 않는다(간선 변경은 되돌릴 수 있어 허용).
- dry-run 은 데이터베이스를 **읽기 전용 연결**로 연다. `initDatabase()` 는 시작 시 마이그레이션과 복구(중복 `ontology_relations` 삭제, `scope_project` 교정)를 돌리므로, 그 경로로 열면 "아무것도 바꾸지 않는다" 는 dry-run 이 판정 전에 그래프를 바꿀 수 있다. 읽기 전용 연결에서는 SQLite 가 쓰기를 거부하므로 보장이 규율이 아니라 엔진에 있다. `--apply` 만 `initDatabase()` 를 쓴다.
- `--votes` 는 1~5, `--batch-size` 는 1~20 만 받고 범위 밖은 거부한다(조용히 자르지 않는다). 런은 보고한 대로 실행돼야 한다.
- `--limit`(기본 200, 0 = 전체)으로 런당 비용을 묶는다. `--apply` 런은 유지(keep) 판정도 로그 테이블에 남기고, 다음 런은 **같은 유형으로** 이미 판정한 쌍을 건너뛰어 같은 최신 200쌍에 반복 과금하지 않는다(`--rejudge` 로 다시 포함). CONTRADICTS 에서 SUPERSEDES 로 재분류된 간선은 id 가 같아도 supersedes 런에 다시 보인다. 건너뛰기는 기록된 판정 입력(두 팩트 본문·간선 reasoning·카테고리·scope·확인 횟수)이 지금과 같을 때만 적용되고, keep 기록도 쌍이 그대로일 때만 쓴다. 위원회가 합의하지 못한 쌍은 spoiled 로 집계하고 `--apply` 에서는 `unresolved` 행으로 남겨 제한 런이 그 쌍에 정체되지 않게 한다. 판정 불가 배치는 건너뛰고 집계한다.
- SUPERSEDES 로 재분류할 때 반대 방향 SUPERSEDES 가 이미 있으면 양방향 쌍을 만들지 않고 원래 간선도 지우지 않는다(`skipped-conflicting-edge`). 방향이 서로 다른 두 주장은 사람이 고른다. 이 쌍도 `unresolved` 행으로 남겨 제한 런이 정체되지 않게 한다. 반대 간선의 존재는 스냅샷에 들어가지 않으므로, 사람이 그 간선을 지운 뒤에는 `--rejudge` 로 다시 포함시킨다.
- SOURCE_REDUNDANT 로 source 를 퇴역시키면 저장된 간선(source → target)이 판정과 반대 방향을 주장하게 된다. 같은 트랜잭션에서 방향을 바로잡고(survivor → 퇴역 팩트), 올바른 방향의 간선이 이미 있으면 틀린 간선을 지운다. 로그의 `source_after`/`target_after`/`note` 에 남는다.
- 위원회의 한 표가 도착하지 않으면(재시도 소진·전송 오류) 그 표는 결석이고 나머지 표로 과반을 낸다. 런은 죽지 않는다. 도착한 표가 과반에 못 미치는 배치는 `unavailableBatches` 로 집계만 하고 기록하지 않아 다음 런이 다시 고른다. 표가 하나라도 결석한 배치에서 합의가 안 된 쌍도 기록하지 않는다(결석한 표가 과반을 만들 수 있었다) (1.12.1, 첫 라이브 런이 `empty response (attempt 3/3)` 한 번에 중단된 실측).
- 판정 출력이 파싱되지 않은 배치도 `--apply` 에서는 그 쌍들을 `unresolved` 로 남긴다. 남기지 않으면 제한 런이 같은 배치를 영원히 다시 고른다. dry-run 은 쓰지 않는다.
- dry-run 은 스키마를 건드리지 않으므로 후속 열이 없는 옛 모양의 로그 테이블을 만날 수 있다. 그때는 없는 열을 NULL 로 읽어 스냅샷이 맞지 않게 하고(= 다시 판정), 테이블 모양은 그대로 둔다.

적대 리뷰(push 게이트, 2026-10-05) 반영: JSONL 만 쓰던 아카이브를 DB 트랜잭션 로그로 바꿨고, 재확인을 쓰기 트랜잭션 안으로 넣고 비교 필드를 늘렸고, 400자 절단 입력으로 팩트를 퇴역시키던 경로를 막았다.

## 크로스머신 import 와의 관계 (1.12.6)

이 머신에서 지운 간선은 peer 의 export 에 그대로 남아 있어 다음 `importFromSync` 가 되살렸다(실측 226/264). 그래서 import 는 `relation_resolution_log` 의 `delete`·`retype` 행을 tombstone(id 와 (source, target, type-before) 쌍, CONTRADICTS 는 양방향)으로 보고 그 간선을 넣지 않는다. 이미 되살아난 간선은 `--replan` 이 기록된 판정으로 다시 정리한다(keep 뿐 아니라 delete·retype 기록도 재적용). peer 쪽 큐는 그대로이며, 삭제를 peer 로 전파하는 것은 별도 설계다.

## 상류 수정

관계 추출 프롬프트(`DETECT_RELATION_SYSTEM_PROMPT`)에 "CONTRADICTS/SUPERSEDES 는 두 사실이 같은 질문에 답할 때만" 을 명시하고 응답에 `same_question` 을 요구한다. 코드가 그 필드를 검사해 `true` 가 아닌 CONTRADICTS/SUPERSEDES 는 저장하지 않는다. 프롬프트 문구만 바꾸는 것은 결정론 바닥이 아니므로 코드 게이트를 둔다.

## Non-goals

- haiku 단일 판정으로 팩트를 비활성화하는 것. 측정상 노이즈 라벨을 추인한다.
- 기존 간선의 일괄 DELETE. 삭제는 판정 쌍 단위로만, 아카이브와 함께.
- 원칙 레지스트리 자동 채우기. `principles add/import` 는 그대로 human-gate 다.

## 주간 레인 (2026-10-22, keystone AKM C5·H4)

10/5 의 적용 1회 뒤 아무도 큐를 다시 재지 않았고(keystone 10/19 재평가: 큐 소비 1회·비귀속), 되살아난 간선도 다시 정리하지 않았다. 그래서 resolve 를 주간 레인으로 만든다. `scripts/resolve-weekly.mjs` 가 본체, `scripts/resolve-weekly.sh` 가 launchd 진입점, `scripts/register-resolve-weekly-launchd.sh` 가 등록기다 (라벨 `com.codecleanup.memory-bank-resolve-weekly`, 일요일 08:33. keystone 주간 리뷰 09:30 의 3o 절이 이 레인의 jsonl 을 읽는다).

- **기본은 dry-run** 이다. `contradicts`·`supersedes` 를 `--json --limit 100 --votes 3` 으로 읽기 전용 연결에서 판정하고, 유형별 `--replan` 미리보기(기록된 판정이 다시 적용할 것 — 같은 id 로 되살아난 간선은 일반 판정 런이 "이미 판정됨"으로 건너뛰므로 여기에만 나타난다)와 함께 "적용 예정" 목록을 `~/.claude/logs/memory-bank-resolve/<날짜>-dry-run.md` 에 쓰고, 요약 1줄을 `~/.claude/logs/memory-bank-resolve.jsonl` 에 남긴다. 그래프는 바뀌지 않는다. 판정 모델 호출은 추출과 같은 경로(로컬 구독)다. 판정기가 한 번도 답하지 않은 런은 `judge-unavailable` 로 집계돼 그 주는 ok 가 아니다.
- **적용은 사람의 결정**이다. 이 문서의 계약("dry-run 목록을 보고 `--apply` 를 내리는 것")은 그대로다. 결정이 나면 `register-resolve-weekly-launchd.sh --apply-mode` 로 재등록한다(`MEMORY_BANK_RESOLVE_APPLY=1`). 그때 레인은 `--replan --apply`(기록된 판정 재적용, 되살아난 간선 포함) → `contradicts --apply` → `supersedes --apply` 순서로 돈다.
- **내구성(히트율)**: 레인은 매번 `relation_resolution_log` 의 delete/retype/deactivate 행이 지금도 유효한지 센다. delete 는 같은 쌍에 같은 유형의 간선이 다시 없을 때(CONTRADICTS 는 양방향), retype 은 옛 유형으로 돌아오지 않았을 때, deactivate 는 팩트가 여전히 비활성일 때 "유지"다. 2026-10-22 첫 실측: 기록 1,158건 중 유지 819 / 되살아남 339 (70.7%). 행동별로는 delete 3 / 261 되살아남, retype 814 / 78, deactivate 2 / 0. 10/5 에 지운 간선은 거의 전부 peer import 가 되살렸고(이 문서의 226/264 와 같은 현상, 1.12.6 tombstone 이전 사본), 아직 다시 정리되지 않았다. 이 수치가 `--replan --apply` 가 필요한 이유이고, 적용 여부는 위 결정 사항이다.
- 판정기가 닿지 않으면(런치 환경에서 구독 세션 불가 등) 런은 `status: error|timeout` 으로 기록되고 레인은 종료 코드 0 으로 끝난다. 감시 레인이 자기 부분 실패를 성공으로 숨기지도, 그 실패로 죽지도 않는다. 플러그인 루트를 못 찾으면 종료 코드 3 이고 jsonl 에 `no-cli` 로 남는다.
- **판정기 인증 (2027-01-02)**: 첫 런(2026-10-24)부터 10주 연속으로 두 축 모두 judged 0/100 `judge-unavailable` 이었다. 원인은 Claude Code 를 team-ai 프록시로 보내는 머신에서 프록시 토큰을 `teamai run claude` 만 주입하는 것이다. launchd 가 부른 판정 호출은 매번 `Invalid API key · Please run /login` 으로 끝났다(같은 환경으로 1쌍 재현: 수정 전 judged 0/1, 수정 후 1/1 을 세 번). 그래서 `resolve-weekly.sh` 는 `~/.claude/scripts/headless-claude-env.sh`(keystone 배포본)가 있으면 source 해서 프록시 주소와 토큰을 자식 프로세스에 넘기고, 그 상태 한 줄을 `lane.log` 에 남긴다. 파일이 없는 머신에서는 아무 일도 하지 않는다. 또 판정기가 답하지 않은 까닭이 CLI 의 stderr 에만 있고 레인이 그것을 버려 기록에는 "judge did not answer" 한 줄뿐이었다. 이제 가장 잦은 `judge vote failed:` 문구를 한 줄(200자, 제어 문자 제거)로 `error` 뒤에 `; reason: …` 로 붙인다. 연속 정지 경보는 keystone 의 `memory-bank-consistency-probe.sh` 가 이 jsonl 을 읽어 올린다(`resolve-stalled`).
- 실행 환경: 플러그인 루트·node 는 `~/.claude/memory-bank.env`(MEMORY_BANK_ROOT·MEMORY_BANK_NODE)에서 읽는다(소싱하지 않고 값만 읽는다). `better-sqlite3` 는 그 루트의 것을 쓴다(ABI 가 핀 node 와 맞다). 판정 런의 cwd 는 리포트 폴더라 agent SDK 가 남기는 transcript 가 프로젝트를 오염시키지 않는다.
- 시험: `npx vitest run test/resolve-weekly.test.ts` (내구성 계산·요약 축약·인자 검증·리포트 렌더·판정 실패 사유·래퍼의 인증 전달), `node scripts/resolve-weekly.mjs --durability-only` (읽기 전용 실측), `register-resolve-weekly-launchd.sh --dry-run | plutil -lint -`.
