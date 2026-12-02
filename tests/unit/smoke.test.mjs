// Unit tests for the live smoke test's logic (scripts/smoke.mjs; docs/TDD.md, Test plan "Live site
// works", Decision 18). The browser part runs in tests/browser/smoke.spec.mjs.
import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { formatDuration, isOtherSite, liveLines, parseArgs, readBuildTag, sameCommit, waitForBuild } from '../../scripts/smoke.mjs';

const SHA = 'd37cbf8a1b2c3d4e5f60718293a4b5c6d7e8f901';
const MINUTE = 60 * 1000;

describe('parseArgs', () => {
  test('takes a url and a sha, waits 30 minutes by default', () => {
    const args = parseArgs(['https://example.github.io/app/', SHA]);
    expect(args.url).toBe('https://example.github.io/app/');
    expect(args.sha).toBe(SHA);
    expect(args.waitMs).toBe(30 * MINUTE);
    expect(args.mergedAt).toBeNull();
  });

  test('reads --merged-at, --wait-seconds and --interval-seconds', () => {
    const args = parseArgs(['http://127.0.0.1:4173/', 'abc1234', '--merged-at', '2026-12-02T10:00:00Z', '--wait-seconds', '5', '--interval-seconds', '0.5']);
    expect(args.mergedAt).toBe(Date.parse('2026-12-02T10:00:00Z'));
    expect(args.waitMs).toBe(5000);
    expect(args.intervalMs).toBe(500);
  });

  test('an empty --merged-at (no timestamp in the event) is ignored', () => {
    expect(parseArgs(['http://127.0.0.1/', SHA, '--merged-at', '']).mergedAt).toBeNull();
  });

  test.each([
    [[]],
    [['https://example.com/']],
    [['not a url', SHA]],
    [['ftp://example.com/', SHA]],
    [['https://example.com/', 'xyz']],
    [['https://example.com/', 'abc12']],
    [['https://example.com/', SHA, '--wait-seconds', '-1']],
    [['https://example.com/', SHA, '--wait-seconds']],
    [['https://example.com/', SHA, '--interval-seconds', '0']],
    [['https://example.com/', SHA, '--merged-at', 'yesterday']],
    [['https://example.com/', SHA, '--bogus']],
    [['https://example.com/', SHA, 'extra']],
  ])('rejects %j', (argv) => {
    expect(() => parseArgs(argv)).toThrow();
  });
});

describe('readBuildTag', () => {
  test('reads the build meta tag from the page', () => {
    expect(readBuildTag(`<head><meta charset="utf-8">\n<meta name="build" content="${SHA}">`)).toBe(SHA);
  });

  test('attribute order, quotes and case do not matter', () => {
    expect(readBuildTag(`<META content='${SHA}' NAME='build' />`)).toBe(SHA);
  });

  test('other meta tags are not the build tag', () => {
    expect(readBuildTag('<meta name="description" content="abc1234"><meta property="og:title" content="build">')).toBeNull();
  });

  test('no tag, or HTML that is not a page, gives null', () => {
    expect(readBuildTag('')).toBeNull();
    expect(readBuildTag('not found')).toBeNull();
  });
});

describe('sameCommit', () => {
  test('the full sha, or a 7+ character prefix of it, matches in either direction, any case', () => {
    expect(sameCommit(SHA, SHA)).toBe(true);
    expect(sameCommit(SHA.toUpperCase(), SHA)).toBe(true);
    expect(sameCommit(SHA, SHA.slice(0, 7))).toBe(true);
    expect(sameCommit(SHA.slice(0, 12), SHA)).toBe(true);
  });

  test('another commit, a short prefix, an empty or missing tag does not match', () => {
    expect(sameCommit('1ed20c7aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', SHA)).toBe(false);
    expect(sameCommit(SHA.slice(0, 6), SHA)).toBe(false);
    expect(sameCommit('', SHA)).toBe(false);
    expect(sameCommit(null, SHA)).toBe(false);
    expect(sameCommit('local', SHA)).toBe(false);
    expect(sameCommit('__BUILD_SHA__', SHA)).toBe(false);
  });

  test('property: matches exactly when one is a prefix of the other and the shorter has 7+ characters', () => {
    const hex = fc.string({ unit: fc.constantFrom(...'0123456789abcdef'), minLength: 0, maxLength: 40 });
    fc.assert(fc.property(hex, hex, (a, b) => {
      const [short, long] = a.length <= b.length ? [a, b] : [b, a];
      const oracle = short.length >= 7 && long.slice(0, short.length) === short;
      expect(sameCommit(a, b)).toBe(oracle);
    }));
  });
});

