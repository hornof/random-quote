// Live smoke test (docs/TDD.md, Test plan "Live site works"; Decision 18).
// Usage: npm run smoke -- <url> <sha> [--merged-at <ISO time>] [--wait-seconds <n>] [--interval-seconds <n>]
//
// 1. Reloads <url> until its <meta name="build"> shows <sha>, for up to 30 minutes (--wait-seconds).
//    It logs how long that took, and from the merge too when --merged-at is given. A slow deploy is
//    not a failure; only a commit that never shows is.
// 2. Opens the page in Chromium and checks that a quote shows, that "Another quote" changes it, and
//    that the page asks no other site for anything.
// Exits 0 when everything passes and 1 otherwise. Every network wait has a time limit, and a
// watchdog stops the whole run if something still hangs.
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MINUTE = 60 * 1000;
const DEFAULT_WAIT_MS = 30 * MINUTE;
const DEFAULT_INTERVAL_MS = 15 * 1000;
// One page fetch while waiting: at most this long, and never past the end of the wait (but at least
// MIN_FETCH_MS, so the last try can still answer).
const FETCH_LIMIT_MS = 20 * 1000;
const MIN_FETCH_MS = 1000;
// PRD section 10: a merged change is usually live within 10 minutes. Past that the log says so.
const USUAL_MS = 10 * MINUTE;
const BROWSER_LAUNCH_MS = 60 * 1000;
const PAGE_LOAD_MS = 30 * 1000;
const ACTION_MS = 10 * 1000;
const CLICKS = 5;
// The watchdog: the wait, plus this much for the browser checks.
const WATCHDOG_EXTRA_MS = 5 * MINUTE;

const USAGE = 'Usage: npm run smoke -- <url> <sha> [--merged-at <ISO time>] [--wait-seconds <n>] [--interval-seconds <n>]';

export function parseArgs(argv) {
  const positional = [];
  const args = { waitMs: DEFAULT_WAIT_MS, intervalMs: DEFAULT_INTERVAL_MS, mergedAt: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
      const value = argv[i + 1];
      i += 1;
      if (arg === '--merged-at') {
        // GitHub leaves the event's timestamp empty for some pushes; then there is no merge time.
        if (value === '') continue;
        const t = Date.parse(value);
        if (Number.isNaN(t)) throw new Error(`--merged-at is not a time: ${value}`);
        args.mergedAt = t;
      } else if (arg === '--wait-seconds' || arg === '--interval-seconds') {
        const seconds = Number(value);
        if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`${arg} must be a number above 0`);
        args[arg === '--wait-seconds' ? 'waitMs' : 'intervalMs'] = seconds * 1000;
      } else {
        throw new Error(`Unknown option: ${arg}`);
      }
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 2) throw new Error('needs a url and a sha');
  const [url, sha] = positional;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`not a url: ${url}`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error(`not a web address: ${url}`);
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) throw new Error(`not a commit sha (7 to 40 hex characters): ${sha}`);
  return { ...args, url, sha };
}

