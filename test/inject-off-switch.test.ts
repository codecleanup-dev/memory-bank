import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, chmodSync, rmSync, existsSync, copyFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(__dirname, '..', 'hooks', 'inject-context.sh');

// The UserPromptSubmit hook is the only place every Claude prompt passes before
// memory is injected. A caller that must keep personal memory out of a session
// (an offline replay that scores a skill, the nested `claude -p` that writes a
// handoff summary) has no other handle: it does not pick the session's plugins.
// The switch is MEMORY_BANK_INJECT=0 in the environment of that session.
//
// The real hook is copied into a throwaway plugin root next to a stub
// cli/node-pin.sh, so the test sees whether the hook reached the injector at all.
// POSIX-only: the hook and the stub are shell scripts.
describe.skipIf(process.platform === 'win32')('hooks/inject-context.sh off switch', () => {
  let root: string;
  let calls: string;
  let configDir: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'mb-inject-off-'));
    calls = path.join(root, 'calls.log');
    configDir = path.join(root, 'config');
    mkdirSync(path.join(root, 'hooks'), { recursive: true });
    mkdirSync(path.join(root, 'cli'), { recursive: true });
    mkdirSync(path.join(root, 'scripts'), { recursive: true });
    copyFileSync(HOOK, path.join(root, 'hooks', 'inject-context.sh'));
    writeFileSync(path.join(root, 'scripts', 'inject-context.js'), '// stub\n');
    // Stands in for the injector: records the call, echoes what a real run would inject.
    writeFileSync(
      path.join(root, 'cli', 'node-pin.sh'),
      `#!/bin/sh\nprintf 'CALLED %s\\n' "$1" >> "$MB_TEST_CALLS"\nprintf 'INJECTED-BLOCK\\n'\nexit 0\n`,
    );
    chmodSync(path.join(root, 'cli', 'node-pin.sh'), 0o755);
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function run(inject: string | undefined) {
    const env: NodeJS.ProcessEnv = { ...process.env, MB_TEST_CALLS: calls, MEMORY_BANK_CONFIG_DIR: configDir };
    delete env.MEMORY_BANK_INJECT;
    if (inject !== undefined) env.MEMORY_BANK_INJECT = inject;
    return spawnSync('bash', [path.join(root, 'hooks', 'inject-context.sh')], {
      env,
      input: JSON.stringify({ session_id: 's', cwd: root, prompt: 'where is the deploy script' }),
      encoding: 'utf8',
      timeout: 10_000,
    });
  }

  it('injects when the variable is unset', () => {
    const result = run(undefined);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('INJECTED-BLOCK');
    expect(readFileSync(calls, 'utf8')).toContain('scripts/inject-context.js');
  });

  it('leaves before the injector, with no output and no log directory, when the variable is 0', () => {
    const result = run('0');
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('');
    expect(existsSync(calls)).toBe(false);
    // Nothing is written for a switched-off prompt, not even the error-log directory.
    expect(existsSync(configDir)).toBe(false);
  });

  it('treats only the exact value 0 as off', () => {
    for (const value of ['1', '', 'off', 'false', 'no', '00', ' 0']) {
      if (existsSync(calls)) rmSync(calls);
      const result = run(value);
      expect(result.status, `value ${JSON.stringify(value)}: ${result.stderr}`).toBe(0);
      expect(result.stdout, `value ${JSON.stringify(value)}`).toContain('INJECTED-BLOCK');
      expect(existsSync(calls), `value ${JSON.stringify(value)}`).toBe(true);
    }
  });
});
