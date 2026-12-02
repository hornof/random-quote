// End-to-end tests for the live smoke test (scripts/smoke.mjs; docs/TDD.md, Test plan "Live site
// works", Decision 18). Each test serves a page from a local server, runs `npm run smoke`'s script
// against it as a child process, and checks its exit code and what it printed. The script drives
// Chromium itself, so these run once, in the chromium project.
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { QUOTES, buildFrom } from './helpers.mjs';

const SCRIPT = join(import.meta.dirname, '..', '..', 'scripts', 'smoke.mjs');
const NEW = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const OLD = '0f1e2d3c4b5a69788796a5b4c3d2e1f001234567';
// Fast settings, so a test never waits the real 30 minutes.
const FAST = ['--wait-seconds', '4', '--interval-seconds', '0.2'];
// The longest any one run may take; the child is killed past this.
const CHILD_LIMIT_MS = 60000;

test.skip(({ browserName }) => browserName !== 'chromium', 'the smoke script drives Chromium itself');

const built = buildFrom(QUOTES);

function withTag(html, sha) {
  return html.replace(/<meta name="build" content="[^"]*">/, `<meta name="build" content="${sha}">`);
}

// Serves whatever `respond(req, res, count)` writes; count is how many page loads came before.
async function serve(respond) {
  let count = 0;
  const server = createServer((req, res) => {
    count += 1;
    respond(req, res, count);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${server.address().port}/`, port: server.address().port };
}

function html(res, body) {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body);
}

// Runs the smoke script; resolves with its exit code and output, never rejects.
function smoke(args) {
  return new Promise((done) => {
    execFile(process.execPath, [SCRIPT, ...args], { timeout: CHILD_LIMIT_MS, killSignal: 'SIGKILL' }, (err, stdout, stderr) => {
      done({ code: err ? (err.code ?? 'killed') : 0, killed: !!err?.killed, out: `${stdout}${stderr}` });
    });
  });
}

let servers = [];
test.afterEach(() => {
  for (const s of servers) s.closeAllConnections?.(), s.close();
  servers = [];
});

async function page(respond) {
  const s = await serve(respond);
  servers.push(s.server);
  return s;
}

test('passes on a working page that already shows the commit, and says how long it took', async () => {
  const { url } = await page((req, res) => html(res, withTag(built, NEW)));
  const run = await smoke([url, NEW, ...FAST]);
  expect(run.out).toMatch(/already live at the first load/i);
  expect(run.out).not.toMatch(/live after 0 s/i);
  expect(run.out).toMatch(/quote shows/i);
  expect(run.out).toMatch(/button changes/i);
  expect(run.out).toMatch(/no requests to other sites/i);
  expect(run.code, run.out).toBe(0);
});

test('accepts the short sha the way people type it', async () => {
  const { url } = await page((req, res) => html(res, withTag(built, NEW)));
  const run = await smoke([url, NEW.slice(0, 7), ...FAST]);
  expect(run.code, run.out).toBe(0);
});

test('keeps reloading while the old version shows, then passes once the new one is live', async () => {
  const { url } = await page((req, res, count) => html(res, withTag(built, count <= 4 ? OLD : NEW)));
  const run = await smoke([url, NEW, ...FAST]);
  expect(run.code, run.out).toBe(0);
  expect(run.out).toMatch(/live after .* \(5 loads\)/i);
});

test('reports the time from the merge when given --merged-at', async () => {
  const { url } = await page((req, res) => html(res, withTag(built, NEW)));
  const mergedAt = new Date(Date.now() - 7 * 60 * 1000 - 5000).toISOString();
  const run = await smoke([url, NEW, ...FAST, '--merged-at', mergedAt]);
  expect(run.code, run.out).toBe(0);
  expect(run.out).toMatch(/Already live at the first load: at most 7 min \d+ s after the merge/);
});

test('a page that is never updated fails after the wait, naming the version it saw', async () => {
  const { url } = await page((req, res) => html(res, withTag(built, OLD)));
  const started = Date.now();
  const run = await smoke([url, NEW, '--wait-seconds', '2', '--interval-seconds', '0.2']);
  expect(run.code, run.out).toBe(1);
  expect(Date.now() - started).toBeGreaterThanOrEqual(2000);
  expect(run.out).toMatch(/never went live/i);
  expect(run.out).toContain(OLD);
});

test('errors while waiting (a 404 during the deploy) are retried, not failures', async () => {
  const { url } = await page((req, res, count) => (count <= 3 ? res.writeHead(404).end('not found') : html(res, withTag(built, NEW))));
  const run = await smoke([url, NEW, ...FAST]);
  expect(run.code, run.out).toBe(0);
});

test('a server that never answers cannot stall the script', async () => {
  const { url } = await page(() => {}); // never responds
  const started = Date.now();
  const run = await smoke([url, NEW, '--wait-seconds', '2', '--interval-seconds', '0.2']);
  expect(run.killed, run.out).toBe(false);
  expect(run.code, run.out).toBe(1);
  expect(Date.now() - started).toBeLessThan(15000);
});

test('fails when no quote shows', async () => {
  const noScript = withTag(built, NEW).replace(/<script>[\s\S]*?<\/script>/, '');
  const { url } = await page((req, res) => html(res, noScript));
  const run = await smoke([url, NEW, ...FAST]);
  expect(run.code, run.out).toBe(1);
  expect(run.out).toMatch(/no quote/i);
});

test('fails when the button does not change the quote', async () => {
  const one = withTag(buildFrom([QUOTES[0]]), NEW);
  const { url } = await page((req, res) => html(res, one));
  const run = await smoke([url, NEW, ...FAST]);
  expect(run.code, run.out).toBe(1);
  expect(run.out).toMatch(/button did not change/i);
});

test('fails when the page asks another site for anything, and names the address', async () => {
  // localhost is another origin than 127.0.0.1, so this stays on the machine.
  const { url, port } = await page((req, res) => {
    if (req.url.startsWith('/pixel')) return res.writeHead(204).end();
    return html(res, withTag(built, NEW).replace('</main>', `<img src="http://localhost:${port}/pixel.png" alt=""></main>`));
  });
  const run = await smoke([url, NEW, ...FAST]);
  expect(run.code, run.out).toBe(1);
  expect(run.out).toMatch(/other sites/i);
  expect(run.out).toContain(`http://localhost:${port}/pixel.png`);
});

test('fails when a request to another site starts only after a click', async () => {
  const clickPing = `<script>document.getElementById('another').addEventListener('click', () => fetch('http://localhost:PORT/ping').catch(() => {}));</script></body>`;
  const { url, port } = await page((req, res) => {
    if (req.url.startsWith('/ping')) return res.writeHead(204).end();
    return html(res, withTag(built, NEW).replace('</body>', clickPing.replace('PORT', String(port))));
  });
  const run = await smoke([url, NEW, ...FAST]);
  expect(run.code, run.out).toBe(1);
  expect(run.out).toContain(`http://localhost:${port}/ping`);
});

test('bad arguments fail at once with how to use it', async () => {
  const run = await smoke(['https://example.com/']);
  expect(run.code).toBe(1);
  expect(run.out).toMatch(/usage/i);
});
