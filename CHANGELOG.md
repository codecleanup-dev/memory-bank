# Changelog

## [1.12.11] - 2026-12-28

_주입 훅은 Claude 세션이면 어디서든 돈다. 야간 재실행(skillopt-sleep)이 held-out 과제로 스킬을 채점하려고 띄운 세션과,
handoff 요약을 쓰려고 띄운 `claude -p` 에도 개인 메모리가 프롬프트마다 들어갔다. 7일 창에 남은 임시 폴더 전사 가운데
재실행 87곳과 handoff 생성 8곳에서 주입 블록을 셌다(주입 452건, 내용은 읽지 않고 수만 셌다). 세션을 띄우는 쪽은 그 세션의
플러그인을 고르지 못하므로 끄는 길은 훅 안에 둔다. 주간 채점표 결정 요청 W23-D1 을 Lucy 가 승인한 범위다._

### Added
- **`hooks/inject-context.sh`**: 환경 변수 `MEMORY_BANK_INJECT=0` 이면 주입기를 부르기 전에 끝난다. node 를 띄우지 않고
  daemon 도 부르지 않으며 로그 줄도 남기지 않는다. 정확히 `0` 일 때만 꺼진다(`MEMORY_BANK_INJECT_MISS_CAPTURE` 와 같은
  관례). 변수가 없으면 지금까지와 같다. Codex 래퍼는 `scripts/inject-context.js` 를 직접 부르므로 이 스위치 밖이다.

### Tests
- **`test/inject-off-switch.test.ts`**(3건): 실제 훅을 임시 플러그인 루트에 복사하고 주입기 자리에 스텁을 둔다. 변수가
  없으면 스텁에 닿고, `0` 이면 닿지 않으며 출력과 로그 폴더가 없다. `1`·빈 값·`off`·`false`·`no`·`00`·공백이 붙은 `0` 은
  끄지 않는다.

## [1.12.10] - 2026-12-21

_주입 로그 `inject-context.jsonl` 은 no-match 를 세기만 하고 어떤 질의가 빗나갔는지는 남기지 않았다. 11월 AKM 평가는
no-match 408/11,543 을 셌지만 결과 0·저점수 질의를 들여다볼 수 없어 C3 을 올릴 근거가 없었다. 후보 수와 유사도, 기준선을
함께 아는 곳은 no-match 분기 하나라서 캡처도 그 분기에 둔다. 주간 채점표 결정 요청 W22-D1 을 Lucy 가 승인한 범위다._

### Added
- **`src/inject-log.ts`**: `appendInjectMiss` 가 no-match 질의를 `<index>/logs/inject-misses.jsonl`(파일 권한 0600)에
  한 줄씩 남긴다. 필드는 `project`·`via`·`prompt_len`·`candidates`·`top_margin`(최고 유사도에서 기준선을 뺀 값, 소수 셋째
  자리, 후보가 없으면 null)과 질의 앞 200자다. 공백을 접은 질의 앞 264자를 비밀값 형태(hub `memory-bank-egress-scan.mjs`
  와 같은 9종)와 JWT·이메일·휴대폰 번호·주민번호 패턴으로 검사한다. 하나라도 걸리면 원문 대신 `redacted: true` 와
  `query_sha256` 만 남긴다. 64자를 겹쳐 검사하므로 저장 구간 안에서 시작한 토큰은 뒷부분이 잘려도 걸린다. 회전 규칙은
  기존 로그와 같다(5MB 에서 `.old`). 파일은 `O_NOFOLLOW`·`O_NONBLOCK` 으로 열어 심볼릭 링크를 거부하고 읽는 쪽 없는 FIFO 에서 멈추지 않으며, 연 파일이 링크 1개짜리 일반
  파일인지 fstat 으로 확인한다. 이미 있던 파일의 권한이 0600 보다 넓으면 쓰기 전에 0600 으로 좁힌다. 이 조건이 깨지면 아무것도
  쓰지 않는다. `O_NOFOLLOW` 가 없는 Windows 에서는 캡처를 끈다(검사 후 열기의 경쟁 조건으로 링크를 따라가느니 남기지
  않는다). `MEMORY_BANK_INJECT_MISS_CAPTURE=0` 이면 캡처를 끈다.
- **`src/inject-core.ts`**: no-match 분기가 기존 상태 로그 뒤에 `appendInjectMiss` 를 부른다. 주입·dedup·skipped·error
  경로는 바뀌지 않는다. daemon 과 cold fallback 이 같은 함수를 지나므로 Claude·Codex 두 경로가 모두 남는다.

### Tests
- **`test/inject-miss.test.ts`**(22건): 검사 패턴별 가림, 저장 구간 경계에 걸친 토큰, 검사 창 밖 토큰, 별도 파일과 0600 권한,
  미리 만들어진 0644 파일·심볼릭 링크·하드 링크·FIFO, `O_NOFOLLOW` 유무 판정,
  끄기 스위치, 쓰기 실패 시 예외 없음, `top_margin` 계산, 그리고 임베딩·검색을 mock 한 `computeInjectContextDeferred` 의
  no-match·후보 0·주입·짧은 질의 네 경로를 본다. inject-core 변경을 되돌리면 분기 테스트 2건과 `topMargin` 2건이 실패한다.
  권한 처리를 `appendFileSync` 의 `mode` 로 되돌리면 0644·심볼릭 링크·하드 링크 3건이 실패한다(push 게이트 리뷰 HIGH 반영).

## [1.12.9] - 2026-10-30

_MacBook Air 의 대화 색인이 2026-07-04 부터 10-30 까지 멈춰 있었다. 그동안 sync 는 매번 exit 0 으로 끝났고 로그에는
`Sync already running - skip (singleton lock)` 한 줄만 남았다. 실제로는 잠금을 잡은 프로세스가 없었다. 잠금 디렉토리의
부모 `~/.claude/run-locks` 가 그 머신에 없어서 비재귀 mkdir 가 ENOENT 로 실패했고, 잠금 코드는 모든 mkdir 실패를 "다른
sync 가 잡고 있음"으로 읽었다. MacBook Pro 는 다른 도구(bs-qa-in-dev 루프)가 같은 디렉토리를 `mkdir -p` 로 만들어 둔
덕에 우연히 정상이었다. 색인이 멈추니 세션 종료 시 fact 추출도 매번 0건이었다(추출 대상 exchange 가 없음)._

### Fixed
- **`src/sync-cli.ts`**: `__installLock` 이 잠금 디렉토리의 부모를 먼저 재귀 생성한다. 잠금 자체의 배타 mkdir 는 그대로다.
  EEXIST 가 아닌 mkdir 실패(EACCES·EROFS·ENOSPC, `run-locks` 자리에 파일이 있는 경우)는 stderr 에 원인 코드를 남기고
  exit 1 로 끝난다. 예전에는 이런 실패도 "already running" 으로 exit 0 이 되어, 종료 코드를 보는 스케줄러가 알아채지 못했다.

### Tests
- **`test/sync-lock-parent-dir.test.ts`**: (1) `~/.claude` 가 없는 HOME 에서 `dist/sync-cli.js` 를 실행해, "already running" 없이
  sync 가 끝나고 `run-locks` 가 생기며 잠금이 해제되는지 확인한다. (2) `run-locks` 자리에 파일이 있으면 "already running" 없이
  non-zero 로 끝나고 stderr 에 원인이 남는지 확인한다. 두 테스트 모두 수정 전 빌드에서 실패함을 확인했다.

## [1.12.8] - 2026-10-16

_1.12.7 설치 뒤 Claude Code 가 캐시의 1.12.5·1.12.6 디렉토리를 지웠는데(in-use sweep, 10/14), 그 전에 시작한 세션 5개는
MCP 서버를 지워진 경로에서 계속 돌리고 있었다. 호출 시점에 경로로 찾는 것이 셋이다. ① better-sqlite3 는 네이티브 애드온을
import 때가 아니라 첫 `new Database()` 때 `bindings` 로 찾는다(도구를 한 번도 안 부른 세션은 첫 호출에서
`Cannot find module 'bindings'`, 2026-10-16 실측). ② sqlite-vec 확장은 SQLite 가 연결마다 dlopen 하는데, 같은 프로세스의
다른 연결이 그 이미지를 잡고 있어도 지워진 경로는 다시 열리지 않는다(실험 확인). 그래서 DB 를 열어 둔 세션도 다음 호출에서
깨진다. ③ 임베딩 모델 캐시는 `node_modules/@xenova/transformers/.cache` 안에 있고, 소켓을 잡은 세션 하나만 기동 때 올리므로
나머지 세션은 첫 `search` 때 지워진 경로에서 읽으려다 재다운로드로 빠진다._

### Fixed
- **`src/runtime-assets.ts`**: sqlite-vec 확장과 임베딩 모델 캐시를 `conversation-index/runtime-assets/` 아래로 미러링한다
  (reflink 클론 우선(APFS 즉시·무비용), 미지원 FS 는 복사. 하드링크는 쓰지 않는다. 원본이 나중에 제자리에서 덮어써지거나
  잘려도 미러는 독립 스냅샷으로 남아야 하기 때문. mtime 보존, 크기·mtime 이 같으면 건너뛰고 temp+rename 으로 원자적).
  `loadSqliteVec(db)` 는 미러에서 확장을 올린다. 모델 캐시는 `relocateModelCache(model)` 이 소스 지문(파일명·크기·mtime)별
  **불변 디렉토리** `models/<지문>/` 로 게시한다. staging 에 전부 미러한 뒤 소스가 그동안 변하지 않았고 완성 형태(config.json
  + tokenizer.json + tokenizer_config.json + onnx 가중치. 증거 없는 경로는 모든 파일이 30초 이상 조용함까지)일 때만 rename
  으로 원자 게시하므로, 다운로드 중·쓰기 중·멈춘 쓰기·중간에
  실패한 미러는 다른 프로세스에 보이지 않고, 바뀐 소스는 덮어쓰기 대신 새 지문 디렉토리를 얻는다. **프로세스는 게시본을
  제자리에서 읽지 않는다.** `models/inuse/<pid>/<지문>/` 에 게시본 파일의 하드링크 스냅샷을 떠서 그쪽을 cacheDir 로 쓴다
  (게시본은 불변이라 하드링크가 안전하고, 같은 볼륨이라 즉시·무비용. 링크 불가 FS 는 클론/복사). 디렉토리 삭제는 이름만
  지우므로 스냅샷의 inode 는 살아 있고, 정리에는 잠금도 임대도 필요 없다. 게시본에는 파일 목록 `manifest.json`(상대 경로·
  크기)이 함께 들어가며, 스냅샷은 그 목록의 파일 전부가 같은 크기로 링크됐고 필수 파일 집합을 갖출 때만 채택한다(파일을
  하나씩 지우는 정리와 겹쳐 일부만 남은 게시본은 거부). 스냅샷에는 manifest 사본을 함께 두고, 완료 마커가 있고 사본의
  파일 전부가 같은 크기로 남아 있을 때만 재사용하며 아니면 다시 만든다(중단된 링크 잔재·pid 재사용·완료 뒤 훼손 대비).
  가중치는 기본 pipeline 이 실제로 읽는 `onnx/model_quantized.onnx` 를 요구한다. 번들 조사 중 예외(깨진 링크 등)는 게시본
  탐색을 막지 않는다. 기존 버전을 재사용만 하는 프로세스도 한 번은 정리를 돌린다. 하드링크가 안 되는 FS 에서의 복사는 핸드셰이크 뒤에만 하고 그 전에는
  채택을 건너뛴다. 정리는 최신 3개 밖이면서 게시 24시간이 지난 버전을 지우고, 링크 도중 삭제된 버전은 ENOENT 로 포기해 부분
  스냅샷을 치우고 다음 버전을 쓰며, 나열과 stat 사이에 사라진 후보도 건너뛴다. 스냅샷을 쓸 수 없으면 채택하지 않는다
  (현재 캐시 유지). 죽은 프로세스의 staging·스냅샷은 스냅샷 생성·게시 때 치우고, 자기 스냅샷은 정상 종료 때 지운다. **게시의 정상 경로는 증거 기반이다**: transformers.js 가 pipeline 을 성공적으로 만들면(필수 파일을 전부
  읽었다는 증거) `initEmbeddings` 가 `notifyModelLoaded` 로 그 캐시 디렉토리를 보고하고, MCP 서버가 핸드셰이크를 마친 뒤
  (`allowModelMirroring`) 그 소스를 게시한다. 핸드셰이크 전에 로드됐으면(inject 데몬 사전 적재) 보류했다가 워밍에서 게시한다.
  채택은 번들 캐시가 완성 형태이고 구조 검증(JSON 파싱·onnx protobuf)까지 통과할 때만 번들을 우선하고, 불완전하거나
  손상됐으면(부분 다운로드·부분 삭제·잘린 쓰기) 완성된 게시본으로 넘어간다.
  증거가 있으면 정지 휴리스틱만 생략한다(필수 파일 존재는 항상 요구). 증거 유무와 무관하게 게시 직전에 미러된 파일의
  구조적 완전성을 독립 검증한다(JSON 은 파싱, onnx 는 protobuf 최상위 필드를 EOF 까지 걸어 선언 길이가 맞고 graph 필드가
  있는지. transformers.js 의 FileCache 는 쓰기 실패를 경고만 하고 메모리 버퍼로 pipeline 을 완성하므로 로드 성공이 디스크
  완성을 보장하지 않는다). 게시되지 않으면 번들 캐시를 그대로 쓴다(재다운로드 강제 없음). 채택은 번들 캐시가 완성돼 있는데 게시 전이면 오래된 게시본 대신 번들을 쓴다. sqlite-vec 미러 실패는 캐시하지
  않아 다음 호출에서 재시도한다. 트리 미러는 심볼릭 링크를 따라가 실파일로 미러하고(링크 대상의 realpath 를
  하드링크. Linux/Windows 의 link(2) 는 링크를 따라가지 않는다) 깨진 링크는 실패로 보고하며, 파일 미러는 실패 시 자기 임시
  파일을 지운다. 복사 폴백의 mtime 비교는 ms 단위 허용 오차를 두고(utimes 는 ms 미만을 재현 못 해 매번 재복사되던 문제),
  안정 디렉토리를 만들 수 없으면 캐시 설정을 건드리지 않는다(적대 리뷰 MEDIUM 5건 + 자체 리뷰 MEDIUM 3·LOW 2 반영).
