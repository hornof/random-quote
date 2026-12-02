// R9: the quotes file is checked (docs/TDD.md, Data model and Test plan).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PATH,
  MAX_TEXT,
  main,
  SOURCE_PREFIX,
  normalize,
  validateFile,
  validateQuotes,
} from '../../scripts/validate-quotes.mjs';

const good = () => [
  { text: 'Well done is better than well said.', author: 'Benjamin Franklin', source: 'https://en.wikiquote.org/wiki/Benjamin_Franklin' },
  { text: 'A second test quote, for the checks.', author: 'Test Author', source: 'https://en.wikiquote.org/wiki/Test_Author' },
];

function tempFile(content) {
  const dir = mkdtempSync(join(tmpdir(), 'rq-quotes-'));
  const file = join(dir, 'quotes.json');
  writeFileSync(file, content);
  return file;
}

function run(script, args) {
  return spawnSync('node', [script, ...args], { timeout: 20000, encoding: 'utf8' });
}

describe('validateQuotes: a good list', () => {
  it('passes with no errors', () => {
    expect(validateQuotes(good())).toEqual([]);
  });

  it('allows a quote of exactly 200 characters', () => {
    const list = good();
    list[0].text = 'a'.repeat(MAX_TEXT);
    expect(MAX_TEXT).toBe(200);
    expect(validateQuotes(list)).toEqual([]);
  });

  it('allows a single entry', () => {
    expect(validateQuotes(good().slice(0, 1))).toEqual([]);
  });
});

describe('validateQuotes: the list itself', () => {
  it('fails on an empty list', () => {
    expect(validateQuotes([])).toEqual(['the list is empty']);
  });

  it.each([
    ['an object', { text: 'x' }],
    ['a string', 'quotes'],
    ['null', null],
    ['a number', 3],
  ])('fails when the file holds %s, not a list', (_name, value) => {
    expect(validateQuotes(value)).toEqual(['the file must hold a JSON array of quotes']);
  });

  it.each([
    ['null', null],
    ['a string', 'Well done'],
    ['a list', ['a', 'b', 'c']],
    ['a number', 7],
  ])('fails on an entry that is %s, not an object', (_name, value) => {
    const list = good();
    list.splice(1, 0, value);
    expect(validateQuotes(list)).toEqual(['entry 2: must be an object with text, author and source']);
  });
});

describe('validateQuotes: each field', () => {
  for (const field of ['text', 'author', 'source']) {
    it(`fails when ${field} is missing`, () => {
      const list = good();
      delete list[1][field];
      expect(validateQuotes(list)).toContain(`entry 2: ${field} is missing`);
    });

    it.each(['', '   ', '\t\n'])(`fails when ${field} is blank (%j)`, (blank) => {
      const list = good();
      list[0][field] = blank;
      expect(validateQuotes(list)).toContain(`entry 1: ${field} is blank`);
    });

    it.each([[42], [null], [true], [['a']], [{ a: 1 }]])(`fails when ${field} is not a string (%j)`, (value) => {
      const list = good();
      list[0][field] = value;
      expect(validateQuotes(list)).toContain(`entry 1: ${field} must be a string`);
    });
  }

  it('fails on a quote over 200 characters', () => {
    const list = good();
    list[1].text = 'a'.repeat(MAX_TEXT + 1);
    expect(validateQuotes(list)).toEqual(['entry 2: text is 201 characters, over the limit of 200']);
  });

  it('limits only the quote text to 200 characters, not the author or source', () => {
    const list = good();
    list[0].author = 'A'.repeat(MAX_TEXT + 50);
    list[0].source = SOURCE_PREFIX + 'B'.repeat(MAX_TEXT + 50);
    expect(validateQuotes(list)).toEqual([]);
  });

  it('counts characters, not UTF-16 units, toward the 200 limit', () => {
    const list = good();
    list[0].text = '\u{1F600}'.repeat(MAX_TEXT);
    expect(validateQuotes(list)).toEqual([]);
  });

  it.each([
    'http://en.wikiquote.org/wiki/Benjamin_Franklin',
    'https://en.wikipedia.org/wiki/Benjamin_Franklin',
    'https://fr.wikiquote.org/wiki/Benjamin_Franklin',
    'https://en.wikiquote.org/Benjamin_Franklin',
    'https://en.wikiquote.org/wiki/',
    'https://en.wikiquote.org/wiki/   ',
    'https://en.wikiquote.org/wiki/ Benjamin_Franklin',
    'https://en.wikiquote.org/wiki/Benjamin_Franklin ',
    'https://en.wikiquote.org/wiki/Benjamin Franklin',
    ' https://en.wikiquote.org/wiki/Benjamin_Franklin',
    'see https://en.wikiquote.org/wiki/Benjamin_Franklin',
    'https://en.wikiquote.org.evil.example/wiki/X',
  ])('fails on a source that is not an English Wikiquote page: %s', (source) => {
    const list = good();
    list[0].source = source;
    expect(validateQuotes(list)).toEqual([`entry 1: source must be a page under ${SOURCE_PREFIX}`]);
  });

  it('fails on an extra field and names it', () => {
    const list = good();
    list[0].year = 1790;
    expect(validateQuotes(list)).toEqual(['entry 1: unexpected field "year"']);
  });

  it('reports every problem, not just the first', () => {
    const list = good();
    list[0] = { text: ' ', extra: 1 };
    list[1].source = 'nope';
    expect(validateQuotes(list)).toEqual([
      'entry 1: unexpected field "extra"',
      'entry 1: text is blank',
      'entry 1: author is missing',
      'entry 1: source is missing',
      `entry 2: source must be a page under ${SOURCE_PREFIX}`,
    ]);
  });
});

