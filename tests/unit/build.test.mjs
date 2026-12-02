import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseArgs } from '../../scripts/build.mjs';

describe('build', () => {
  it('writes dist/index.html with the commit it was built from', () => {
    const out = mkdtempSync(join(tmpdir(), 'rq-build-'));
    const run = spawnSync('node', ['scripts/build.mjs', '--out', out], {
      env: { ...process.env, GITHUB_SHA: 'abc123' },
      timeout: 20000,
      encoding: 'utf8',
    });
    expect(run.status, run.stderr).toBe(0);
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    expect(html).toContain('<meta name="build" content="abc123">');
    expect(html).not.toContain('__BUILD_SHA__');
    expect(existsSync(join(out, '.nojekyll'))).toBe(true);
  });

  it('takes --quotes and --out paths, and rejects anything else', () => {
    const args = parseArgs(['--quotes', 'test/q.json', '--out', 'x']);
    expect(args.quotes.endsWith('test/q.json')).toBe(true);
    expect(args.out.endsWith('/x')).toBe(true);
    expect(() => parseArgs(['--quotes'])).toThrow('--quotes needs a path');
    expect(() => parseArgs(['--nope'])).toThrow('Unknown option');
  });
});
