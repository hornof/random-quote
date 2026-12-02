// Builds dist/index.html from src/index.html.
// Usage: node scripts/build.mjs [--quotes <path>] [--out <dir>]
// The page records the commit it was built from in <meta name="build">, so the live check can tell
// when a deploy has gone live. It checks the quotes file first (scripts/validate-quotes.mjs) and
// stops on any problem. Everything goes into one file: the CSS is in src/index.html, and the build
// inlines the quotes (the only data the page uses, R8) and the script (src/pick.js + src/main.js).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkFile, formatProblems } from './validate-quotes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function parseArgs(argv) {
  const args = { quotes: join(root, 'quotes', 'quotes.json'), out: join(root, 'dist') };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--quotes' || flag === '--out') {
      const value = argv[i + 1];
      if (!value) throw new Error(`${flag} needs a path`);
      args[flag.slice(2)] = resolve(value);
      i += 1;
    } else {
      throw new Error(`Unknown option: ${flag}`);
    }
  }
  return args;
}

function buildSha() {
  // BUILD_SHA wins: a PR preview sets it to the PR's head commit, since GITHUB_SHA there is GitHub's
  // test-merge commit and a step can't override it.
  if (process.env.BUILD_SHA) return process.env.BUILD_SHA;
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'local';
  }
}

// The quote list as JSON that is safe inside <script type="application/json">: every "<" is
// written as <, so a quote holding "</script>" or "<!--" can't end the block early.
export function quotesJson(list) {
  return JSON.stringify(list).replace(/</g, '\\u003c');
}

const QUOTES_BLOCK = /<script type="application\/json" id="quotes">([\s\S]*?)<\/script>/;

// Reads the quote list back out of a built page (for tests).
export function quotesFromHtml(html) {
  const match = html.match(QUOTES_BLOCK);
  if (!match) throw new Error('no quotes block in the page');
  return JSON.parse(match[1]);
}

// src/pick.js is an ES module, so the tests can import it. The page runs it as a plain script:
// drop the `export` keywords and wrap it with src/main.js in one function, so nothing leaks into
// the page's global scope.
export function pageScript() {
  const pick = readFileSync(join(root, 'src', 'pick.js'), 'utf8').replace(/^export\s+/gm, '');
  const main = readFileSync(join(root, 'src', 'main.js'), 'utf8');
  return `(() => {\n${pick}\n${main}})();`;
}

export function build({ quotes, out }) {
  // A bad quotes file stops the build (R9); only the checked list goes into the page (R8).
  const { errors, list } = checkFile(quotes);
  if (errors.length > 0) {
    throw new Error(formatProblems(quotes, errors));
  }
  const template = readFileSync(join(root, 'src', 'index.html'), 'utf8');
  // Function replacements, so a "$" in a quote is taken literally.
  const html = template
    .replace('__BUILD_SHA__', () => buildSha())
    .replace('__QUOTES__', () => quotesJson(list))
    .replace('<script>__SCRIPT__</script>', () => `<script>\n${pageScript()}\n</script>`);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'index.html'), html);
  // GitHub Pages runs Jekyll unless this file exists, and Jekyll drops files starting with '_'.
  writeFileSync(join(out, '.nojekyll'), '');
  return join(out, 'index.html');
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const file = build(parseArgs(process.argv.slice(2)));
    console.log(`wrote ${file}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
