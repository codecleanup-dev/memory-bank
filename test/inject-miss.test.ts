import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'path';
import os from 'os';
import fs from 'fs';

/**
 * W22-D1 no-match query capture. Fake secrets are assembled from pieces so
 * this file itself never carries a secret-shaped literal.
 */

const searchState: { candidates: Array<{ fact: Record<string, unknown>; distance: number }> } = { candidates: [] };

vi.mock('../src/embeddings.js', () => ({
  initEmbeddings: async () => {},
  generateEmbedding: async () => new Array(384).fill(0),
  queryBaseline: async () => 0.6,
}));
vi.mock('../src/search.js', () => ({ getSearchDb: () => ({}) }));
vi.mock('../src/fact-db.js', () => ({ searchSimilarFacts: () => searchState.candidates }));
vi.mock('../src/ontology-db.js', () => ({ getRelatedFacts: () => [] }));
vi.mock('../src/repeat-detector.js', () => ({ detectRepeat: async () => [], formatRepeatContext: () => '' }));

const originalEnv = { ...process.env };
const fakeToken = 'gh' + 'p_' + 'A1b2C3d4'.repeat(5);

function readJsonl(p: string): Array<Record<string, unknown>> {
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function fact(id: string) {
  return { id, fact: 'some fact ' + id, category: 'decision', created_at: '2026-12-01T00:00:00.000Z' };
}

describe('inject miss capture', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-bank-inject-miss-'));
    process.env.MEMORY_BANK_CONFIG_DIR = tmpDir;
    delete process.env.MEMORY_BANK_INJECT_MISS_CAPTURE;
    searchState.candidates = [];
  });

  afterEach(() => {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) delete process.env[key];
    });
    Object.assign(process.env, originalEnv);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('screenMissQuery', () => {
    it('keeps the first 200 whitespace-collapsed chars of a clean prompt', async () => {
      const { screenMissQuery } = await import('../src/inject-log.js');
      const r = screenMissQuery('  주간   채점표\n\n지시문을 읽고 ' + '가'.repeat(400));
      expect('query' in r).toBe(true);
      if ('query' in r) {
        expect(r.query.startsWith('주간 채점표 지시문을 읽고 ')).toBe(true);
        expect(r.query.length).toBe(200);
      }
    });

    it('stores only a sha256 when a token is in the prompt', async () => {
      const { screenMissQuery } = await import('../src/inject-log.js');
      const prompt = 'please use this token ' + fakeToken + ' for the push';
      const r = screenMissQuery(prompt);
      expect(r).toEqual({ redacted: true, query_sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
      expect(JSON.stringify(r)).not.toContain(fakeToken);
    });

    it.each([
      ['email', 'send the report to someone' + '@' + 'example.com please'],
      ['KR mobile number', '연락처는 010' + '-1234-' + '5678 입니다 확인해 주세요'],
      ['secret assignment', 'set api_key' + '=' + 'abcdefghijklmnop in the config'],
      ['private key block', '-----BEGIN ' + 'OPENSSH PRIVATE KEY----- pasted here'],
    ])('redacts a prompt carrying a %s', async (_name, prompt) => {
      const { screenMissQuery } = await import('../src/inject-log.js');
      expect(screenMissQuery(prompt)).toHaveProperty('redacted', true);
    });

    it('sees a token that starts inside the stored prefix but ends past it', async () => {
      const { screenMissQuery, MISS_QUERY_CHARS } = await import('../src/inject-log.js');
      const prompt = 'x'.repeat(MISS_QUERY_CHARS - 6) + ' ' + fakeToken;
      expect(screenMissQuery(prompt)).toHaveProperty('redacted', true);
    });

    it('keeps the text when the only token lies wholly past the scanned window', async () => {
      const { screenMissQuery } = await import('../src/inject-log.js');
      const prompt = '가 '.repeat(200) + fakeToken;
      const r = screenMissQuery(prompt);
      expect('query' in r).toBe(true);
      expect(JSON.stringify(r)).not.toContain(fakeToken);
    });
  });

  describe('appendInjectMiss', () => {
    it('writes to its own 0600 file, not to inject-context.jsonl', async () => {
      const { appendInjectMiss, getInjectMissLogPath, getInjectLogPath } = await import('../src/inject-log.js');
      appendInjectMiss('어제 정한 배포 순서가 뭐였는지 알려 주세요', { project: 'p', via: 'daemon', candidates: 3, top_margin: 0.012 });

      const rows = readJsonl(getInjectMissLogPath());
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ project: 'p', via: 'daemon', candidates: 3, top_margin: 0.012, query: '어제 정한 배포 순서가 뭐였는지 알려 주세요' });
      expect(rows[0].prompt_len).toBe('어제 정한 배포 순서가 뭐였는지 알려 주세요'.length);
      expect(rows[0].ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(fs.statSync(getInjectMissLogPath()).mode & 0o777).toBe(0o600);
      expect(fs.existsSync(getInjectLogPath())).toBe(false);
    });

    it('narrows a pre-existing 0644 log to 0600 before writing', async () => {
      const { appendInjectMiss, getInjectMissLogPath } = await import('../src/inject-log.js');
      const p = getInjectMissLogPath();
      fs.writeFileSync(p, '', { mode: 0o644 });
      fs.chmodSync(p, 0o644);
      appendInjectMiss('a prompt that is long enough', { candidates: 0, top_margin: null });
      expect(fs.statSync(p).mode & 0o777).toBe(0o600);
      expect(readJsonl(p)).toHaveLength(1);
    });

    it('refuses a symlinked log and leaves the link target untouched', async () => {
      const { appendInjectMiss, getInjectMissLogPath } = await import('../src/inject-log.js');
      const p = getInjectMissLogPath();
      const target = path.join(tmpDir, 'elsewhere.txt');
      fs.writeFileSync(target, 'original\n', { mode: 0o644 });
      fs.symlinkSync(target, p);
      expect(() => appendInjectMiss('a prompt that is long enough', { candidates: 0, top_margin: null })).not.toThrow();
      expect(fs.readFileSync(target, 'utf8')).toBe('original\n');
      expect(fs.statSync(target).mode & 0o777).toBe(0o644);
    });

    it('refuses a hard-linked log', async () => {
      const { appendInjectMiss, getInjectMissLogPath } = await import('../src/inject-log.js');
      const p = getInjectMissLogPath();
      const other = path.join(tmpDir, 'other-name.txt');
      fs.writeFileSync(other, 'original\n', { mode: 0o600 });
      fs.linkSync(other, p);
      appendInjectMiss('a prompt that is long enough', { candidates: 0, top_margin: null });
      expect(fs.readFileSync(other, 'utf8')).toBe('original\n');
    });

    it.skipIf(process.platform === 'win32')('returns at once when the log path is a FIFO with no reader', async () => {
      const { execFileSync } = await import('child_process');
      const { appendInjectMiss, getInjectMissLogPath } = await import('../src/inject-log.js');
      const p = getInjectMissLogPath();
      execFileSync('mkfifo', [p]);
      const t0 = Date.now();
      expect(() => appendInjectMiss('a prompt that is long enough', { candidates: 0, top_margin: null })).not.toThrow();
      expect(Date.now() - t0).toBeLessThan(1000);
      expect(fs.lstatSync(p).isFIFO()).toBe(true);
    });

    it('is supported only where O_NOFOLLOW exists (Windows stays off)', async () => {
      const { missCaptureSupported } = await import('../src/inject-log.js');
      expect(missCaptureSupported({})).toBe(false);
      expect(missCaptureSupported({ O_NOFOLLOW: 0x100 })).toBe(true);
      expect(missCaptureSupported()).toBe(process.platform !== 'win32');
    });

    it('MEMORY_BANK_INJECT_MISS_CAPTURE=0 turns the capture off', async () => {
      const { appendInjectMiss, getInjectMissLogPath } = await import('../src/inject-log.js');
      appendInjectMiss('a prompt that is long enough', { candidates: 0, top_margin: null }, { MEMORY_BANK_INJECT_MISS_CAPTURE: '0' });
      expect(fs.existsSync(getInjectMissLogPath())).toBe(false);
    });

    it('never throws when the log directory is not writable', async () => {
      const { appendInjectMiss } = await import('../src/inject-log.js');
      const blocker = path.join(tmpDir, 'blocker');
      fs.writeFileSync(blocker, 'file');
      process.env.MEMORY_BANK_CONFIG_DIR = path.join(blocker, 'nested');
      expect(() => appendInjectMiss('a prompt that is long enough', { candidates: 0, top_margin: null })).not.toThrow();
    });
  });

  describe('topMargin', () => {
    it('is the best similarity minus the baseline, 3dp', async () => {
      const { topMargin } = await import('../src/inject-core.js');
      // distance 1 → sim 0.5, distance 0.8 → sim 0.68
      expect(topMargin([{ distance: 1 }, { distance: 0.8 }], 0.6)).toBe(0.08);
      expect(topMargin([{ distance: Math.SQRT2 }], 0.1)).toBe(-0.1);
    });

    it('is null when no candidate came back', async () => {
      const { topMargin } = await import('../src/inject-core.js');
      expect(topMargin([], 0.6)).toBeNull();
    });
  });

  describe('computeInjectContextDeferred no-match branch', () => {
    const prompt = '지난주에 정한 릴리스 순서를 다시 알려 주세요';

    it('logs the no-match status and captures the query with its margin', async () => {
      const { computeInjectContextDeferred } = await import('../src/inject-core.js');
      const { getInjectLogPath, getInjectMissLogPath } = await import('../src/inject-log.js');
      // baseline 0.6: sims 0.5 and 0.62 → margins -0.1 and +0.02, both under 0.045
      searchState.candidates = [
        { fact: fact('a'), distance: 1 },
        { fact: fact('b'), distance: Math.sqrt(0.76) },
      ];
      const r = await computeInjectContextDeferred(prompt, 'proj', 'daemon', 'session-1');
      expect(r.block).toBe('');

      expect(readJsonl(getInjectLogPath()).map((e) => e.status)).toEqual(['no-match']);
      const misses = readJsonl(getInjectMissLogPath());
      expect(misses).toHaveLength(1);
      expect(misses[0]).toMatchObject({ project: 'proj', via: 'daemon', candidates: 2, top_margin: 0.02, query: prompt });
    });

    it('records top_margin null when nothing came back', async () => {
      const { computeInjectContextDeferred } = await import('../src/inject-core.js');
      const { getInjectMissLogPath } = await import('../src/inject-log.js');
      await computeInjectContextDeferred(prompt, 'proj', 'fallback');
      const misses = readJsonl(getInjectMissLogPath());
      expect(misses).toHaveLength(1);
      expect(misses[0]).toMatchObject({ via: 'fallback', candidates: 0, top_margin: null });
    });

    it('captures nothing when a fact clears the gate', async () => {
      const { computeInjectContextDeferred } = await import('../src/inject-core.js');
      const { getInjectLogPath, getInjectMissLogPath } = await import('../src/inject-log.js');
      searchState.candidates = [{ fact: fact('hit'), distance: 0 }]; // sim 1.0
      const r = await computeInjectContextDeferred(prompt, 'proj', 'daemon');
      expect(r.block).toContain('some fact hit');
      expect(readJsonl(getInjectLogPath()).map((e) => e.status)).toEqual(['injected']);
      expect(fs.existsSync(getInjectMissLogPath())).toBe(false);
    });

    it('captures nothing for a prompt too short to search', async () => {
      const { computeInjectContextDeferred } = await import('../src/inject-core.js');
      const { getInjectMissLogPath } = await import('../src/inject-log.js');
      await computeInjectContextDeferred('short', 'proj', 'daemon');
      expect(fs.existsSync(getInjectMissLogPath())).toBe(false);
    });
  });
});