describe('validateQuotes: near-duplicates', () => {
  it('fails on the same quote twice and names both entries', () => {
    const list = good();
    list.push({ ...list[0] });
    expect(validateQuotes(list)).toEqual(['entry 3: same quote as entry 1']);
  });

  it.each([
    'WELL DONE IS BETTER THAN WELL SAID.',
    'well done is better than well said',
    'Well  done is better\nthan well said.',
    'Well done, is better than well said!',
    '“Well done is better than well-said”',
    ' Well done is better than well said. ',
  ])('fails on a copy with case, spacing or punctuation changed: %j', (text) => {
    const list = good();
    list.push({ text, author: 'Another', source: 'https://en.wikiquote.org/wiki/Another' });
    expect(validateQuotes(list)).toEqual(['entry 3: same quote as entry 1']);
  });

  it('keeps quotes that differ by a word', () => {
    const list = good();
    list.push({ text: 'Well done is better than well sung.', author: 'A', source: 'https://en.wikiquote.org/wiki/A' });
    expect(validateQuotes(list)).toEqual([]);
  });

  it('keeps quotes that differ by a digit', () => {
    const list = [
      { text: 'Rule 1 matters.', author: 'A', source: 'https://en.wikiquote.org/wiki/A' },
      { text: 'Rule 2 matters.', author: 'A', source: 'https://en.wikiquote.org/wiki/A' },
    ];
    expect(validateQuotes(list)).toEqual([]);
  });

  it('normalize drops case, spacing and punctuation but keeps letters and digits', () => {
    expect(normalize('  Héllo, World 42!’ ')).toBe('hélloworld42');
    expect(normalize('A-b_c')).toBe('abc');
  });
});

// Property tests. A valid list: unique quotes after normalizing, so arbitrary text is built from
// distinct words joined with spaces and kept in a set by normalized form.
const word = fc.stringMatching(/^[A-Za-z][a-z]{0,8}$/);
const quoteText = fc
  .array(word, { minLength: 1, maxLength: 12 })
  .map((ws) => `${ws.join(' ')}.`)
  .filter((t) => [...t].length <= MAX_TEXT);
const entry = fc.record({
  text: quoteText,
  author: fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim() !== ''),
  source: fc.stringMatching(/^[A-Za-z_()%.0-9-]{1,40}$/).map((page) => SOURCE_PREFIX + page),
});
const validList = fc.uniqueArray(entry, { minLength: 1, maxLength: 30, selector: (e) => normalize(e.text) });

// A copy of a text with its case, spacing or punctuation changed.
const punct = fc.constantFrom(' ', '  ', ',', '.', '!', '?', ';', '-', '—', '"', "'", '“', '\n', '\t');
function mangle(text, seed, extras) {
  let out = '';
  [...text].forEach((ch, i) => {
    const r = seed[i % seed.length];
    out += r % 3 === 0 ? ch.toUpperCase() : r % 3 === 1 ? ch.toLowerCase() : ch;
    if (r % 5 === 0) out += extras[i % extras.length];
  });
  return out;
}

