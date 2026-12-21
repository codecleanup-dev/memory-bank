import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getIndexDir } from './paths.js';
/**
 * Observability log for the UserPromptSubmit context injection pipeline.
 *
 * The injection hook historically failed silently (stderr discarded, empty
 * output indistinguishable from "no relevant facts"), which let a broken
 * install go unnoticed for months. Every run now appends one JSONL line so
 * "injection never fires" becomes measurable instead of invisible.
 *
 * Logging is strictly best-effort: it must never throw or block injection.
 */
const MAX_LOG_BYTES = 5 * 1024 * 1024; // rotate at 5MB
function logFilePath(name) {
    const dir = path.join(getIndexDir(), 'logs');
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    return path.join(dir, name);
}
export function getInjectLogPath() {
    return logFilePath('inject-context.jsonl');
}
/** Rotate to `.old` (replacing any previous rotation) once the log passes 5MB. */
function rotateIfLarge(logPath) {
    try {
        const stat = fs.statSync(logPath);
        if (stat.size > MAX_LOG_BYTES) {
            fs.renameSync(logPath, `${logPath}.old`);
        }
    }
    catch {
        // No existing log — nothing to rotate.
    }
}
/**
 * Append one line to a file that must stay owner-only. The open refuses a
 * symlink (O_NOFOLLOW) and never waits (O_NONBLOCK: a FIFO with no reader
 * fails with ENXIO instead of hanging the prompt path; regular files ignore
 * the flag). The opened file must be a regular file with one link, and a
 * looser mode on a file that already existed is narrowed to 0600 before
 * writing. Anything else throws, so the caller writes nothing.
 *
 * Threat model: the checks stop a name planted BEFORE the open from pointing
 * the append at some other file (a symlink, or a hard link to e.g. a shell rc
 * file). A link made AFTER the open cannot redirect anything: the write goes
 * through this fd to the inode just checked, and a new hard link is only one
 * more name for that same 0600 inode. A process able to make that link runs as
 * the same user and can already read the file, so re-checking nlink after the
 * write would protect nothing.
 */
function appendPrivate(logPath, line) {
    const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
    const fd = fs.openSync(logPath, O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW | O_NONBLOCK, 0o600);
    try {
        const st = fs.fstatSync(fd);
        if (!st.isFile() || st.nlink !== 1)
            throw new Error('inject miss log is not a plain file');
        if ((st.mode & 0o077) !== 0)
            fs.fchmodSync(fd, 0o600);
        fs.writeSync(fd, line + '\n');
    }
    finally {
        fs.closeSync(fd);
    }
}
/**
 * Append a single JSONL entry to the injection log.
 * Rotates to `.old` (replacing any previous rotation) when the log exceeds 5MB.
 * Never throws.
 */
export function appendInjectLog(entry) {
    try {
        const logPath = getInjectLogPath();
        rotateIfLarge(logPath);
        fs.appendFileSync(logPath, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n');
    }
    catch {
        // Best-effort only: observability must not break injection.
    }
}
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
export const MISS_QUERY_CHARS = 200;
const MISS_SCAN_OVERLAP = 64;
const MISS_SCAN_PATTERNS = [
    /-----BEGIN (?:RSA |EC |OPENSSH |PGP |DSA )?PRIVATE KEY-----/,
    /\bgh[posru]_[A-Za-z0-9]{30,}\b/,
    /\bgithub_pat_[A-Za-z0-9_]{40,}\b/,
    /\bnpm_[A-Za-z0-9]{36}\b/,
    /\bsk-[A-Za-z0-9_-]{20,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
    /\bAIza[0-9A-Za-z_-]{35}\b/,
    /(?:[A-Za-z0-9]+[_-])*(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|master[_-]?key|private[_-]?key)(?:[_-][A-Za-z0-9]+)*["'`]?\s*[:=]\s*(?:["'`][^"'`\s]{12,}["'`]|[^\s"'`]{12,})/i,
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./, // JWT
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, // email
    /\b01[016789][-. ]?\d{3,4}[-. ]?\d{4}\b/, // KR mobile number
    /\b\d{6}-?[1-4]\d{6}\b/, // KR resident registration number
];
export function getInjectMissLogPath() {
    return logFilePath('inject-misses.jsonl');
}
/** Split a prompt into the stored text or a hash, per the scan above. */
export function screenMissQuery(prompt) {
    const collapsed = prompt.replace(/\s+/g, ' ').trim();
    const scanned = collapsed.slice(0, MISS_QUERY_CHARS + MISS_SCAN_OVERLAP);
    if (MISS_SCAN_PATTERNS.some((re) => re.test(scanned))) {
        return { redacted: true, query_sha256: crypto.createHash('sha256').update(prompt).digest('hex') };
    }
    return { query: collapsed.slice(0, MISS_QUERY_CHARS) };
}
/**
 * The capture needs O_NOFOLLOW to refuse a symlinked log without a
 * check-then-open race. Windows has no O_NOFOLLOW, so the capture stays off
 * there (fail closed) rather than follow a link with query text.
 */
export function missCaptureSupported(constants = fs.constants) {
    return typeof constants.O_NOFOLLOW === 'number';
}
/** Append one no-match capture line (file mode 0600). Never throws. */
export function appendInjectMiss(prompt, meta, env = process.env) {
    if (env.MEMORY_BANK_INJECT_MISS_CAPTURE === '0' || !missCaptureSupported())
        return;
    try {
        const entry = {
            ts: new Date().toISOString(),
            ...meta,
            prompt_len: prompt.length,
            ...screenMissQuery(prompt),
        };
        const logPath = getInjectMissLogPath();
        rotateIfLarge(logPath);
        appendPrivate(logPath, JSON.stringify(entry));
    }
    catch {
        // Best-effort only: the capture must not break injection.
    }
}
