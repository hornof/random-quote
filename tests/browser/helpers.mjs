// Helpers for the browser tests: pages built from test quote lists, and colour contrast.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../../scripts/build.mjs';

export const QUOTES = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'quotes', 'quotes.json'), 'utf8'));

const SOURCE = 'https://en.wikiquote.org/wiki/Test';

// A quote of exactly `length` characters made of ordinary words, ending in a full stop.
export function quoteOfLength(length, seed = '') {
  const words = `${seed}Whoever keeps walking through the long and patient evening will find that every road bends toward morning, and every quiet effort counts for more than it seems `;
  let text = '';
  while (text.length < length) text += words;
  text = text.slice(0, length - 1).trimEnd();
  while (text.length < length - 1) text += 'o';
  return `${text}.`;
}

// Builds the page from `list` and returns its HTML.
export function buildFrom(list) {
  const dir = mkdtempSync(join(tmpdir(), 'rq-page-'));
  const quotes = join(dir, 'quotes.json');
  writeFileSync(quotes, JSON.stringify(list.map((q) => ({ source: SOURCE, ...q }))));
  build({ quotes, out: dir });
  return readFileSync(join(dir, 'index.html'), 'utf8');
}

// Serves `html` at `path` on the test server's own origin, then opens it.
export async function openBuilt(page, path, html) {
  await page.route(`**${path}`, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
  await page.goto(path);
}

// Reads the shown quote and author.
export async function shown(page) {
  return {
    text: await page.locator('blockquote').textContent(),
    author: await page.locator('figcaption').textContent(),
  };
}

// WCAG relative luminance and contrast, from a computed CSS colour such as "rgb(1, 2, 3)".
export function parseRgb(css) {
  const m = css.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/);
  if (!m) throw new Error(`cannot read colour ${css}`);
  return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
}

export function luminance({ r, g, b }) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
