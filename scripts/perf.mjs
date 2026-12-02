// Speed check (PRD goal 1, R4): Lighthouse's default mobile run against the built page in dist/.
// Fails if Largest Contentful Paint is 1.5 s or more. Run `npm run build` first.
// Usage: node scripts/perf.mjs [url]   (default: dist/ served locally)
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { startServer } from './serve.mjs';

const LCP_LIMIT_MS = 1500;
const RUN_TIMEOUT_MS = 90000;

const urlArg = process.argv[2];
const server = urlArg ? null : await startServer('dist', 4174);
const url = urlArg ?? 'http://127.0.0.1:4174/';

const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox'] });
const timer = setTimeout(() => {
  console.error(`Lighthouse took longer than ${RUN_TIMEOUT_MS / 1000} s; stopping.`);
  chrome.kill();
  process.exit(2);
}, RUN_TIMEOUT_MS);

let failed = true;
try {
  // No config: Lighthouse's default mobile run (simulated slow 4G, mobile CPU slowdown).
  const result = await lighthouse(url, { port: chrome.port, onlyCategories: ['performance'], maxWaitForLoad: 30000, output: 'json', logLevel: 'error' });
  const lcp = result.lhr.audits['largest-contentful-paint'].numericValue;
  const score = Math.round(result.lhr.categories.performance.score * 100);
  console.log(`${url}: Largest Contentful Paint ${Math.round(lcp)} ms (limit ${LCP_LIMIT_MS} ms), performance score ${score}`);
  failed = !(lcp < LCP_LIMIT_MS);
} finally {
  clearTimeout(timer);
  chrome.kill();
  server?.close();
}
process.exit(failed ? 1 : 0);