- **`src/db.ts`**: 두 연결 경로(`initDatabase`·`openDatabaseReadonly`) 모두 `loadSqliteVec` 를 쓴다.
- **`src/embeddings.ts` `initEmbeddings()`**: pipeline 생성 전에 `adoptStableModelCache` 를 부르고(게시된 미러만 채택,
  복사 없음), 생성 뒤에 `notifyModelLoaded` 로 증거를 보고한다. 이 함수는 inject 데몬의 사전 적재로 initialize 핸드셰이크
  전에도 돌기 때문에, 미러링(복사 가능)은 핸드셰이크 뒤에만 일어난다.
- **`src/native-warm.ts` `warmNativeBindings()`**: sqlite-vec 를 미러링하고, 모델 미러링을 허용(보류된 증거 게시)하고, 증거가
  없으면(다른 서버가 inject 소켓을 잡아 이 프로세스에 사전 적재가 없는 경우) 디스크의 기존 캐시를 검증 경로로 게시하며 아직
  미완성이면 60초 간격·최대 10회 백그라운드 재시도한다. DB 를 한 번 열고 닫아 애드온을 매핑한다. 실패해도 로그만 남기고
  transport 기동은 막지 않는다.
- **`src/mcp-server.ts` `main()`**: `server.oninitialized` 에 `warmNativeBindings()` 를 등록해 initialize 핸드셰이크 직후에
  돌린다(동기 작업이라 connect 전에 돌리면 느린 경우 클라이언트 기동 타임아웃을 먹는다). 1.12.8 이전 버전으로 떠 있는
  세션에는 소급되지 않으므로 그 세션들은 재시작해야 한다.
- **`loadSqliteVec`**: 고정해 둔 미러가 나중에 지워졌으면 잊고 다시 미러링한 뒤 로드한다. in-tree 경로 폴백은 마지막 수단.

### Tests
- `test/runtime-assets.test.ts` +30 (onnx protobuf 완전성·JSON 파싱 검증, 증거가 있어도 잘린 onnx·JSON 은 미게시, 증거가
  있어도 필수 파일(onnx 디렉토리·tokenizer_config) 결측이면 미게시, 게시 뒤 원본 제자리 손상이 미러에 번지지 않음,
  독립 스냅샷 미러·mtime 보존·멱등(2회째 copy 호출 없음)·temp 잔재 없음, 원본 제자리 덮어쓰기·truncate 뒤 미러 불변,
  원본 삭제 후 생존, 결측 소스는 false, rename 실패 시 temp 정리, 트리 미러, 심볼릭 링크 추적(대상 inode 공유)·깨진 링크
  실패, sqlite-vec 미러 경로·로드(실제 로드된 경로 기록으로 폴백 배제), 이미지를 잡은 연결이 있어도 지워진 경로 dlopen 실패
  대조 + 미러 성공, 모델 지문 디렉토리 게시·sweep 생존·멱등·소스 변경 시 새 지문·다운로드 중 미게시·30초 미만 파일 미게시·
  미러 중 변경 시 미게시·죽은 프로세스 staging 정리·채택은 복사하지 않음·완성된 번들은 오래된 게시본보다 우선·증거 있는
  소스는 fresh 파일이어도 게시·증거 보고는 핸드셰이크까지 보류 뒤 1회 게시·미러에서 로드된 증거는 무시·안정 루트 쓰기 불가
  시 번들 유지, 같은 길이로 교체된 소스 재미러, 지워진 미러 재미러링(in-tree 미사용 확인), sqlite-vec 미러 실패 비고정·재시도).
- `test/native-warm.test.ts` +11 (실제 DB 열림·애드온 require 캐시 적재, sqlite-vec 미러 생성, 핸드셰이크 전에 로드된 모델을
  워밍에서 게시, 핸드셰이크 뒤 로드는 즉시 게시, 증거 없을 때 검증 경로 게시 시도·재시도 예약, 재시도 타이머가 성공까지
  반복·상한에서 중단·예외 허용, open/close 1회, 실패 시 throw 없이 false + stderr, main() 이 oninitialized 에 등록하고 connect
  전에 동기 호출하지 않는지, db.ts 가 `loadSqliteVec` 만 쓰는지, embeddings 가 pipeline 전에 채택만 하고 뒤에 증거를
  보고하는지).
- `test/runtime-assets.test.ts` 스냅샷·정리 +16 (불완전하거나 손상된 번들은 완성 게시본을 가리지 않음, 번들의 깨진 링크도
  게시본 채택을 막지 않음, model_quantized.onnx 가 아닌 가중치는 미완성, 재사용만 하는 프로세스도 정리 1회, 완료 뒤 훼손된
  스냅샷은 재구축, 게시본 사용 시 프로세스별
  하드링크 스냅샷이 게시 디렉토리 삭제 뒤에도 온전,
  조회와 링크 사이에 삭제된 버전은 부분 스냅샷 없이 건너뜀, 파일 단위 삭제가 진행 중인 게시본(가중치만 사라짐)은 manifest
  대조로 거부, 완료 마커 없는 부분 스냅샷은 재구축, 나열과 stat 사이에 사라진 후보는 건너뛰고 다음 후보 사용, 핸드셰이크 전
  복사 필요 스냅샷은 미채택·뒤에는 복사 채택, 게시본에 manifest 동봉, 최신 3개 밖·24시간 지난 버전만 정리되고 기존 스냅샷은
  유지, 스냅샷을 쓸 수 없으면 채택 안 함, 죽은 pid 의 스냅샷 정리). 실제 번들 모델 캐시에 기대는 native-warm 테스트 1건은
  캐시가 없으면 건너뛴다.

## [1.12.7] - 2026-10-07

_`hooks/hooks.json` 의 명령 8개 중 7개가 `${CLAUDE_PLUGIN_ROOT}` 를 따옴표 없이 썼다. 플러그인 캐시 경로에 공백이 있는
머신(홈 디렉토리에 공백 등)에서는 bash 가 경로를 단어 분리해 SessionStart·SessionEnd·UserPromptSubmit 훅이 조용히 실패한다.
keystone 쪽 래퍼 스크립트(`memory-bank-session-start.sh`/`-end.sh`)가 자기 경로를 인용해 이 구멍을 가리고 있었는데, 그
래퍼가 플러그인 훅과 같은 일을 두 번 하는 중복이라 등록을 빼면서 드러났다(keystone-hub 적대 리뷰 HIGH, 2026-10-07)._

### Fixed
- **`hooks/hooks.json`**: 모든 명령의 `${CLAUDE_PLUGIN_ROOT}` 경로를 큰따옴표로 감싼다. `version-drift-check` 항목만
  인용돼 있던 것을 나머지 7개에 맞춰 통일.

### Tests
- `test/hooks-json-quoting.test.ts` +1 (hooks.json 의 모든 command 에서 `${CLAUDE_PLUGIN_ROOT}` 가 따옴표 안에만 나타남).

## [1.12.6] - 2026-10-05

_resolve 가 지운 간선이 크로스머신 import 로 되살아나는 구멍. 1.12.3 라이브 런에서 삭제 264 중 226 이 몇 시간 안에
peer(macbookair) export 로 다시 들어왔다(큐 386 → 551). 재분류·퇴역은 기존 id 를 건드리지 않는 import 라 살아남았다._

### Fixed
- **`importFromSync`**: 이 머신의 `relation_resolution_log` 에서 간선(또는 쌍)의 **최신** 판정이 `delete`·`retype` 이면
  tombstone 으로 보고 다시 넣지 않는다. id+이전 유형으로도(재분류 뒤의 새 유형으로 오는 사본은 받는다), (source, target,
  type-before) 쌍으로도 키잉하므로 peer 가 같은 쌍을 다른 id 로 가지고 있어도 걸린다(CONTRADICTS 는 양방향). 뒤에 keep·
  unresolved 판정이 붙으면 tombstone 은 풀리고, 두 팩트가 판정 당시 스냅샷(본문·카테고리·scope·확인 횟수)과 다르게
  읽히면 적용하지 않는다. 결과에 `skippedTombstoned`. 로그 테이블이 없으면 tombstone 없음.
- **`memory-bank resolve --replan`**: keep 뿐 아니라 `delete`·`retype` 기록도 재적용 대상이다. 같은 id 의 간선이
  큐에 되살아났고 판정 입력이 기록과 같으면, 기록된 판정에 오늘의 정책을 다시 적용해 정리한다(모델 호출 없음).

### Tests
- `test/sync-export-import.test.ts` +1 (id tombstone·역방향 쌍 tombstone 은 건너뛰고, 새 유형의 같은 id·뒤에 keep 이 붙은
  쌍·본문이 바뀐 쌍·미판정 간선은 들어옴),
  `test/relation-resolve.test.ts` +1 (되살아난 삭제 간선을 replan 이 다시 지움, 판정기 미호출).

## [1.12.5] - 2026-10-05

_memory 계층 재설계 v1 첫 묶음. v0 실행에서 드러난 구멍 둘(벡터 없는 fact 가 현재 스탬프로 저장돼 재임베딩에서 영구 누락,
날짜 컷오프가 재색인된 원작자 문서를 놓침)을 막고, upstream 안정성 수정 하나를 cherry-pick 계약대로 손 포팅한다._

