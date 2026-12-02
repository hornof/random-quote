import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { build, parseArgs, quotesFromHtml } from '../../scripts/build.mjs';

const QUOTES = join(import.meta.dirname, '..', '..', 'quotes', 'quotes.json');

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'rq-build-'));
}

// Builds with the given quotes file into a new folder and returns the page's HTML.
function buildPage(quotes = QUOTES) {
  const out = tempDir();
  build({ quotes, out });
  return readFileSync(join(out, 'index.html'), 'utf8');
}

function writeQuotes(list) {
  const file = join(tempDir(), 'quotes.json');
  writeFileSync(file, JSON.stringify(list, null, 2));
  return file;
}

describe('build', () => {
  it('writes dist/index.html with the commit it was built from', () => {
    const out = tempDir();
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

  it('stamps BUILD_SHA over GITHUB_SHA, so PR previews show the PR head commit', () => {
    const out = tempDir();
    const run = spawnSync('node', ['scripts/build.mjs', '--out', out], {
      env: { ...process.env, GITHUB_SHA: 'testmerge', BUILD_SHA: 'prhead' },
      timeout: 20000,
      encoding: 'utf8',
    });
    expect(run.status, run.stderr).toBe(0);
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toContain('<meta name="build" content="prhead">');
  });

  it('takes --quotes and --out paths, and rejects anything else', () => {
    const args = parseArgs(['--quotes', 'test/q.json', '--out', 'x']);
    expect(args.quotes.endsWith('test/q.json')).toBe(true);
    expect(args.out.endsWith('/x')).toBe(true);
    expect(() => parseArgs(['--quotes'])).toThrow('--quotes needs a path');
    expect(() => parseArgs(['--nope'])).toThrow('Unknown option');
  });
});

describe('R6 link preview', () => {
  it('has the og:title and og:description from the TDD', () => {
    const html = buildPage();
    expect(html).toContain('<meta property="og:title" content="random-quote">');
    expect(html).toContain('<meta property="og:description" content="A random inspiring quote, every time you open it.">');
  });
});

describe('R8 one file holds the quotes', () => {
  it('inlines exactly the list in quotes/quotes.json', () => {
    const list = JSON.parse(readFileSync(QUOTES, 'utf8'));
    expect(quotesFromHtml(buildPage())).toEqual(list);
  });

  it('shows an entry added to a copy of the file, with no other file changed', () => {
    const list = JSON.parse(readFileSync(QUOTES, 'utf8'));
    const added = { text: 'A brand new test quote, added for R8.', author: 'Test Author', source: 'https://en.wikiquote.org/wiki/Test_Author' };
    const html = buildPage(writeQuotes([...list, added]));
    expect(quotesFromHtml(html)).toEqual([...list, added]);
  });

  it('the page holds no quote that is not in the file', () => {
    const only = [{ text: 'Only this one.', author: 'Solo', source: 'https://en.wikiquote.org/wiki/Solo' }];
    const html = buildPage(writeQuotes(only));
    expect(quotesFromHtml(html)).toEqual(only);
    const list = JSON.parse(readFileSync(QUOTES, 'utf8'));
    for (const q of list) expect(html).not.toContain(q.author);
  });

  it('stops on a bad quotes file and writes nothing', () => {
    const out = tempDir();
    expect(() => build({ quotes: writeQuotes([]), out })).toThrow('the list is empty');
    expect(existsSync(join(out, 'index.html'))).toBe(false);
  });
});

describe('inlining', () => {
  it('puts the CSS, script and quotes in the one file, with nothing loaded from elsewhere', () => {
    const html = buildPage();
    expect(html).toMatch(/<style>[\s\S]+<\/style>/);
    expect(html).not.toMatch(/<script[^>]*\bsrc=/);
    expect(html).not.toMatch(/<link[^>]*rel="stylesheet"/);
    expect(html).not.toContain('__QUOTES__');
    expect(html).not.toContain('__SCRIPT__');
    // pick.js is an ES module; the inlined copy is a plain script.
    expect(html).not.toMatch(/^\s*export\s/m);
    expect(html).toContain('function pickIndex');
    expect(html).toContain('function nextIndex');
  });

  it('a quote holding </script> or <!-- cannot end the data block early', () => {
    const tricky = [{ text: 'Close </script><b>here</b> <!-- and here', author: 'A <i>B</i>', source: 'https://en.wikiquote.org/wiki/X' }];
    const html = buildPage(writeQuotes(tricky));
    const block = html.match(/<script type="application\/json" id="quotes">([\s\S]*?)<\/script>/)[1];
    expect(block).not.toContain('<');
    expect(quotesFromHtml(html)).toEqual(tricky);
  });

  it('keeps the page well under 50 KB (R4)', () => {
    expect(Buffer.byteLength(buildPage())).toBeLessThan(50 * 1024);
  });
});