describe('isOtherSite', () => {
  const page = 'https://hornof.github.io/random-quote/';

  test('the page itself and other paths on its origin are not another site', () => {
    expect(isOtherSite(page, page)).toBe(false);
    expect(isOtherSite('https://hornof.github.io/random-quote/?smoke=1', page)).toBe(false);
    expect(isOtherSite('https://hornof.github.io/favicon.ico', page)).toBe(false);
  });

  test('another host, scheme or port is another site', () => {
    expect(isOtherSite('https://fonts.googleapis.com/css2?family=X', page)).toBe(true);
    expect(isOtherSite('https://github.io/', page)).toBe(true);
    expect(isOtherSite('https://evil.hornof.github.io/', page)).toBe(true);
    expect(isOtherSite('http://hornof.github.io/random-quote/', page)).toBe(true);
    expect(isOtherSite('https://hornof.github.io:8443/', page)).toBe(true);
  });

  test('data: and blob: URLs load nothing from a network', () => {
    expect(isOtherSite('data:,', page)).toBe(false);
    expect(isOtherSite('blob:https://hornof.github.io/1234', page)).toBe(false);
  });
});

describe('formatDuration', () => {
  test.each([
    [0, '0 s'],
    [42_400, '42 s'],
    [60_000, '1 min 0 s'],
    [7 * MINUTE + 5_000, '7 min 5 s'],
    [30 * MINUTE, '30 min 0 s'],
  ])('%i ms is %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe('liveLines (review Fix 1: live at the first load is an upper bound)', () => {
  test('live at the first load: an upper bound from the merge, never "Live after 0 s"', () => {
    const lines = liveLines({ tries: 1, waitedMs: 400, sinceMergeMs: 3 * MINUTE + 12_000 });
    expect(lines).toEqual(['Already live at the first load: at most 3 min 12 s after the merge']);
  });

  test('live at the first load with no merge time says nothing was measured', () => {
    const lines = liveLines({ tries: 1, waitedMs: 400, sinceMergeMs: null });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Already live at the first load/);
    expect(lines[0]).toMatch(/not measured/);
  });

  test('live at the first load past 10 minutes: the note does not claim the deploy was slow', () => {
    const lines = liveLines({ tries: 1, waitedMs: 400, sinceMergeMs: 12 * MINUTE });
    expect(lines[0]).toBe('Already live at the first load: at most 12 min 0 s after the merge');
    expect(lines[1]).toMatch(/^Note: the check started more than the usual 10 min 0 s after the merge/);
    expect(lines[1]).toMatch(/can't tell whether the deploy was slower/);
    expect(lines[1]).not.toMatch(/^Note: slower than/);
  });

  test('live after waiting: the measured time, and the time from the merge', () => {
    expect(liveLines({ tries: 5, waitedMs: 95_000, sinceMergeMs: 4 * MINUTE })).toEqual(['Live after 1 min 35 s (5 loads); 4 min 0 s after the merge']);
    expect(liveLines({ tries: 2, waitedMs: 15_000, sinceMergeMs: null })).toEqual(['Live after 15 s (2 loads)']);
  });

  test('live after waiting past 10 minutes from the merge: slower than usual, not a failure', () => {
    const lines = liveLines({ tries: 40, waitedMs: 11 * MINUTE, sinceMergeMs: 12 * MINUTE });
    expect(lines[1]).toBe('Note: slower than the usual 10 min 0 s (PRD section 10). Not a failure (Decision 18).');
  });

  test('exactly 10 minutes is not past the usual time', () => {
    expect(liveLines({ tries: 1, waitedMs: 0, sinceMergeMs: 10 * MINUTE })).toHaveLength(1);
    expect(liveLines({ tries: 3, waitedMs: 0, sinceMergeMs: 10 * MINUTE })).toHaveLength(1);
  });
});

// A fake clock: sleep moves time forward, and each fetch takes `fetchMs`.
function fakeClock() {
  let t = 1_000_000;
  return {
    now: () => t,
    sleep: async (ms) => { t += ms; },
    advance: (ms) => { t += ms; },
  };
}

describe('waitForBuild (Decision 18)', () => {
  test('returns at once when the page already shows the commit', async () => {
    const clock = fakeClock();
    const result = await waitForBuild({ fetchTag: async () => SHA, sha: SHA, waitMs: 30 * MINUTE, intervalMs: 15_000, ...clock });
    expect(result).toMatchObject({ live: true, tries: 1, elapsedMs: 0 });
  });

  test('keeps reloading past 10 minutes; a slow deploy is not a failure', async () => {
    const clock = fakeClock();
    const start = clock.now();
    const fetchTag = async () => (clock.now() - start >= 25 * MINUTE ? SHA : 'old0000');
    const result = await waitForBuild({ fetchTag, sha: SHA, waitMs: 30 * MINUTE, intervalMs: 15_000, ...clock });
    expect(result.live).toBe(true);
    expect(result.elapsedMs).toBe(25 * MINUTE);
  });

  test('fails when the commit never shows, only after the full wait, with the last tag seen', async () => {
    const clock = fakeClock();
    const start = clock.now();
    const result = await waitForBuild({ fetchTag: async () => 'old0000', sha: SHA, waitMs: 30 * MINUTE, intervalMs: 15_000, ...clock });
    expect(result.live).toBe(false);
    expect(result.lastTag).toBe('old0000');
    expect(clock.now() - start).toBe(30 * MINUTE);
    expect(result.elapsedMs).toBe(30 * MINUTE);
  });

  test('a failed or timed-out fetch is a "not yet", not a failure', async () => {
    const clock = fakeClock();
    let calls = 0;
    const fetchTag = async () => {
      calls += 1;
      if (calls < 4) throw new Error('fetch timed out');
      return SHA;
    };
    const result = await waitForBuild({ fetchTag, sha: SHA, waitMs: 30 * MINUTE, intervalMs: 15_000, ...clock });
    expect(result).toMatchObject({ live: true, tries: 4, elapsedMs: 45_000 });
  });

  test('reports the last error when every fetch failed', async () => {
    const clock = fakeClock();
    const result = await waitForBuild({ fetchTag: async () => { throw new Error('HTTP 404'); }, sha: SHA, waitMs: MINUTE, intervalMs: 15_000, ...clock });
    expect(result.live).toBe(false);
    expect(result.lastError).toMatch(/HTTP 404/);
  });

  test('calls onTry for each reload, for the log', async () => {
    const clock = fakeClock();
    const seen = [];
    await waitForBuild({ fetchTag: async () => 'old0000', sha: SHA, waitMs: MINUTE, intervalMs: 15_000, onTry: (t) => seen.push(t.tries), ...clock });
    expect(seen).toEqual([1, 2, 3, 4, 5]);
  });

  // Independent oracle: simulate the schedule on paper. Tries happen at 0, i, 2i, ... and one last
  // try exactly at the deadline (each fetch takes fetchMs, which also counts). The result is live at
  // the first try that sees the commit, and never fails before the deadline.
  test('property: live at the first try that sees the commit; never fails early; never overruns', async () => {
    await fc.assert(fc.asyncProperty(
      fc.integer({ min: 1, max: 40 }),           // wait, in units
      fc.integer({ min: 1, max: 10 }),           // interval, in units
      fc.integer({ min: 0, max: 3 }),            // time one fetch takes, in units
      fc.option(fc.integer({ min: 1, max: 60 })), // the try that first sees the commit (null: never)
      async (waitUnits, intervalUnits, fetchUnits, showsAt) => {
        const unit = 1000;
        const waitMs = waitUnits * unit;
        const intervalMs = intervalUnits * unit;
        const clock = fakeClock();
        const start = clock.now();
        let tries = 0;
        const tryTimes = [];
        const fetchTag = async () => {
          tries += 1;
          tryTimes.push(clock.now() - start);
          clock.advance(fetchUnits * unit);
          return showsAt !== null && tries >= showsAt ? SHA : 'old0000';
        };
        const result = await waitForBuild({ fetchTag, sha: SHA, waitMs, intervalMs, ...clock });

        // Oracle: the try times the schedule allows.
        const expected = [];
        let t = 0;
        for (;;) {
          expected.push(t);
          const after = t + fetchUnits * unit;
          if (showsAt !== null && expected.length >= showsAt) break;
          if (after >= waitMs) break;
          t = after + Math.min(intervalMs, waitMs - after);
        }
        expect(tryTimes).toEqual(expected);
        const live = showsAt !== null && expected.length >= showsAt;
        expect(result.live).toBe(live);
        expect(result.tries).toBe(expected.length);
        if (!live) {
          // Never gives up before the full wait...
          expect(result.elapsedMs).toBeGreaterThanOrEqual(waitMs);
        }
        // ...and never sleeps past it: the only overrun is the last fetch itself.
        expect(clock.now() - start).toBeLessThanOrEqual(waitMs + fetchUnits * unit);
      },
    ), { numRuns: 300 });
  });
});