### Fixed
- **벡터 없는 fact 의 스탬프** (`src/fact-db.ts` insertFact): embedding 이 없으면 `embedding_version` 을 현재 모델 버전이 아니라 0 으로
  찍는다. memory-doc 적재가 모델 로드 실패 시 text-only 로 저장하면서 현재 버전을 찍어, 활성 fact 7,581건(18.6%)이 벡터 검색에
  보이지 않는데도 `scripts/reembed-worker.js`(embedding_version != current 만 선택)가 영구히 지나쳤다. 이제 다음 재임베딩 런이 집어 간다.
  hub 쪽은 sync-loop 가 매 사이클 워커를 돌린다(keystone-hub #758).
- **유산 판별 보강** (`src/heritage.ts`): 날짜 컷오프 외에 "memory-doc 출처 + 원작자 번호 문서(01~10) 제목" 규칙을 더한다.
  2026-05-17 재색인분 10건이 컷오프 뒤 날짜라 주입됐던 구멍(1.12.4 라이브 검증에서 확인). 원작자를 주제로 삼은 사용자 본인의
  fact(번호 접두 없음)는 그대로 둔다.

### Changed
- **백그라운드 동기화 최소 간격** (`src/sync-cooldown.ts`, `src/sync-cli.ts`): upstream `10bec9e` 손 포팅. `--background` 동기화는
  마지막 성공 동기화가 `MEMORY_BANK_SYNC_MIN_INTERVAL_S`(기본 600, 0=끔) 이내면 건너뛴다. 전경 실행은 막지 않고, 실패한
  동기화는 기록하지 않으며, 미래 시각 기록은 동기화를 막지 않는다. 기록 파일 `~/.claude/run-locks/memory-bank-sync.last`.

### Tests
- `test/heritage-doc-rule.test.ts` 신설 7건(문서 규칙 경계·스탬프 0/current), `test/sync-cooldown.test.ts` 신설 4건.

## [1.12.4] - 2026-10-05

_memory 계층 재설계 v0 (브리프 2026-10-05). 원작자 수입 fact 를 세션 주입에서만 빼고, upstream 추적 계약을 merge 의무에서
cherry-pick 으로 바꾼다. 데이터 쪽 v0 항목(추출 백로그 정리·임베딩 백필)은 코드 변경 없이 운영 상태 파일과 DB 에서 처리했다._

### Changed
- **세션 주입 유산 컷오프** (`src/heritage.ts`, `src/fact-db.ts`, `src/inject-core.ts`): `created_at < 2026-05-01` 인 fact 는
  UserPromptSubmit 주입 후보와 관계 확장분에서 제외한다. 제외는 `searchSimilarFacts` 의 후보 walk 안(`opts.minCreatedAt`)에서
  스코프 필터와 같은 자리에서 일어나므로 유산이 TOP_K 슬롯을 차지해 유효한 최신 fact 를 밀어내지 않는다(적대 리뷰 HIGH 반영).
  이 날짜 이전 fact 는 2026-03~04 cc-sync 도입기에 수입된 원작자 메모리 문서·세션 메모리다.
  30일 실측: 주입 7,312건 중 38건(0.5%)이 유산이었고 "Hugh의 인지 아키텍처와 자기 모델" 이 3회 들어갔다.
  검색·search_facts·그래프 도구에는 그대로 남는다. `MEMORY_BANK_INJECT_HERITAGE_CUTOFF` 로 날짜를 옮기거나
  `off` 로 끈다. 로그에 `heritage_excluded` 가 붙어 효과를 셀 수 있다.
- **upstream 추적 계약** (`PORT-PLAN.md`): merge-only 에서 "추적 유지 + 안정성 수정 cherry-pick" 으로. 포크 149커밋 대
  upstream 29커밋으로 갈라져 전체 merge 는 비현실적이고, upstream 의 2026-10-03 안정성 묶음(deps-heal·fact-validity·
  prompt-gate·sync 최소 간격)은 수정 단위로 가져온다.

### Docs
- 제외 대상 활성 유산 fact 1,005건의 보관 사본은 저장소 밖 `~/.claude/state/backups/heritage-facts-20261005.md` 에 둔다
  (196KB 를 리뷰 diff 에 넣지 않기 위해). DB 에서는 지우지 않으므로 사본은 열람 편의용이다.

### Tests
- `test/inject-heritage.test.ts` 신설: 컷오프 env 해석(기본·override·off·malformed) + 날짜 판정 경계.

## [1.12.3] - 2026-10-05

_간선 행동 임계값 0.8 → 0.6 (Lucy 결정, 2026-10-05) 과, 임계값 변경을 재판정 없이 적용하는 `--replan`._

### Changed
- **`EDGE_ACTION_THRESHOLD` 0.8 → 0.6.** 간선 삭제·재분류는 `relation_resolution_log` 로 되돌릴 수 있어 팩트 퇴역(0.9, 그대로)
  보다 낮은 확신으로 충분하다. 라이브 실측: sonnet 위원회의 하위 중앙값 confidence 가 "무관/충돌 아님" 374쌍(459쌍 중)에서
  0.55~0.75 에 몰려 0.8 은 큐의 80% 를 손대지 못했다.

### Added
- **`memory-bank resolve <type> --replan [--apply]`**: 모델 호출 없이, 이전 `--apply` 런이 keep 으로 기록한 위원회 판정에
  오늘의 정책(임계값)을 다시 적용한다. 판정 입력(두 팩트 본문·reasoning·카테고리·scope·확인 횟수)이 기록과 같을 때만
  재사용하고, 변경된 쌍·unresolved 행·이미 행동한 행은 건너뛴다. 판정과 스냅샷은 **같은 로그 행**에서 읽고, 쓰기
  트랜잭션 안에서 그 행이 여전히 그 관계의 최신 판정인지 확인한다(사이에 다른 프로세스가 재판정을 기록했으면
  `skipped-changed`). `--limit` 은 **바꿀 쌍의 수**를 묶는다(기본 200, 0 = 전체; keep 으로 남는 기록은 세지 않아
  앞쪽 keep 이 제한을 소진하지 않는다). 결과 로그 행의 judge_reasoning 에
  `[replanned from log #id]` 를 남긴다. `--rejudge` 와 함께 쓸 수 없다. 요약에 `source: judge | log`.

### Fixed
- **`callHaiku` per-call 타임아웃** (`MEMORY_BANK_LLM_CALL_TIMEOUT_MS`, 기본 180초, 상한 10분): Agent SDK 호출에
  `abortController` 를 넘기고 시간이 지나면 끊어 `timeout` 사유의 transient 에러로 던진다(재시도 → 소진 시 throw →
  위원회에서는 결석 표). 2026-10-05 라이브 런에서 판정 호출 하나가 CPU 0 으로 25분 매달려 136배치 런 전체가 멈춘 실측.
  타임아웃은 유료 API 폴백으로 넘어가지 않으며, 폴백 요청 자체도 같은 abort 신호를 받아 같은 예산 안에서 끊긴다.
  데드라인은 abort 와 **독립적으로** 호출자에게 거부를 돌려주므로(Promise.race), abort 를 무시하는 전송(자식 프로세스가
  stdout 을 쥐고 있는 경우)도 호출자를 예산 너머로 잡아두지 못한다. 버려진 작업의 결과는 무시된다.
- **판정 스냅샷에 두 팩트의 `created_at` 추가** (`source_created`·`target_created`): 판정기는 날짜를 보고 시간 순서를
  읽으므로 날짜가 정정되면 기록된 판정을 재사용하지 않는다(쓰기 트랜잭션의 재확인에서도 대조). 1.12.3 이전 행은
  날짜 값이 없어 비교할 수 없으므로, `--replan` 은 그런 행을 두 팩트의 `updated_at` 이 기록 시각 이후가 아닐 때만
  재사용한다(코드 경로의 팩트 수정은 모두 `updated_at` 을 올린다).

### Tests
- `test/relation-resolve.test.ts` +2 (기록된 keep 판정을 모델 호출 없이 재계획·적용·재실행 멱등, 입력이 바뀐 쌍과
  unresolved 행은 건너뜀), 정책 테스트 임계값 재고정(0.6/0.59, RELATED_NOT_CONFLICTING 0.6 → retype).
- `test/llm-retry.test.ts` +3 (매달린 호출을 타임아웃으로 끊고 다음 시도가 성공하면 반환, 소진 시 timeout 사유로 throw,
  직접 API 폴백도 같은 예산에서 끊김), `test/relation-resolve.test.ts` +1 (replan 의 `--limit` 과 "최신 로그 행" 검증).

## [1.12.2] - 2026-10-05

_1.12.1 이 드러낸 "빈 응답" 의 실제 원인은 `error_max_turns` 였다: 도구가 열린 한 턴 호출에서 sonnet 이 세 번에 한 번쯤
도구 호출로 턴을 써 버리고 텍스트 없이 끝났다 (2026-10-05 라이브 런 실측, haiku 에서는 드물다)._

### Fixed
- **`callHaiku`** (`src/llm.ts`): Agent SDK 호출에 `tools: []` 를 넣어 내장 도구를 전부 끈다. 텍스트 분류기는 도구가
  필요 없고, 도구가 없으면 유일한 턴이 반드시 답변으로 끝난다. 재시도·분류 의미론은 그대로. 라이브 probe
  (supersedes 8쌍 × 3표 = 24 호출): `error_max_turns` 0건.
- **`memory-bank resolve`** CLI: 정상 종료 시 `process.exit(0)`. SDK 가 자식 프로세스·전송 핸들을 열어 둔 채 남겨
  JSON 을 다 찍고도 프로세스가 끝나지 않는 경우가 있었다(3표 probe 가 결과 출력 뒤 9분 넘게 대기).

### Tests
- `test/llm-retry.test.ts` +1 (query 옵션에 `tools: []`·`maxTurns: 1`·`settingSources: []` 가 함께 실린다).

## [1.12.1] - 2026-10-05

_resolve 런이 판정 호출 한 번의 실패로 통째로 죽지 않게 한다. 첫 라이브 런(contradicts 62배치·supersedes 35배치)이
각각 4·8배치 뒤 `LLM returned an empty response (attempt 3/3)` 로 중단된 실측에서 나왔다._

### Fixed
- **`memory-bank resolve`**: 위원회의 한 표가 전송 오류·재시도 소진으로 도착하지 않으면 그 표만 결석으로 치고
  나머지 표로 과반을 낸다 (`committeePairJudge` 가 표 단위로 예외를 흡수, `onVoteError` 콜백). 도착한 표가 과반에
  못 미치는 배치는 `unavailableBatches` 로 집계만 하고 **아무것도 기록하지 않아** 다음 런이 다시 고른다
  (판정 출력이 깨진 배치와 구분). 표가 하나라도 결석한 배치에서는 합의 실패 쌍도, 전부 파싱 불가인 결과도
  기록하지 않는다(결석한 표가 과반이나 읽을 수 있는 답이 될 수 있었다). 요약에 `judgeFailures`·`unavailableBatches` 행 추가, 진행 로그에 실패 사유 1줄.
- **`callHaiku`** (`src/llm.ts`): Agent SDK 의 에러 result(`is_error` 또는 `subtype≠success`)를 빈 문자열로
  돌리지 않고 subtype·errors 를 담은 에러로 던진다. 지금까지 모든 전송·모델 오류가 "빈 응답" 으로만 보였다.
  재시도 의미론은 그대로(유한 재시도 후 throw).

### Tests
- `test/relation-resolve.test.ts` +6 (한 표 결석 시 나머지 과반으로 진행, 전표 결석 배치는 기록 없이 다음 런으로,
  과반 미달 배치는 복구 뒤 다시 선택됨, 결석 1표 + 의견 불일치는 spoiled 지만 기록 없음, 결석 1표 + 파싱 불가 2표도
  기록 없음, 단일 표 결석 생존),
  `test/llm-retry.test.ts` +2 (에러 result 의 사유 노출과 재시도, 뒤따르는 정상 result 반환).

## [1.12.0] - 2026-10-05

_consistency 큐의 게이트된 정리. 설계 노트: `docs/2026-10-05-relation-resolution.md`._

### Added
- **`memory-bank resolve <contradicts|supersedes>`** (`src/relation-resolve.ts`, `-cli.ts`): 활성-활성
  CONTRADICTS/SUPERSEDES 쌍을 LLM 위원회(기본 3표·과반·중앙값, 기본 모델 `sonnet`)로 재판정하고
  dry-run 기본으로 계획만 보인다. `--apply` 에서만 행동하며 모든 변경은 새 테이블
  `relation_resolution_log` 에 변경 전 상태와 함께 **같은 트랜잭션으로** 기록되고,
  `<index-dir>/relation-resolution.jsonl` 로 best-effort 미러된다.
  - CONTRADICTS: 팩트는 건드리지 않는다. UNRELATED → 간선 삭제, RELATED_NOT_CONFLICTING → INFLUENCES,
    중복 모양 → SUPERSEDES 로 재분류, TRUE_CONFLICT 는 큐에 남긴다.
  - SUPERSEDES: 위원회 ≥ 0.9, 같은 scope, 패자가 더 많이 확인되지 않았을 때만 패자를 `is_active=0` 으로
    내리고 `fact_revisions` 에 남긴다. BOTH_VALID → INFLUENCES, UNRELATED → 삭제.
  - 행동은 `BEGIN IMMEDIATE` 트랜잭션 안에서 간선과 두 팩트의 판정 필드(본문·카테고리·scope·확인 횟수)를
    다시 비교해 스캔 때와 같을 때만 수행한다. 판정기가 본 2,000자를 넘는 팩트는 퇴역시키지 않는다.
    판정 불가 배치는 건너뛰고 집계한다.
- **관계 추출 same_question 게이트** (`detectRelationBetween`): CONTRADICTS/SUPERSEDES 는 응답의
  `same_question` 이 `true` 일 때만 저장한다. 프롬프트도 "같은 질문에 다른 답" 조건을 명시한다.
  측정(2026-10-05, 활성 40쌍 표본): 기존 CONTRADICTS 라벨의 약 3/4 이 서로 무관한 쌍이었다.

### Tests
- `test/relation-resolve.test.ts` 34건(dry-run 불변·읽기 전용 연결에서 완료·로그 테이블 미생성·옛 모양 로그 테이블 허용, 삭제·재분류·중복 간선, 비활성화 양방향과
  source 퇴역 시 간선 방향 교정(올바른 간선이 있으면 삭제), 파싱 실패 배치의 unresolved 기록,
  네 가드(scope·확인 횟수·임계값·판정 길이), 같은 트랜잭션 감사 행과 미러 실패 격리, 판정 중 본문·확인 횟수 변경
  건너뛰기, 판정 불가, 위원회 과반, 자기모순 표 무효, 범위 밖 confidence 제외, 단일 판정의 중복 응답 무효,
  배열 속 null·스칼라 원소 무시, 모델 별칭 → 전체 id 변환, 자기 참조 간선 보호, 간선 reasoning 변경 건너뛰기,
  제한 런의 큐 전진(`--rejudge`, 재분류된 간선은 다음 유형 런에 다시 보임, 본문·reasoning·카테고리·scope·확인
  횟수가 바뀐 쌍은 다시 판정, 변경 중 keep 은 기록 안 함, 합의 실패 쌍과 역방향 충돌 쌍은 unresolved 로 기록해
  정체 방지), 위원회 하위 중앙값(0.99 한 표가 0.1 표를 퇴역 기준 위로 끌지 못함), 정수 옵션 엄격 파싱, 정책 임계값),
  `test/relation-detect-gate.test.ts` 4건.

## [1.11.0] - 2026-08-03

_Fork release: true merge of upstream v1.5.0 (`1c8e465..18762b6`, 34 commits) —
LLM 재시도·복구 + 추출 claim/리스 서브시스템 채택._

### Adopted (upstream v1.5.0)
- **빈 LLM 응답 무음 손실 수정**: `callHaiku` 유계 재시도(기본 2회 + 지수 백오프,
  상한 5s/30s), 소진 시 `''` 대신 `EmptyLlmResponseError` throw. 이 포크에서 실측된
  피해 상한 55세션(실질 대화 보유·0건 완료 마킹, 2026-07~08)의 재발을 차단.
- **추출 claim/리스 서브시스템**: 세션 선점 + 소유권 토큰(`claim_owner`) + 리스 만료
  회수, fact 삽입·완료 마커 원자 트랜잭션, 내부 실패 재시도 상태(-4), dead-letter
  (`dropped_batches`). 적대 리뷰 25라운드 산출물.
- **실패 3분류 단일 소스화**: `src/llm-error-class.ts` — 포크가 1.7.0에서 consolidator에
  들고 있던 인라인 분류기(unknown→HOLD 의미론, `internal server error` regex 포함)를
  upstream이 상위집합으로 흡수 → re-export로 전환, 포크 로직 손실 없음.

### Kept (fork side on merge conflicts)
- `insertFact` confidence 영속화: upstream 신규 원자 트랜잭션 경로에 `confidence`
  필드 재이식 (포크 고유 컬럼).
- Co-extraction relations 채널: 온톨로지 분류(phase 3) 이후 유지.
- vocabulary migrations(db.ts): upstream extraction_log 컬럼 자가치유 블록과 union.
- 버전 체계: 포크 1.8.0 (upstream 1.5.0 흡수).

### Excluded at merge
- upstream runtime 산출물(results.tsv, .claude/loopy-era/*): 포크의 삭제 유지.


All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.10.2] - 2026-07-26

### Fixed (색인 오염 — 서브에이전트 워밍업 · 요약기)
- **handshake 계열 신설**: 호스트 CLI가 서브에이전트를 띄울 때 내는 `Warmup` 교환이
  색인되고 있었다 — 실측 17,705건으로 **전체 색인의 54.9%**, 그중 7,053건은 실패한
  핸드셰이크라 응답 쪽이 인증 오류 문자열이었다(오류 로그가 검색 대상). 워커 프롬프트와
  달리 이 계열은 **지금도 유입 중**(2026-07에 119건)이라 정리만으로는 부족해
  `sync` 색인 가드와 purge 술어 양쪽에 배선했다. 판별은 접두사가 아니라 **정확 일치 +
  `is_sidechain`** — 문자열이 6자뿐이라 접두사 규칙이면 사람이 쓴 "Warmup 루틴…"까지
  삼킨다(실측: 정확 일치 17,705건 전부 sidechain, 다르게 이어지는 행 0건).
- **요약기 마커 purge 대상 추가**: 8,367건. 색인 쪽은 이미 파일 단위 가드가 막고 있어
  (2026-06·07 유입 0) 빠진 것은 제거 수단뿐이었다. `WORKER_PROMPT_PREFIXES`가 아니라
  신설 `POLLUTION_PROMPT_LEADS`에 넣는다 — 전자는 4개 시스템 프롬프트와 1:1 결합
  계약이라 요약기 3종이 공유하는 마커를 넣으면 "dead prefix"로 계약이 깨진다.
- purge 스크립트: `--no-handshake`로 종전 술어 재현, `families` 출력에 활성 계열 전부 표기.

### Ops
- 라이브 정리 실행: 32,276 → **3,011 exchange**(−29,265, −90.7%). 잔여 오염 0,
  `exchanges_fts` 일치, `quick_check ok`, 검색 정상. 실행 중 만난 `CORRUPT_VTAB`은
  FTS5 external-content desync로 rebuild(2초) 후 해소 — 디스크 손상 아님.

## [1.10.1] - 2026-07-25

### Changed (F5 — judge 순서 효과 대응, 파일럿 양성 후 적용)
- **위원회 표별 배치 셔플**: 파일럿 실측(동일 200 facts, 단일표 4런)에서 동일순서 재현율
  J=0.400 vs 교차순서 평균 0.218 — orderEffectDelta 0.182 > 임계 0.10으로 **계통적 순서
  효과 실재** 판명. `committeeJudge`가 2표부터 독립 배치 순열로 판정하고 `fact_index`를
  호출자 순서로 역매핑 — 순서-계통 편향이 표간 분산으로 바뀌어 다수결이 흡수한다.
  (배경: 질문 순서 효과 — 판정이 배치 순서에 의존하는 현상의 직접 측정·대응)

### Ops
- stale fact 1건 정식 revise (Node 핀 방향 역전 기록 — revision 기록 + 재판정 큐 자동 등록,
  F1 경로 라이브 첫 사용)

## [1.10.0] - 2026-07-25

### Added (F1 — revision 측정시점 바인딩, followups F1 종결)
- `principle_recheck_queue`: `updateFact` 텍스트 변경(consolidation merge 포함, count-only 제외)이
  enqueue → 다음 `principles check`가 **forward 스캔 전에** 드레인. reconcile 의미론:
  재발견 쌍 유지 / 미재발견 활성 자동판정 쌍 system-clear(`is_active=0`·`resolution NULL` —
  사람 해소 4종·manual/import 쌍 불변) / unparseable→no-op 드레인 / judge 예외→큐 보존.
- coverage에 `recheckQueued` — 모순 0이어도 재판정 대기 큐가 표시됨.

### Added (E2 v2 — model_surprise, G2 기각의 직접 대응)
- `facts.model_surprise` (0..1, NULL=미측정): 추출 LLM이 추출 시점에 **모델-상대 novelty**를
  직접 평점(일반 어시스턴트 가정 0 ↔ 사용자 특이/기본가정 교정 1, confidence와 독립).
  기존 행 backfill 없음 — 신규 fact부터 축적, 30일 후 G2 재검정 쿼리는 E2 스펙에 고정.
  v1 코퍼스-상대 `surprise`는 대조 기준선으로 존치.

### Fixed
- `archive-io`: bare `'stream'` import → `node:stream` — git worktree 레이아웃에서 vite-node가
  프로젝트 루트 상대로 오해석해 테스트 수집이 실패하던 문제 (실측).

### Ops (릴리스 외 운영 기록)
- 첫 트랜치 큐 7건 사람 해소 완료 (false_positive 5 · acknowledged 2 — judge 캘리브레이션 데이터)
- 증분 `principles check` 일일 크론 등록 (03:17, --max-facts 400, 위원회 3표)

## [1.9.0] - 2026-07-25

### Changed (F2 — judge 정밀도, 동일 200 facts 이중 실측 게이트 PASS)
- **NOT-contradiction 가드 5종**: 스코프 열거 밖 비위반 / 가역 작업 ≠ irreversible /
  관찰-비판 fact 예외(practice-in-force는 위반) / "언급 부재 ≠ 위반" / 아키텍처 스타일 비위반.
  실측: 기존 FP 클래스 5종이 독립 이중 측정(A: n=2, B: 3라운드)에서 공히 0 재출현.
- **threshold 0.7→0.8** (캘리브레이션: FP 밴드 0.75–0.85, 정당 0.95) + `check --threshold T`
- **위원회 3표 다수결·중앙값 confidence** (기본, `--votes K`): 단발 judge의 0.80–0.85 밴드
  런간 churn 실측 대응 — 주입 judge는 `votes` 명시 시에만 위원회.
- **outage 오분류 수정**: SDK가 rate limit을 텍스트 결과로 반환 시 "unparseable→커서 전진"으로
  facts를 조용히 스킵하던 구멍 — 파싱 실패+에러 배너일 때만 throw(미전진). 라이브 실사고에서 발견.

### Added (E2 — surprise 주입 랭킹 필드, 스펙: docs/2026-07-25-e2-surprise-ranking-spec.md)
- `facts.surprise` (0..1, NULL=미측정): 결정론 novelty `1 − max cosine 유사도`, insert 시
  pre-insert KNN으로 계산(자기매칭 구조적 불가). **주입 랭킹 신호 전용** — 저장 필터·검색 랭킹 불개입.
- `memory-bank surprise-backfill [--limit N]`: NULL 술어=자연 커서, embedding 없는 행은 NULL 유지.
- 주입 telemetry(injected fact별 surprise) + `MEMORY_BANK_INJECT_SURPRISE_WEIGHT`(기본 0 —
  측정 게이트 G1–G3 통과 후에만 상향 논의).

### Docs
- followups: F2 이중 실측(A/B) + 조정 노트, F3(잔여 judge FP 모드 2종), F4(sync transient IO backoff)

## [1.8.0] - 2026-07-25

### Added
- **fact↔principle 교차 모순 (principle contradicts)**: 운영 원칙 레지스트리
  (`principles` — CLI 수동 큐레이션, human-gate; rules 파일이 정본) +
  `principle_conflicts` 해소 큐. 표면화는 전부 표시 전용 — `search_facts` 결과의
  `⚠ Principle conflicts` 주석, `graph_stats` Graph Health 카운트, `consistency`
  리포트 섹션. 랭킹·기록·진위에는 불개입, 게이트 편입은 `--gate-principles` opt-in.
- **`memory-bank principles` CLI**: `list / add / import / activate / deactivate /
  conflicts / resolve / check`. `check`는 keyset 커서 배치(LLM judge, confidence
  ≥ 0.7만 저장; unparseable→no-op+커서 전진, judge 예외→미전진 중단, 원칙 집합
  해시 변경→전체 재스캔).
- **Scan coverage**: "모순 0"이 "측정되고 깨끗"인지 "아직 미측정"인지 구분 —
  `principles conflicts`/`consistency` 출력에 `unscanned / principles-changed /
  partial / complete` 상태와 미측정 fact 수를 표시 (측정 전 상태를 무모순으로
  오인하는 것 방지).

### Notes
- 스키마 additive (`principles` / `principle_conflicts` / `principle_check_state`)
  — 기존 DB 무마이그레이션. 사람의 해소 결정(false_positive 등)은 영속: UNIQUE
  pair + insert-or-ignore라 재탐지가 재오픈할 수 없음.
- 설계 문서: `docs/2026-07-25-principle-contradicts.md` (경계선: 원칙은 표시·게이트에만 개입)

## [1.7.0] - 2026-07-17

_Fork release: true merge of upstream v1.4.0–v1.4.4 (`0b879d2..1c8e465`) — restores
shared history (behind count converges to 0) and closes the v1.5.0 sync-point gap._

### Added (upstream v1.4.0 "injection pipeline v2", adopted)
- **Per-session dedup ledger** (`src/inject-ledger.ts`): each fact is injected at
  most once per session — bounded (400 cap, oldest-evict) + 7-day TTL +
  session_id sanitize + atomic writes + fail-open (a corrupt ledger never blocks
  injection). Upstream measured ~10k tokens of duplicate injection removed over
  a 30-prompt session.
- **Token budget**: facts truncated at 160 chars, whole block capped at 1,000
  chars; inject log now reports `chars` (block size) and `deduped` (savings).
- **session_id plumbing**: hook stdin → daemon payload / cold fallback →
  `computeInjectContext` — integrated into the fork's tri-state cold-fallback
  (`ok`/`no-daemon`/`gave-up`) without weakening the daemon-saturation guards.
- **Cold-path deps self-heal** (upstream v1.4.2): one-shot detached
  `npm install` when the cold import hits missing native deps.
- **detectRepeat elapsed-budget gate** (upstream v1.4.3): replaces the
  ineffective wall-clock timebox.

### Kept (fork side on merge conflicts)
- Version-guard trio + sync-cli lock logic: fork's hardened port (1.6.0) is a
  strict superset of upstream v1.4.4 (self-declared script identity, etime
  start-time check, mkdir-atomic acquire, ownership-checked release) — kept
  wholesale.
- `hooks/hooks.json` node-pin launcher wrapping (hook lists verified identical).

### Excluded at merge
- Knowledge Galaxy (`ui/relations/`, 2 commits): hold decision from 1.5.0
  maintained — the fork runs its own knowledge-graph-viz stack. Re-evaluate at
  the next sync.
- Upstream runtime artifacts (process-state JSONs, results.tsv): not plugin code.

## [1.6.0] - 2026-07-16

### Added (upstream v1.4.4 port — the last piece past the v1.5.0 sync point)
- **Version drift guard** (`src/version-guard.ts`): the sync singleton lock now
  carries `{pid, version, startedAt}` — a newer sync PREEMPTS an older-version
  or wedged (>6h) holder instead of skipping forever (upstream incident: a
  stale sync wedged 23h froze indexing). Lock reclaim is rename-atomic (two
  contenders can never both win), holder identity is re-verified against ps
  before any kill (pid-recycle guard), and SIGTERM/SIGINT release the lock.
- **SessionStart stale-worker sweep** (`scripts/version-drift-check.js`, wired
  through the node-pin launcher): detached workers running from an OLDER
  versioned plugin cache dir are terminated at session start; MCP servers are
  never touched. Matching is ANCHORED to the executing node binary + script
  argv position, so unrelated processes merely carrying a worker path as data
  (editor/grep/another script) can never be killed — locked by 6 regression
  cases.

### Fixed
- `deleteFact` deletes `ontology_relations` edges (either direction) before
  the fact row — `REFERENCES facts(id)` + `foreign_keys=ON` made deleting a
  related fact throw `SQLITE_CONSTRAINT_FOREIGNKEY` (latent since the FK was
  declared; regression test added).
- `consolidator` error-classification docs matched the superseded R23
  semantics ("unknown → bounded advance") while the code implements the final
  R24 contract (unknown HOLDS, like transient — an outage must never silently
  drain the backlog); docs now state the real contract, and
  "internal server error" message text classifies as transient.

## [1.5.0] - 2026-07-12

_Fork release: merges upstream v1.3.4 + post-tag autoresearch fixes (iter18~38,
merged at 0b879d2 — the pre-galaxy "drain complete" baseline; its 1.3.4 section
below), plus fork-side hook-runtime hardening._

Version jumps 1.4.2 -> 1.5.0: upstream published its own v1.4.0-v1.4.3 while this
release was in flight, so the fork leaves the 1.4.x namespace to avoid two
different codebases sharing a version string.

### Added (fork)
- **`cli/node-pin.sh`** — single bash launcher that resolves the pinned runtime
  for every session-hook entry (same contract as the MCP wrapper:
  `MEMORY_BANK_NODE_BIN` -> `memory-bank.env` pin (allowlisted) -> `.nvmrc` ->
  PATH). All 5 `hooks.json` commands and the inject cold-fallback now go
  through it — bare PATH `node` in hooks was the remaining ABI-split surface
  (2026-07-05 / 2026-07-09 class). Regression tests in
  `test/node-pin-resolution.test.ts`.
- **Codex x worker-prompt seam test** (`test/codex-worker-prompt.test.ts`) —
  pins that upstream's `isWorkerPromptMessage` guard (v1.3.4) also fires for
  exchanges produced by the fork-only codex discovery path.
- **upstream-watch release-tag alerts** — a new upstream `v*` tag now raises an
  emphasized notification (head-only alerts let 48 commits pile up silently
  between v1.3.3 and v1.3.4).

### Merged (upstream v1.3.4 + iter18~38, see 1.3.4 section below)
- Warm inject daemon (per-prompt ~2.3s -> ~0.2s), fact/category vector int8
  (25.4 -> 3.8ms), reembed stamp-vector self-heal + spawn-condition fixes,
  formatResults 199~1600ms -> 26ms, WAL `journal_size_limit` 64MiB, pollution
  predicate single-source + `purge-llm-sessions` script, DRY/test hardening.
- Excluded for now: 3D Knowledge Galaxy (`ui/relations/`) — the fork operates a
  separate visualization stack (knowledge-graph-viz); re-evaluate next sync.
- `src/sync-import.ts` upstream delta hand-ported (ancestor had raw NUL bytes ->
  git binary merge): dtype-aware vec inserts + unicode-escape contentKey
  separator, applied on top of the fork's per-fact atomic transaction shape.

## [1.4.2] - 2026-07-08

_Fork release: ships the ontology work below compiled into dist, and merges
upstream v1.3.2–v1.3.3 (own sections below)._

### Added
- **Controlled category vocabulary**: `facts.category` now carries
  NOT NULL + CHECK over the five categories. Legacy DBs are rebuilt once with
  deterministic normalization of out-of-vocabulary values
  (`requirement`→`constraint`, enum echoes→first valid token, everything
  else→`knowledge`; measured contamination: 44+10+‥ rows). All writes
  normalize at the `insertFact` chokepoint (`src/fact-category.ts`).
- **Extraction confidence persisted** (`facts.confidence REAL`): previously
  consumed only by the ≥0.7 extraction gate and discarded; now stored
  (clamped 0..1) and surfaced in `search_facts` output next to the
  `consolidated_count` reinforcement signal.
- **Consistency checks** (`memory-bank consistency`, `src/consistency.ts`):
  active-active CONTRADICTS/SUPERSEDES pairs exposed as a resolution queue
  (report-first — nothing auto-deactivates), plus orphan-fact coverage and
  single-fact-category counts. `--gate` exits 2 on violations for
  deterministic health gating; `graph_stats` gained a Graph Health section.
  Live baseline that motivated this: 405/417 CONTRADICTS and 437/446
  SUPERSEDES pairs had both endpoints still active; 37.5% of facts had no
  relations at all.
- **Taxonomy alignment** (`memory-bank taxonomy-align`): embedding-KNN merge
  candidates for near-duplicate categories (2,809 categories / 1,014
  single-fact ones measured). Report-first; `--apply` merges same-domain
  pairs only, resolves chains onto the final survivor, protects the
  `General`/`Misc` parking category, and never bumps `updated_at`. Unblocks
  re-measuring the deterministic reuse gate on a consolidated taxonomy.
- **Relation vocabulary + co-extraction channel**: new `DEPENDS_ON` /
  `DERIVED_FROM` relation types, single-sourced in `RELATION_TYPES` with the
  DB CHECK generated from it (legacy 4-type tables rebuilt once).
  Consecutive facts from one extraction batch are probed (≤3 calls) for
  dependency/derivation links the similarity channel structurally misses —
  SUPPORTS was 83% of all 8,948 relations because candidates were
  embedding-near pairs only. Off-vocabulary LLM answers are rejected before
  persist; dedup honours relation semantics — symmetric types
  (SUPPORTS/CONTRADICTS) dedupe in either direction, directional types
  (DEPENDS_ON/DERIVED_FROM/SUPERSEDES/INFLUENCES) only exact-direction so
  reverse claims (dependency cycles, competing canonicality) stay
  recordable, and a different type between an already-linked pair
  (relationship evolution, e.g. SUPPORTS later found CONTRADICTS) is
  recorded so the consistency queue can see late conflicts.

### Changed
- `search_ontology` output is bounded: unfiltered calls return a summary
  (counts only — previously a full-tree dump measured at 4.9MB in a single
  tool result); filtered calls cap facts per category via `limit` (default 5,
  max 50) plus a global category render cap, all truncations reported with
  exact remainders.
- Graph traversal weights: only CONTRADICTS/SUPERSEDES edges traverse at 0.7;
  every structural edge (SUPPORTS/INFLUENCES/DEPENDS_ON/DERIVED_FROM) at 1.0.

### Fixed
- Table-rebuild migrations toggle `foreign_keys` around the rebuild —
  better-sqlite3 enables FK enforcement by default, so dropping a referenced
  parent (`facts`) tripped child constraints on live-shaped DBs.
- `search_ontology` handler now closes the DB in `finally` (previously leaked
  the connection on error).
- Sync import remaps relation endpoints through content-dedup survivors — an
  edge whose fact was deduped onto an existing local fact used to be dropped
  by the FK check; post-remap self-loops and already-present edges are
  skipped instead of duplicated.
_The sections below are upstream's own v1.4.x release notes, kept verbatim
at the 2026-07-17 merge (fork 1.7.0). Fork-side coverage: v1.4.4 was already
ported (hardened) in 1.6.0; inject v2 (v1.4.0) is adopted in 1.7.0._
## [1.5.0] - 2026-08-02 (upstream)

### Fixed — LLM 호출 실패·빈 응답에 재시도·복구가 없던 문제 (사용자 피드백)

`callHaiku` 가 실패·빈 응답에서 `''` 를 반환해 호출자가 실패를 인지하지 못했다. 그 배치를
버린 뒤 세션을 완료로 기록했고, 기록된 세션은 pending 에서 영구 제외되므로 **그 대화의
fact 가 다시는 추출되지 않았다**. 재시도 부재가 곧 데이터 손실이었다.

- 유계 재시도(기본 2회, `MEMORY_BANK_LLM_RETRIES`) + 지수 백오프(상한 5s/30s)
- 빈 응답을 `EmptyLlmResponseError` 로 승격 — 실패를 성공(빈 결과)으로 위장하지 않는다
- 실패 3분류(transient/deterministic/unknown)를 단일 소스 모듈로 분리
- deterministic 배치 폐기를 `extraction_log.dropped_batches` 에 dead-letter 로 기록

### Fixed — 추출 파이프라인 정합성 (적대 리뷰 25라운드에서 발견)

- **세션 영구 손실**: 내부 실패에 재시도 예산을 가진 제3 상태(`-4`) 도입. 예산 소진 시
  영구 마커로 승격해 큐가 물리지 않는다
- **훅↔워커 중복 추출**: LLM 호출 전 세션 선점(claim) + 소유권 토큰(`claim_owner`) +
  리스 갱신. fact 삽입과 완료 마커를 **단일 트랜잭션**으로 묶어, 선점을 잃으면 fact 도
  남지 않는다
- **리스 만료 미작동**: ISO-8601 값을 SQLite `datetime()` 출력과 문자 비교해 같은 UTC
  날짜의 만료 claim 이 항상 fresh 로 판정됐다(실효 리스 최대 ~24.5시간) → `datetime()`
  파싱 비교로 수정. 손상 타임스탬프도 회수 대상으로 명시
- **형제 프로젝트 영구 배제**: 제외 목록이 raw prefix 라 `memory-bank` 로 시작하는
  **별개 프로젝트**까지 함께 삼켰다(적격 8세션 영구 미추출) → 경로 경계 매칭으로 수정
- 실패 분류·라우팅·보고를 한 표에서 파생해 "예산은 타는데 재시도된다고 보고" 모순 제거
- pending 판정 사본 제거 — 단일 소스만 사용

### Changed

- `analyze` 의 `coverage.extraction.pending` 이 "로그 행 없는 세션"에서 **"워커가 실제로
  집을 세션"**으로 변경(최소 교환수·제외 프로젝트 필터 포함). `retrying` 지표 추가
- `runFactExtraction` 이 건너뛴 사유(`skipped`)를 반환 — 호출자가 claim 미획득을 정상
  처리와 구분할 수 있다

### Migration

`extraction_log` 에 `dropped_batches`, `claim_owner` 컬럼이 멱등 마이그레이션으로 추가된다
(락 경합 시 다음 초기화에서 재시도).

## [1.4.4] - 2026-07-14

### Fixed — 플러그인 업데이트 후 구버전 프로세스 잔존 (버전 드리프트)

- sync 싱글톤 락에 `{pid, version, startedAt}` 기록 — 신버전이 구버전·legacy 홀더를
  선점한다. 6시간 이상 wedge 된 홀더는 버전과 무관하게 선점(실측: v1.3.3 sync 가 23시간
  wedge 되어 인덱싱이 하루 동안 동결됐다)
- `sync-cli` 가 시그널 종료 시 락을 해제하지 않던 문제 수정

### Added

- SessionStart hook `scripts/version-drift-check.js` — 구버전 detached 워커 sweep +
  드리프트 경고 주입. MCP 서버는 라이브 세션을 소유하므로 sweep 대상에서 제외

## [1.4.3] - 2026-07-12

### Fixed
- **Ineffective repeat-detection timebox replaced** (found by adversarial
  review): the v1.4.0 `Promise.race` 250ms timebox could never preempt
  `detectRepeat`'s synchronous better-sqlite3 vector search — the timer only
  fires after the blocking call completes. Replaced with an elapsed-budget
  gate: repeat detection is skipped entirely when injection has already spent
  >700ms, which actually bounds tail latency.

## [1.4.2] - 2026-07-12

### Fixed
- **Dependency self-heal**: `claude plugin update` non-deterministically skips
  `npm install` for the new cache dir (observed: 1.4.0 got node_modules,
  1.4.1 did not — every hook then died with `Cannot find package
  'better-sqlite3'`), and cc-sync ships plugin caches to other machines
  WITHOUT node_modules by design. The injection thin client (the only
  dep-free entry point, runs on every prompt) now detects
  ERR_MODULE_NOT_FOUND in its cold fallback and spawns a one-shot detached
  `npm install` in the plugin root, gated by an atomic `wx` marker file so it
  can never loop. Verified in isolation: detect → spawn → marker suppresses
  repeats → better-sqlite3 installed.

## [1.4.1] - 2026-07-12

### Fixed
- **Packaging**: v1.4.0 shipped a stale committed `dist/` (the injection-v2
  build output was not committed with its sources), so fresh installs got the
  new thin client but an old core without the dedup ledger. `dist/` is now
  rebuilt and committed; release checklist gains a HARD check that
  `git status dist/` is clean before tagging.

## [1.4.0] - 2026-07-12

### Added
- **Injection pipeline v2 — session dedup ledger** (`src/inject-ledger.ts`):
  a fact is injected at most ONCE per session. Measured waste before: 74%
  inject rate × 5.5–8 facts × ~140 chars ≈ ~470 tokens/prompt with the SAME
  facts re-injected across a session (~10k tokens per 30-prompt session).
  Ledger is bounded (400 ids, oldest-evict), TTL-pruned (7 days), session-id
  sanitized (path-traversal safe), atomic-write, and fail-open (a corrupt
  ledger never blocks injection). E2E: 2nd call in the same session injects
  0 bytes (`status:deduped`, ~330 tokens saved per repeated prompt).
- **Token budget**: per-fact 160-char truncation + 1,000-char block budget
  (lowest-relevance facts dropped first).
- **Observability**: inject log gains `chars` (block size) and `deduped`
  (facts saved by the ledger) so real-world savings are continuously measured.
- **Knowledge Galaxy** (`ui/relations/`): Three.js 3D visualization of the
  ontology — 32 domains / 4.2k categories / 24.7k facts / 27.8k typed
  relations, with search, per-type edge toggles, relation-navigating detail
  panel, and adaptive performance (compositor-only labels, point-size cap,
  eco-mode DPR degrade).

### Fixed
- `session_id` is now plumbed end-to-end through the injection path
  (hook stdin → thin client → daemon payload → core), which the dedup
  ledger requires.
- `detectRepeat` tail latency bounded (its 313k-exchange vector search has a
  measured p95 of 498ms): the search is synchronous and cannot be preempted
  once started, so it is skipped when injection has already spent >700ms
  (v1.4.0 shipped a Promise.race "timebox" that could not actually preempt
  the sync work — replaced in v1.4.3 with this elapsed-budget gate).
- bench-perf `exchanges_invisible_to_vector_search` counted only
  stale-version rows and reported 0 while ~90k missing-vector rows were
  unsearchable; it now counts true invisibility (stale OR missing vector).
- Vector drain completed: 87,727 invisible exchanges → 0 (all 313k
  exchanges searchable; final baseline: vector p50 20.9ms, fts 3.4ms).

## [1.3.4] - 2026-07-11

### Performance
- **Per-prompt context injection: ~2.3s → ~0.07s (35×)** — the UserPromptSubmit
  hook used to pay a full cold start on EVERY prompt (measured: model load
  1,130ms + node startup ~400ms + imports 186ms; the actual search was ~30ms).
  A warm unix-socket sidecar (`startInjectDaemon`) now lives inside the
  long-lived MCP server (which already has the embedding model loaded); the
  hook is a thin client with a cold local fallback that behaves exactly as
  before when no server is running. No new process, no new lifecycle: the
  sidecar is unref'd and dies with the MCP server; stale sockets are probed
  and reclaimed; socket mode 600. The shell wrapper also went from 4 node
  spawns to 1 (JSON parsing moved into the client), so even the cold fallback
  dropped ~2.3s → ~1.6s.
- **Fact/category vector search: 25.4ms → 3.8ms (6.7×)** — vec_facts /
  vec_facts_kr / vec_categories migrated to int8 (scripts/migrate-vec-facts-int8.mjs),
  same quantization the exchanges index got in v1.3.x. All writers/readers are
  dtype-aware via the new `getVecTableDtype()` (per-table, read from
  sqlite_master — never a flag), with distances normalized BEFORE the
  cross-language-index merge so mixed-dtype states mid-migration stay correct.
  Fresh DBs now create all vec tables as int8. Measured quality: same-id
  distance deviation ≤0.0098 (quantization noise), divergent picks are
  near-ties only.
- Exchanges vector KNN (int8, migrated on-machine via existing
  migrate-vec-int8.mjs): 58.5ms → 13.4ms at equal corpus size.

### Fixed
- **Self-heal for stamp-vector mismatch** — 197K exchanges (53% of one
  production corpus) claimed the current embedding_version but had NO vector
  row, leaving them permanently invisible to semantic search AND to the
  version-only reembed selector. The worker now also selects rows whose
  vec_exchanges row is missing (exact set-diff via the vec0 shadow `_rowids`
  table) and repairs them.
- **Legacy worker-prompt pollution purge + guard** — Haiku worker sessions
  from BEFORE the fixed LLM workdir ran with the caller project cwd, so their
  transcripts were indexed under REAL project slugs (measured: 59,940
  exchanges / ~16% of one corpus) where the v1.3.3 slug exclusion cannot see
  them. `purge-llm-sessions.mjs --legacy-prompts` removes them (backup-first,
  batched transactions), and `isWorkerPromptMessage()` now guards every
  indexing path so re-parsed archives can never re-pollute.
- `sync-import.ts` contained two literal NUL bytes (dedup-key separators) that
  made grep treat the file as BINARY — invisible to every code sweep. Replaced
  with the `\u0000` escape (runtime-identical) and made its vector writes
  dtype-aware.
- `bench-perf.mjs` / `bench/setup-bench-db.mjs`: dtype-aware against int8
  production tables.

### Operations note (per-machine)
Existing installs get the code via plugin update, but the DB-side migrations
run per machine: `node scripts/migrate-vec-int8.mjs` (exchanges),
`node scripts/migrate-vec-facts-int8.mjs` (facts/categories),
`node scripts/purge-llm-sessions.mjs --legacy-prompts --apply` (legacy
pollution), then let the reembed worker drain missing vectors. All are
idempotent, dry-run-first, backup-first.

## [1.3.3] - 2026-07-08

### Fixed
- **LLM worker sessions no longer pollute the conversation index** — every Haiku
  call spawns a one-shot headless CLI session under `<tmpdir>/memory-bank-llm`;
  those transcripts were being indexed like real conversations (measured: 4,351
  sessions / 6.7k exchange rows). `isExcludedProject()` (paths.ts) now built-in
  excludes any project slug ending with `-memory-bank-llm` (current fixed workdir
  and legacy mkdtemp variants alike) and is applied at every exchange-inserting
  walk: `indexConversations` / `indexSession` / `indexUnprocessed` (indexer.ts),
  sync (sync.ts) and verify (verify.ts). Ephemeral worker state is not knowledge.
- **Worker transcripts no longer accumulate forever** — nothing ever deleted the
  one-shot session transcripts (measured: 11,573 files / 99MB under
  `~/.claude/projects/*-memory-bank-llm`). `pruneLlmTranscripts()` (llm.ts) now
  runs opportunistically (throttled to at most hourly) on each LLM call: deletes
  only `.jsonl` / `-summary.txt` files older than a TTL
  (`MEMORY_BANK_LLM_TRANSCRIPT_TTL_HOURS`, default 24h, hard floor 1h so an
  in-flight transcript can never be reaped), strictly inside the reserved
  `*-memory-bank-llm` slug namespace, never following symlinks, removing legacy
  slug dirs once emptied, and never throwing into the LLM call path.
- **Polluted rows cannot become extraction candidates** (defense in depth) —
  `backfill-extract-worker` drops sessions whose `cwd` ends with
  `/memory-bank-llm` from the pending queue, so exchanges indexed before this
  fix cannot feed fact extraction (which would spawn yet more Haiku sessions —
  a self-referential loop). The `NOT IN` subquery filters `session_id IS NOT
  NULL` explicitly: one NULL inside `NOT IN` nulls the whole predicate
  (3-valued logic) and would silently drain the entire backfill.
- **All Agent SDK spawn sites are now contained** — summarizer.ts and
  translate-facts.mjs ran `query()` without `cwd`/`settingSources`, so their
  sessions landed in the caller's project slug (indexable, unpruned) and loaded
  user settings whose SessionStart/End hooks re-spawn sync/backfill workers
  (session cascade). Both now share the same containment as llm.ts `callHaiku`:
  `cwd: llmWorkdir()`, `settingSources: []`.
- `BACKFILL_MIN_EXCHANGES` is validated via `boundedInt` before being
  interpolated into SQL — a garbage value (`'abc'` → `NaN`) used to produce
  invalid query text at runtime.

## [1.3.2] - 2026-07-05

### Fixed
- **`fact-consolidate-worker` had no single-instance lock** — the SessionStart hook
  spawns it detached on every session with no lock, so orphaned workers (ppid=1) piled
  up (measured 14 at once), each spawning a headless Claude session per LLM call and
  flooding the proxy across the account pool. Added a GLOBAL atomic `wx` pid-lock (same
  pattern as the ontology/extract/reembed workers). The lock is global, not per-project,
  because consolidation touches shared global-scope facts — concurrent per-project
  workers would race on the same rows.
- **Consolidation now processes the whole backlog in one pass** (`consolidateAllPending`
  / `getAllNewFactsSince`): the single lock-holder walks every new fact across all
  scopes/projects exactly once under a single Haiku budget, instead of looping
  `consolidateFacts` per project — which re-examined shared global facts once per project
  (up to `MAX_HAIKU_CALLS × projectCount` calls, since INDEPENDENT/CONTRADICTION verdicts
  keep the fact active) and could starve a project whose only pending work was an old
  fact matching a new global one. Same orphan-flood class fixed for the backfill workers
  in v1.3.0; the consolidate worker was the last detached worker missing a lock.
- **Same-scope-only consolidation** (`searchSimilarFactsSameScope`): a fact is compared
  ONLY within its own scope — a project fact against its own project's facts, a global
  fact against other global facts — with the scope gate applied to the full candidate
  overfetch BEFORE truncation, so an in-scope match is never starved out by closer
  out-of-scope rows. This closes a cross-scope data-leak/mutation path in both directions:
  a global driver reaching into a project's private rows, AND a project-private driver
  rewriting a shared global fact via EVOLUTION (leaking private text to every project) or
  deactivating it via CONTRADICTION. The old per-project `consolidateFacts()` (which used
  a project-scoped search that still included globals) was removed — all consolidation
  now goes through the single-pass, scope-isolated `consolidateAllPending`. The
  same-scope search pages the KNN fetch (growing until enough in-scope hits or the
  whole index is scanned) so even >200 closer out-of-scope rows cannot hide a valid
  in-scope match. `consolidateFacts` is kept as a deprecated, now-scope-safe back-compat
  export so existing importers don't crash at module load.
- **Unparseable comparison output is a no-op, not a hard stop**: consolidation is a
  best-effort background dedup, so a comparison whose LLM output isn't valid JSON is
  treated as "no verdict" and the cursor advances past it (the call still counts against
  the per-run Haiku budget). The pair is not lost — both facts stay active and the
  comparison re-triggers whenever either is a driver/candidate later — and no single fact
  (a transient non-JSON response, or a deliberately crafted one) can hold the cursor and
  starve the rest of the backlog. Only TRANSIENT call failures (callHaiku rejected — infra
  down) hold the cursor to retry, which is safe because during an outage nothing else
  would progress either.
- **Keyset consolidation cursor `(created_at, id)`**: the progress cursor was keyed on
  `created_at` alone, which stalled forever when a single timestamp group held more facts
  than the per-run Haiku budget (the cursor couldn't advance into a shared timestamp
  without risking a skip, so every run reprocessed the same oldest N and never reached the
  rest of the backlog). Keying on the unique `(created_at, id)` pair lets the drain advance
  one fact at a time — no stall, no same-timestamp skip. The cursor is persisted as JSON;
  an absent/legacy/corrupt cursor makes the drain start from the BEGINNING (no active fact
  is skipped — the per-run budget only caps actual consolidation calls, so the whole
  backlog drains across a few runs regardless of age). A fact imported mid-drain with an
  old timestamp is not re-driven by the current pass but is still a candidate for future
  comparisons (best-effort dedup, documented).
- **Bounded drain page + index**: the consolidation query pages the keyset (LIMIT 2000)
  instead of materializing every active fact, and a new `idx_facts_active_created_id`
  index serves the `(is_active, created_at, id)` filter+sort — so a from-the-beginning
  drain over tens of thousands of facts can't OOM or trigger a full-table temp sort.
- **Error-classified consolidation failure handling** (`classifyLlmError`): a comparison
  CALL rejection is three-valued — TRANSIENT (429/5xx/timeout/network/auth), DETERMINISTIC
  (400/413/422/oversized-prompt), or UNKNOWN (unrecognized). The status is read from the
  structured error (`status`/`statusCode`) OR the nested SDK/axios shape
  (`error.response.status`) OR a status number explicitly labelled in the message
  ("status code 400") — never a bare incidental number ("retry after 400 ms"). The drain
  loop SKIPS (advances after `facts.consolidation_attempts` reaches MAX, idempotent
  migration) **only** on a recognized DETERMINISTIC rejection — the one case where the fact
  itself is provably at fault. TRANSIENT, UNKNOWN, and any non-LLM internal error
  (parser/DB bug, tagged apart via `LlmCallError`) all HOLD the cursor and retry — an
  outage or an unrecognized error never silently drains the backlog, and a code bug never
  gets miscounted as a "bad fact". Skipping only on a certain per-request rejection is the
  narrowest, safest criterion that satisfies both "an outage must not silently drain the
  backlog" and "one un-processable fact must not wedge the cursor".
- **Persisted consolidation cursor**: the worker records the last fully-examined
  `created_at` (`fact-consolidate-cursor.txt`) and resumes after it, so the single Haiku
  budget reaches newer/project backlog instead of re-spending every run on the same
  oldest INDEPENDENT facts. The cursor only advances past a timestamp strictly older than
  the first unexamined fact, so same-millisecond facts at the budget wall are never
  skipped; a fact whose comparison errors (transient LLM failure) also holds the cursor
  back so it is retried, not permanently skipped.

## [1.3.1] - 2026-07-05

### Documentation
- **README**: "What's New" refreshed for v1.3.0 (batch classification, spawn isolation,
  attempt ledger, vec-index self-heal, hardened worker caps) and new **Configuration**
  entries for the backfill worker env knobs (`BACKFILL_ONTOLOGY_MAX`, `BACKFILL_EXTRACT_MAX`,
  `BACKFILL_BATCH_SIZE`, `BACKFILL_CONCURRENCY`, `BACKFILL_RELATIONS`) and the opt-in
  deterministic reuse gate (`MEMORY_BANK_ONTOLOGY_DET_GATE`, disabled by default per
  live measurement)

## [1.3.0] - 2026-07-05

### Changed
- **Ontology backfill batching**: `backfill-ontology-worker` now classifies facts in
  batches (default 20 per LLM call, `BACKFILL_BATCH_SIZE` env, ceiling 50) — one
  headless Agent SDK spawn per batch instead of per fact. Measured on live data:
  40 facts in 19s vs ~8min with per-fact calls (~25× wall-clock, 20× fewer spawns).
- **Headless LLM spawn isolation** (`llm.ts`): Agent SDK sessions now run with
  `maxTurns: 1`, `settingSources: []`, and a dedicated tmp `cwd` — worker LLM calls
  no longer fire user SessionStart/End hooks (which re-spawned sync/backfill workers
  per call) and no longer drop transcripts into user project dirs (where
  `claude --resume` could pick up a worker session).
- **Backfill relation detection defaults OFF** (`BACKFILL_RELATIONS=1` to opt in):
  each relation probe costs an extra LLM call; insert-time detection is unchanged.

### Added
- **Ontology attempt ledger** (`facts.ontology_attempts` / `ontology_last_attempt_at`,
  idempotent migration): failed classifications are counted per fact; after
  3 attempts the fact is parked in General/Misc and permanently leaves the backfill
  queue (it stays fully searchable — ontology is an overlay). Ends the
  re-select-and-re-bill-forever loop for permanently failing facts.
- `scripts/measure-det-gate.mjs` — live-data measurement harness for the
  deterministic category-reuse gate. The gate ships DISABLED by default
  (opt-in via `MEMORY_BANK_ONTOLOGY_DET_GATE`): measured top-1 agreement with LLM
  assignments was only 72% at sim≥0.93 (n=800 sample) — insufficient for auto-assign.

### Fixed
- **Fallback classification was never persisted**: on unparseable LLM output the
  classifier built General/Misc but returned without writing the fact's
  `ontology_category_id`, leaving it NULL — re-selected (and re-billed) by every
  backfill run. Classification failure now raises, feeds the attempt ledger, and
  the fallback is actually persisted at the attempt cap.
- **Honest failure counts** in the backfill log: errors were swallowed inside
  `classifyAndLinkFact`, so the log always reported `failed 0`. The batch pipeline
  reports llm/deterministic/fallback/failed separately.

## [1.2.2] - 2026-07-04

### Documentation
- **README**: "What's New" refreshed for v1.2.x, new **Context Injection** section
  (per-prompt injection pipeline, baseline-margin relevance gate, 1-hop ontology
  expansion, observability log locations, troubleshooting), Context Injection
  added to the feature list and data-flow diagram.

## [1.2.1] - 2026-07-04

### Added
- **Injection observability (fail-loud)**: the UserPromptSubmit context-injection
  pipeline now records every run as a JSONL entry
  (`<config>/conversation-index/logs/inject-context.jsonl` — status
  injected/no-match/skipped/error, candidate/injected counts, duration), and the
  hook wrapper routes node-level crash output to `logs/inject-context.err.log`
  instead of discarding it. A silently broken install (stale plugin, missing
  `node_modules`) is now measurable instead of invisible — the previous
  silent-failure mode went unnoticed for months.

### Fixed
- Injection error paths now log the failure reason (truncated to 300 chars)
  alongside the existing stderr message.

## [1.2.0] - 2026-07-03

### Added
- **`memory-bank analyze` command**: Deterministic full-history analysis of the entire
  conversation index — coverage (fact extraction / summaries), fact breakdowns by
  category/scope, top knowledge domains, per-project rollups, monthly activity
  timeline, and backfill recommendations. Supports `--json`, `--out`, `--top`, `--months`.
- **`analyzing-all-conversations` skill**: Plugin skill that runs the analyze engine,
  kicks off backfill for unanalyzed sessions, enriches the numbers with fact/ontology
  search, and presents an organized report of the whole conversation history.
- **Transparent `.zst` archive support** (`src/archive-io.ts`): The conversation archive
  may be compressed out-of-band (`*.jsonl` → `*.jsonl.zst`). All read paths — parser,
  `read` MCP tool, search summaries/line counts, sync, stats, indexer, verify — now
  resolve either variant using Node's built-in zstd (Node >= 22.15), no new dependency.

### Changed
- **FTS5 text search**: BM25-ranked full-text search (`exchanges_fts`, detail=column) replaces
  the O(rows) LIKE full scan — recall@10 0.93 → 1.00, FTS index 2,953MB → 407MB. Query
  tokenization aligned with the unicode61 tokenizer; identifier tokens preserved; rank
  budget + sparse-token AND ladder to avoid BM25 pathologies.
- **Search-path performance**: cached search DB connection (path-keyed, mtime-checked),
  int8 vector quantization for `vec_exchanges` (dual-dtype with migration), and
  query-embedding LRU memoization (removes double embedding per MCP search).
- **Backfill extraction guards**: self-referential projects excluded by default
  (`BACKFILL_EXCLUDE_PROJECTS`) and minimum-exchange filter to skip empty sessions.
- **Fact extraction quality/cost improvements**:
  - Trivial exchanges (bare slash commands, harness artifacts, short acknowledgements)
    are filtered before LLM calls.
  - Cross-batch duplicate facts within a session are dropped via normalized comparison.
  - Long sessions cap LLM calls (default 12, `MEMORY_BANK_MAX_EXTRACT_CALLS`) with
    evenly-spread batch selection so the whole session is represented.
  - Extraction prompt now prefers durable facts and problem→solution lessons.
- **Sync no longer re-copies archives compressed out-of-band**: `copyIfNewer` treats a
  current `.zst` copy as up-to-date, preventing full-history re-copy churn each session.

### Fixed
- **`read` MCP tool worked only on plain `.jsonl`**: reading any archived conversation
  failed with "File not found" once the archive was compressed. Now resolves `.zst`.
- **Summary coverage was misreported as zero**: existing `-summary.txt.zst` files are
  now detected by stats/analyze/sync/indexer/verify.

## [1.1.0] - 2026-04-12

### Added
- **Multi coding-agent tagging**: Conversations and extracted facts now record which coding agent produced them.
  - Default source remains `claude-code`.
  - Additional sources can be configured with `MEMORY_BANK_AGENT_SOURCES` or `conversation-index/agent-sources.json`.
  - Supported agent labels include `claude-code`, `codex`, `opencode`, and custom agent names.
- **Agent-aware search filters**: MCP and library search paths can filter conversations and facts by `coding_agent`.
  - `search` supports a `coding_agent` filter.
  - `search_facts` supports a `coding_agent` filter.
  - Search result formatting shows an agent tag for non-default sources.

### Changed
- **Sync now preserves source-agent identity**: Synced exchanges are tagged during indexing so multi-agent setups can share one memory bank without losing provenance.
- **Search agent upgraded to Sonnet**: The bundled `search-conversations` agent now uses Sonnet instead of Haiku for stronger retrieval and synthesis.
- **Plugin update docs clarified**: README update instructions now use the correct `/plugin update memory-bank` command.

### Fixed
- **Facts inherit coding-agent metadata**: Fact extraction now carries the exchange agent through to saved facts.
- **Search and fact schema migrations are backward-compatible**: Existing databases gain the new `coding_agent` columns through idempotent migrations.

## [1.0.16] - 2026-03-25

### Added
- **`/show-memory-bank` slash command**: Opens the Memory Bank web dashboard from Claude Code.
- **Automatic command installation**: SessionStart hooks install bundled slash commands into user scope.

### Changed
- **Plugin command manifest format**: `commands` now points to the commands directory so Claude Code can discover bundled commands correctly.

## [1.0.15] - 2025-12-17

### Changed
- **Stop shipping package-lock.json**: Removed from git tracking so npm generates platform-appropriate lockfile on install
- **Remove file deletion from MCP wrapper**: No longer deletes package-lock.json on first run (unnecessary without shipped lockfile)

## [1.0.14] - 2025-12-16

### Fixed
- **Windows spawn ENOENT error**: Add `shell` option for npx commands on Windows (#36, thanks @andrewcchoi!)
  - On Windows, npx is a .cmd file requiring `shell: true` for spawn() to work
  - Applied fix to `cli/memory-bank.js` and `cli/index-conversations.js`
  - Resolves plugin initialization failures and silent SessionStart hook failures on Windows
- **Agent conversations polluting search index**: Add exclusion marker to summarizer prompts (#15, thanks @one1zero1one!)
  - Summarizer agent conversations are now properly excluded from indexing
  - Extracted marker to shared constant (`SUMMARIZER_CONTEXT_MARKER`) for maintainability
- **Background sync silently failing**: CLI now uses compiled JS instead of tsx at runtime (#25 root cause, thanks @stromseth for identifying!)
  - `--background` flag on sync command now works correctly
  - Fixes SessionStart hook auto-sync that was silently failing
- **Directory auto-creation**: Config directories are now created automatically (inspired by #18, thanks @gingerbeardman!)
  - `getSuperpowersDir()`, `getArchiveDir()`, `getIndexDir()` now ensure directories exist
  - Prevents errors on fresh installs where directories don't exist yet

### Changed
- **CLI uses compiled JavaScript**: Remove tsx from runtime path
  - All CLI commands now route through `dist/*.js` instead of `npx tsx src/*.ts`
  - Faster startup, lighter runtime dependencies
  - tsx is now dev-only (for tests and development)
  - Obsoletes PR #25 (background sync fix) by fixing root cause
- **CLI architecture cleanup**: Replace bash scripts with Node.js wrappers
  - All CLI entry points (`memory-bank`, `index-conversations`, `search-conversations`, `mcp-server`) are now Node.js scripts
  - Eliminates bash dependency entirely for full cross-platform support (Windows, NixOS, etc.)
  - SessionStart hook now calls `node cli/memory-bank.js` directly
  - Added `search-conversations.js` to complete Node.js CLI coverage
  - Obsoletes PRs #29 (pnpm workspace), #11 (env bash), and #17 (shebang fix)

## [1.0.13] - 2025-11-22

### Fixed
- **MCP server startup error**: Fix "Invalid or unexpected token" error when starting MCP server
  - Changed plugin.json to use `cli/mcp-server-wrapper.js` instead of bash script `cli/mcp-server`
  - MCP server configuration was pointing to bash script which was being executed with `node` command
  - Wrapper script properly handles Node.js execution and runs bundled `dist/mcp-server.js`

## [1.0.12] - 2025-11-22

### Changed
- **Skill triggering behavior**: Improved memory bank skill to trigger at appropriate times
  - Changed from "ALWAYS USE THIS SKILL WHEN STARTING ANY KIND OF WORK" to contextual triggers
  - Now triggers when user asks for approach/decision after exploring code
  - Now triggers when stuck on complex problems after investigating
  - Now triggers for unfamiliar workflows or explicit historical references
  - Prevents premature memory searches before understanding current codebase
  - Empirically tested with subagents: 5/5 scenarios passed vs 3/5 with previous description

## [1.0.11] - 2025-11-20

### Fixed
- **Plugin Configuration**: Fix duplicate hooks file error in Claude Code
  - Remove duplicate `"hooks": "./hooks/hooks.json"` reference from plugin.json
  - Claude Code automatically loads hooks/hooks.json, so manifest should only reference additional hook files
  - Update MCP server reference from obsolete `mcp-server-wrapper.js` to direct `mcp-server` script

### Changed
- Simplified plugin.json configuration for cleaner Claude Code integration

## [1.0.10] - 2025-11-20

### Fixed
- **Search result formatting**: Prevent Claude's Read tool 256KB limit failures
  - Search results now include file metadata (size in KB, total line count)
  - Changed from verbose 3-line format to clean 1-line: "Lines 10-25 in /path/file.jsonl (295.7KB, 1247 lines)"
  - Removes prescriptive MCP tool instructions, trusting Claude to choose correct tool based on file size
  - Eliminates issue where memory bank search triggered built-in Read tool instead of specialized MCP read tool

### Changed
- Enhanced `formatResults()` and `formatMultiConceptResults()` with async file metadata collection
- Added efficient streaming line counting and file size utilities
- Updated MCP server and CLI callers to handle async formatting functions

## [1.0.9] - 2025-10-31

### Removed
- **Dead code cleanup**: Removed obsolete bash script `cli/mcp-server-wrapper`
  - Eliminates duplicate wrapper implementations
  - Only Node.js cross-platform wrapper `mcp-server-wrapper.js` remains
  - Prevents confusion about which wrapper to use
  - Cleaner codebase with single MCP server entry point

### Changed
- Simplified MCP server architecture with single wrapper implementation
- Improved maintainability by removing redundant bash script

## [1.0.8] - 2025-10-31

### Fixed
- **Issue #7**: Fixed Windows support for MCP server provided in plugin
  - Replaced bash script `mcp-server-wrapper` with cross-platform Node.js version
  - MCP server now works on Windows with Claude Code native install
  - Resolves "No such file or directory" errors on Windows when using `/bin/bash`

### Changed
- MCP server wrapper now uses `node cli/mcp-server-wrapper.js` instead of bash script
- Cross-platform dependency installation with proper Windows npm.cmd handling
- Improved signal forwarding and process management in wrapper

### Added
- Cross-platform Node.js wrapper script for MCP server initialization
- Better error handling and messaging for missing dependencies
- Windows-compatible npm command detection (`npm.cmd` vs `npm`)

## [1.0.7] - 2025-10-31

### Fixed
- **Issue #10**: Fixed SessionStart hook configuration that prevented memory sync from running
  - Removed invalid `args` property from hook configuration
  - Added `async: true` and `--background` flag to prevent blocking Claude startup
- **Issue #5**: Fixed summary generation failure during sync command
  - Resolved confusion between archived conversation IDs and active session IDs
  - Sync now properly generates summaries for archived conversations
- **Issue #9**: Fixed better-sqlite3 Node.js version compatibility issues
  - Added postinstall script to automatically rebuild native modules
  - Resolves NODE_MODULE_VERSION mismatch errors on Node.js v25+
- **Issue #8**: Fixed version mismatch between git tags and marketplace.json
  - Synchronized plugin version metadata with release tags

### Added
- Background sync mode with `--background` flag for non-blocking operation
- Automatic native module rebuilding for cross-Node.js version compatibility
- Enhanced CLI help documentation with background mode usage examples

### Changed
- SessionStart hook now uses `memory-bank sync --background` for instant startup
- Sync command forks to background process when `--background` flag is used
- Improved hook configuration follows Claude Code hook specification exactly
- Updated marketplace.json versions in both embedded and superpowers-marketplace locations

### Security
- Fixed potential process blocking during Claude Code startup
- Improved process detachment for background operations

## [1.0.6] - 2025-10-27

### Fixed
- **Issue #1**: Fixed Windows CLI execution failure by replacing bash scripts with cross-platform Node.js implementation
- **Issue #4**: Fixed sqlite-vec extension loading error on macOS ARM64 and Linux by adding `--external:sqlite-vec` to esbuild configuration
- Resolved "Loadable extension for sqlite-vec not found" error on affected platforms

### Added
- Cross-platform CLI support using Node.js instead of bash scripts
- Enhanced error handling with clear error messages and troubleshooting guidance
- Automatic dependency validation (npx, tsx) in CLI tools
- Proper symlink resolution for npm link and global installations

### Changed
- CLI entry points now use `.js` extension for universal compatibility
- Replaced `shell: true` spawn calls with direct spawn for improved security
- Updated build configuration to externalize sqlite-vec native module
- Improved process execution without shell interpretation to prevent command injection

### Security
- Removed shell dependencies from CLI execution
- Added input validation and protection against command injection vulnerabilities
- Safer process execution using direct spawn calls

## [1.0.5] - 2025-10-25

### Fixed
- MCP server wrapper now deletes package-lock.json before npm install to ensure platform-specific sqlite-vec packages are installed
- Resolves "Loadable extension for sqlite-vec not found" error on fresh plugin installs

### Changed
- Add package-lock.json to .gitignore to prevent cross-platform optional dependency issues
- Improve wrapper script to handle npm's platform-specific optional dependency installation behavior

## [1.0.4] - 2025-10-23

### Changed
- Strengthen agent and MCP tool descriptions to emphasize memory restoration
- Use empowering "this restores it" framing instead of deficit-focused language
- Make it crystal clear the tool provides cross-session memory and should be used before every task

## [1.0.3] - 2025-10-23

### Fixed
- MCP server now automatically installs npm dependencies on first startup via wrapper script
- Resolves "Cannot find module" errors for @modelcontextprotocol/sdk and native dependencies

### Added
- MCP server wrapper script (`cli/mcp-server-wrapper`) that auto-installs dependencies before starting
- esbuild bundling for MCP server to reduce dependency load time

### Changed
- MCP server now uses wrapper script instead of direct node execution
- Removed SessionStart ensure-dependencies hook (no longer needed)

### Removed
- `cli/ensure-dependencies` script (replaced by MCP server wrapper)

## [1.0.2] - 2025-10-23

### Fixed
- Pre-build and commit dist/ directory to avoid MCP server startup errors
- Remove dist/ from .gitignore to ensure built files are available after plugin install

### Changed
- Built JavaScript files now tracked in git for immediate plugin availability

## [1.0.1] - 2025-10-23

### Added
- Automatic dependency installation on plugin install via SessionStart hook
- `ensure-dependencies` script that checks and installs npm dependencies when needed

### Changed
- Plugin installation now automatically runs `npm install` if `node_modules` is missing
- Improved first-time plugin installation experience

### Fixed
- Plugin dependencies not being installed automatically after plugin installation

## [1.0.0] - 2025-10-14

### Added
- Initial release of memory-bank
- Semantic search for Claude Code conversations
- MCP server integration for Claude Code
- Automatic session-end indexing via plugin hooks
- Multi-concept AND search for finding conversations matching all terms
- Unified CLI with commands: sync, search, show, stats, index
- Support for excluding conversations from indexing via DO NOT INDEX marker
- Comprehensive metadata tracking (session ID, git branch, thinking level, etc.)
- Both vector (semantic) and text (exact match) search modes
- Conversation display with markdown and HTML output formats
- Database verification and repair tools
- Full test suite with 71 tests

### Features
- **Search Modes**: Vector search, text search, or combined
- **Automatic Indexing**: SessionStart hook runs sync automatically
- **Privacy**: Exclude sensitive conversations from search index
- **Offline**: Uses local Transformers.js for embeddings (no API calls)
- **Fast**: SQLite with sqlite-vec for efficient similarity search
- **Rich Metadata**: Tracks project, date, git branch, Claude version, and more

### Components
- Core TypeScript library for indexing and searching
- CLI tools for manual operations
- MCP server for Claude Code integration
- Automatic search agent that triggers on relevant queries
- SessionStart hook for dependency installation and sync
