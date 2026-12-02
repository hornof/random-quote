// Builds dist/index.html from src/index.html.
// Usage: node scripts/build.mjs [--quotes <path>] [--out <dir>]
// The page records the commit it was built from in <meta name="build">, so the live check can tell
// when a deploy has gone live. It checks the quotes file first (scripts/validate-quotes.mjs) and
// stops on any problem. Piece 3 (docs/TDD.md) inlines the quotes, CSS and script.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateFile } from './validate-quotes.mjs';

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

export function build({ quotes, out }) {
  // A bad quotes file stops the build (R9). Piece 3 inlines the checked list into the page.
  const problems = validateFile(quotes);
  if (problems.length > 0) {
    throw new Error(`${quotes}: quotes file has problems:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
  const template = readFileSync(join(root, 'src', 'index.html'), 'utf8');
  const html = template.replace('__BUILD_SHA__', buildSha());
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