describe('validateQuotes: properties', () => {
  it('any valid list passes', () => {
    fc.assert(fc.property(validList, (list) => validateQuotes(list).length === 0), { numRuns: 300 });
  });

  it('adding a copy of any entry with case, spacing or punctuation changed fails', () => {
    fc.assert(
      fc.property(
        validList,
        fc.nat(),
        fc.array(fc.nat({ max: 99 }), { minLength: 1, maxLength: 20 }),
        fc.array(punct, { minLength: 1, maxLength: 5 }),
        fc.nat(),
        (list, pick, seed, extras, at) => {
          const i = pick % list.length;
          const copy = { ...list[i], text: mangle(list[i].text, seed, extras) };
          const longer = [...list];
          longer.splice(at % (list.length + 1), 0, copy);
          const errors = validateQuotes(longer);
          return errors.length === 1 && /same quote as entry \d+$/.test(errors[0]);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('removing a required field from any entry of a valid list fails', () => {
    fc.assert(
      fc.property(validList, fc.nat(), fc.constantFrom('text', 'author', 'source'), (list, pick, field) => {
        const i = pick % list.length;
        const broken = list.map((e) => ({ ...e }));
        delete broken[i][field];
        return validateQuotes(broken).includes(`entry ${i + 1}: ${field} is missing`);
      }),
      { numRuns: 200 },
    );
  });
});

describe('validateFile and the command line', () => {
  it('validateFile reports a file that is not JSON', () => {
    const errors = validateFile(tempFile('[{ "text": '));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^not valid JSON: /);
  });

  it('validateFile reports a file that is missing', () => {
    const errors = validateFile('/no/such/dir/quotes.json');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^cannot read \/no\/such\/dir\/quotes\.json: /);
  });

  it('validateFile passes a good file', () => {
    expect(validateFile(tempFile(JSON.stringify(good())))).toEqual([]);
  });

  function capture() {
    const lines = { log: [], error: [] };
    return { lines, out: { log: (s) => lines.log.push(s), error: (s) => lines.error.push(s) } };
  }

  it('main returns 0 on a good file and says how many quotes it checked', () => {
    const file = tempFile(JSON.stringify(good()));
    const { lines, out } = capture();
    expect(main([file], out)).toBe(0);
    expect(lines).toEqual({ log: [`${file}: 2 quotes OK`], error: [] });
  });

  it('main returns 1 on a bad file and prints each problem on its own line', () => {
    const list = good();
    list[0].text = '';
    list[1].source = 'x';
    const file = tempFile(JSON.stringify(list));
    const { lines, out } = capture();
    expect(main([file], out)).toBe(1);
    expect(lines.log).toEqual([]);
    expect(lines.error).toEqual([
      `${file}: quotes file has problems:\n  - entry 1: text is blank\n  - entry 2: source must be a page under ${SOURCE_PREFIX}`,
    ]);
  });

  it('main checks the repo quotes file when given no path', () => {
    const { lines, out } = capture();
    expect(main([], out)).toBe(0);
    expect(DEFAULT_PATH.endsWith(join('quotes', 'quotes.json'))).toBe(true);
    expect(lines.log).toEqual([`${DEFAULT_PATH}: ${JSON.parse(readFileSync(DEFAULT_PATH, 'utf8')).length} quotes OK`]);
  });

  it('main resolves a relative path', () => {
    const { lines, out } = capture();
    expect(main(['quotes/quotes.json'], out)).toBe(0);
    expect(lines.log[0].startsWith(`${DEFAULT_PATH}: `)).toBe(true);
  });

  it('the script exits 0 on a good file and 1 on a bad one, listing the problems', () => {
    const ok = run('scripts/validate-quotes.mjs', [tempFile(JSON.stringify(good()))]);
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('2 quotes OK');

    const list = good();
    list.push({ ...list[1], text: list[1].text.toUpperCase() });
    const bad = run('scripts/validate-quotes.mjs', [tempFile(JSON.stringify(list))]);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('entry 3: same quote as entry 2');
  });

  it('the repo quotes file passes', () => {
    const real = run('scripts/validate-quotes.mjs', []);
    expect(real.status, real.stderr).toBe(0);
    const list = JSON.parse(readFileSync('quotes/quotes.json', 'utf8'));
    expect(validateQuotes(list)).toEqual([]);
  });
});

// The build runs the validator, so a bad list fails `npm run build` (R9).
describe('build runs the validator', () => {
  const cases = {
    'missing text': (l) => delete l[0].text,
    'blank author': (l) => { l[0].author = ' '; },
    'missing source': (l) => delete l[1].source,
    'non-Wikiquote source': (l) => { l[1].source = 'https://example.com/q'; },
    'extra field': (l) => { l[0].tags = []; },
    'near-duplicate': (l) => l.push({ ...l[0], text: l[0].text.toLowerCase().replace('.', '!') }),
    'empty list': (l) => l.splice(0),
  };
  for (const [name, breakIt] of Object.entries(cases)) {
    it(`exits non-zero on ${name}`, () => {
      const list = good();
      breakIt(list);
      const out = mkdtempSync(join(tmpdir(), 'rq-build-'));
      const res = run('scripts/build.mjs', ['--quotes', tempFile(JSON.stringify(list)), '--out', out]);
      expect(res.status).not.toBe(0);
      expect(res.stderr).toContain('quotes file has problems');
    });
  }

  it('builds from a good --quotes file', () => {
    const out = mkdtempSync(join(tmpdir(), 'rq-build-'));
    const res = run('scripts/build.mjs', ['--quotes', tempFile(JSON.stringify(good())), '--out', out]);
    expect(res.status, res.stderr).toBe(0);
  });
});