// The content of <meta name="build" content="...">, or null.
export function readBuildTag(html) {
  for (const [tag] of String(html).matchAll(/<meta\b[^>]*>/gi)) {
    const attr = (name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
    const name = attr('name');
    if (!name || (name[1] ?? name[2] ?? name[3]).toLowerCase() !== 'build') continue;
    const content = attr('content');
    return content ? (content[1] ?? content[2] ?? content[3]) : null;
  }
  return null;
}

// True when the two name the same commit: one is a prefix of the other, and the shorter has at
// least 7 characters (the short sha git and GitHub show).
export function sameCommit(tag, sha) {
  if (typeof tag !== 'string' || typeof sha !== 'string') return false;
  const a = tag.trim().toLowerCase();
  const b = sha.trim().toLowerCase();
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 7 && long.startsWith(short);
}

// True when loading `requestUrl` would ask a site other than the page's own (another scheme, host
// or port). data: and blob: URLs fetch nothing from a network.
export function isOtherSite(requestUrl, pageUrl) {
  const req = new URL(requestUrl);
  if (req.protocol === 'data:' || req.protocol === 'blob:') return false;
  return req.origin !== new URL(pageUrl).origin;
}

export function formatDuration(ms) {
  const total = Math.round(ms / 1000);
  const min = Math.floor(total / 60);
  const s = total % 60;
  return min > 0 ? `${min} min ${s} s` : `${s} s`;
}

// The log lines once the commit shows. When the first load already shows it (the usual case in CI,
// where installing Chromium comes first), nothing was timed: the time since the merge is only an
// upper bound on the time to go live, and the lines say so.
export function liveLines({ tries, waitedMs, sinceMergeMs }) {
  const lines = [];
  const slow = sinceMergeMs !== null && sinceMergeMs > USUAL_MS;
  if (tries === 1) {
    lines.push(sinceMergeMs === null
      ? 'Already live at the first load (time to go live not measured; pass --merged-at for an upper bound)'
      : `Already live at the first load: at most ${formatDuration(sinceMergeMs)} after the merge`);
    if (slow) lines.push(`Note: the check started more than the usual ${formatDuration(USUAL_MS)} after the merge (PRD section 10), so it can't tell whether the deploy was slower than usual. Not a failure (Decision 18).`);
  } else {
    lines.push(`Live after ${formatDuration(waitedMs)} (${tries} loads)${sinceMergeMs === null ? '' : `; ${formatDuration(sinceMergeMs)} after the merge`}`);
    if (slow) lines.push(`Note: slower than the usual ${formatDuration(USUAL_MS)} (PRD section 10). Not a failure (Decision 18).`);
  }
  return lines;
}

// Reloads until fetchTag() returns `sha`, for up to waitMs. A failed fetch counts as "not yet".
// Returns { live, tries, elapsedMs, lastTag, lastError }. Time comes from `now` and `sleep`, so the
// tests can use a fake clock.
export async function waitForBuild({ fetchTag, sha, waitMs, intervalMs, now = Date.now, sleep = defaultSleep, onTry }) {
  const start = now();
  let tries = 0;
  let lastTag = null;
  let lastError = null;
  for (;;) {
    tries += 1;
    const before = now() - start;
    let seen = false;
    try {
      lastTag = await fetchTag({ timeoutMs: Math.max(MIN_FETCH_MS, Math.min(FETCH_LIMIT_MS, waitMs - before)) });
      lastError = null;
      seen = sameCommit(lastTag, sha);
    } catch (err) {
      lastError = err?.message ?? String(err);
    }
    const elapsedMs = now() - start;
    onTry?.({ tries, elapsedMs, tag: lastTag, error: lastError });
    if (seen) return { live: true, tries, elapsedMs, lastTag, lastError };
    if (elapsedMs >= waitMs) return { live: false, tries, elapsedMs, lastTag, lastError };
    await sleep(Math.min(intervalMs, waitMs - elapsedMs));
  }
}

function defaultSleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

// The url with a query parameter no cache has seen, so each load gets the current version.
function fresh(url) {
  const u = new URL(url);
  u.searchParams.set('smoke', String(Date.now()));
  return u.href;
}

async function fetchTagFrom(url, timeoutMs) {
  const signal = AbortSignal.timeout(timeoutMs);
  const res = await fetch(fresh(url), { cache: 'no-store', headers: { 'cache-control': 'no-cache' }, signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return readBuildTag(await res.text());
}

// Opens the page and checks it works. Returns { problems, passed }: lines for the log.
export async function checkPage(browser, url, sha) {
  const problems = [];
  const passed = [];
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_MS);
    const outside = [];
    page.on('request', (req) => {
      if (isOtherSite(req.url(), url)) outside.push(req.url());
    });

    const response = await page.goto(fresh(url), { waitUntil: 'load', timeout: PAGE_LOAD_MS });
    if (!response?.ok()) problems.push(`the page answered HTTP ${response?.status() ?? 'nothing'}`);
    const tag = await page.locator('meta[name="build"]').getAttribute('content').catch(() => null);
    if (!sameCommit(tag, sha)) problems.push(`the browser got build ${tag}, not ${sha}`);

    const read = async () => ({
      text: ((await page.locator('blockquote').first().textContent().catch(() => '')) ?? '').trim(),
      author: ((await page.locator('figcaption').first().textContent().catch(() => '')) ?? '').trim(),
    });
    let shown = await read();
    if (!shown.text || !shown.author) {
      problems.push('no quote shows on the page');
    } else {
      passed.push(`a quote shows: "${shown.text}" (${shown.author})`);
      const button = page.getByRole('button', { name: 'Another quote' });
      if ((await button.count()) === 0) {
        problems.push('no "Another quote" button');
      } else {
        let changed = 0;
        for (let i = 1; i <= CLICKS; i += 1) {
          await button.click();
          const next = await read();
          if (!next.text || next.text === shown.text) {
            problems.push(`the button did not change the quote (click ${i})`);
            break;
          }
          shown = next;
          changed += 1;
        }
        if (changed === CLICKS) passed.push(`the button changes the quote (${CLICKS} clicks, a new quote each time)`);
      }
    }

    // Give anything the page or the clicks started a moment to go out.
    await page.waitForLoadState('networkidle', { timeout: ACTION_MS }).catch(() => {});
    if (outside.length > 0) {
      problems.push(`the page asked other sites for: ${[...new Set(outside)].join(', ')}`);
    } else {
      passed.push('no requests to other sites');
    }
  } finally {
    await context.close().catch(() => {});
  }
  return { problems, passed };
}

export async function main(argv, log = console.log) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (err) {
    log(`${err.message}\n${USAGE}`);
    return 1;
  }
  const { url, sha, waitMs, intervalMs, mergedAt } = args;
  const started = Date.now();
  log(`Waiting for ${url} to show build ${sha} (up to ${formatDuration(waitMs)}, a reload every ${formatDuration(intervalMs)})`);

  const result = await waitForBuild({
    fetchTag: ({ timeoutMs }) => fetchTagFrom(url, timeoutMs),
    sha,
    waitMs,
    intervalMs,
    onTry: ({ tries, elapsedMs, tag, error }) => log(`  load ${tries} at ${formatDuration(elapsedMs)}: ${error ? `error: ${error}` : `build ${tag ?? '(no build tag)'}`}`),
  });
  const fromMerge = mergedAt === null ? '' : `; ${formatDuration(Date.now() - mergedAt)} after the merge`;
  if (!result.live) {
    log(`FAIL: build ${sha} never went live in ${formatDuration(result.elapsedMs)} (${result.tries} loads). Last seen: ${result.lastTag ? `build ${result.lastTag}` : 'no build tag'}${result.lastError ? `, last error: ${result.lastError}` : ''}${fromMerge}`);
    return 1;
  }
  for (const line of liveLines({ tries: result.tries, waitedMs: Date.now() - started, sinceMergeMs: mergedAt === null ? null : Date.now() - mergedAt })) log(line);

  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ timeout: BROWSER_LAUNCH_MS });
  let check;
  try {
    check = await checkPage(browser, url, sha);
  } catch (err) {
    check = { problems: [`the browser check stopped: ${err.message}`], passed: [] };
  } finally {
    await browser.close().catch(() => {});
  }
  for (const line of check.passed) log(`ok: ${line}`);
  for (const line of check.problems) log(`FAIL: ${line}`);
  log(check.problems.length === 0 ? 'Smoke test passed.' : 'Smoke test failed.');
  return check.problems.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const argv = process.argv.slice(2);
  let watchdogMs = DEFAULT_WAIT_MS + WATCHDOG_EXTRA_MS;
  try {
    watchdogMs = parseArgs(argv).waitMs + WATCHDOG_EXTRA_MS;
  } catch {
    // main() reports bad arguments.
  }
  const watchdog = setTimeout(() => {
    console.error(`FAIL: the smoke test ran past ${formatDuration(watchdogMs)}; stopping.`);
    process.exit(2);
  }, watchdogMs);
  watchdog.unref();
  const code = await main(argv);
  process.exit(code);
}
