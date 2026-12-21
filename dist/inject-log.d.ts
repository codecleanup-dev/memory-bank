export interface InjectLogEntry {
    ts: string;
    /** 'deduped': 후보 전부가 이 세션에서 이미 주입됨 → 재주입 0 (토큰 절약 관측용). */
    status: 'injected' | 'no-match' | 'skipped' | 'error' | 'deduped';
    project?: string;
    prompt_len?: number;
    candidates?: number;
    injected?: number;
    /** 세션 원장 dedup 으로 걸러진 fact 수 — 절감량이 로그로 상시 측정된다. */
    deduped?: number;
    /** 실제 주입된 블록 크기(자) — 토큰 비용 관측용 (~chars/3 tok). */
    chars?: number;
    duration_ms?: number;
    error?: string;
    /** Which execution path served this injection: warm MCP-server daemon or cold fallback. */
    via?: 'daemon' | 'fallback';
    /** E2 telemetry: per-injected-fact surprise (2dp; null = unmeasured row). */
    surprise?: Array<number | null>;
    /** E2: set only when the surprise ranking weight is active (>0). */
    surprise_w?: number;
    /** [fork v0-3] 유산 컷오프(heritageCutoff)로 검색 단계에서 건너뛴 fact 수. 0 이면 필드 생략. */
    heritage_excluded?: number;
}
export declare function getInjectLogPath(): string;
/**
 * Append a single JSONL entry to the injection log.
 * Rotates to `.old` (replacing any previous rotation) when the log exceeds 5MB.
 * Never throws.
 */
export declare function appendInjectLog(entry: Omit<InjectLogEntry, 'ts'>): void;
/**
 * No-match query capture (W22-D1, 2026-12-21).
 *
 * inject-context.jsonl counts no-match prompts but never says WHICH prompts
 * missed, so the misses cannot be studied (AKM C3: zero-result and low-score
 * queries). Only the no-match branch knows the candidates, the similarities
 * and the query baseline, so the capture lives there and writes a separate
 * file: the query text stays out of the shared observability log.
 *
 * The stored text is the first 200 chars of the whitespace-collapsed prompt.
 * Before storing, the first 264 collapsed chars are scanned (the 64-char
 * overlap means a token that starts inside the stored prefix is seen whole)
 * for secret shapes and personal data. Any hit stores only sha256 + length.
 * The secret shapes mirror keystone-hub memory-bank-egress-scan.mjs.
 * MEMORY_BANK_INJECT_MISS_CAPTURE=0 turns the capture off.
 */
export declare const MISS_QUERY_CHARS = 200;
export interface InjectMissEntry {
    ts: string;
    project?: string;
    via?: 'daemon' | 'fallback';
    prompt_len: number;
    /** top-K candidates before the baseline gate (0 = nothing came back). */
    candidates: number;
    /** best candidate similarity minus the query baseline, 3dp; null when there was no candidate. */
    top_margin: number | null;
    /** first 200 collapsed chars — present only when the scan found nothing. */
    query?: string;
    /** present (with query_sha256) instead of `query` when the scan hit. */
    redacted?: true;
    query_sha256?: string;
}
export declare function getInjectMissLogPath(): string;
/** Split a prompt into the stored text or a hash, per the scan above. */
export declare function screenMissQuery(prompt: string): {
    query: string;
} | {
    redacted: true;
    query_sha256: string;
};
/**
 * The capture needs O_NOFOLLOW to refuse a symlinked log without a
 * check-then-open race. Windows has no O_NOFOLLOW, so the capture stays off
 * there (fail closed) rather than follow a link with query text.
 */
export declare function missCaptureSupported(constants?: {
    O_NOFOLLOW?: number;
}): boolean;
/** Append one no-match capture line (file mode 0600). Never throws. */
export declare function appendInjectMiss(prompt: string, meta: Omit<InjectMissEntry, 'ts' | 'prompt_len' | 'query' | 'redacted' | 'query_sha256'>, env?: NodeJS.ProcessEnv): void;
