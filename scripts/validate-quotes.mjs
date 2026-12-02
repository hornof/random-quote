// Checks quotes/quotes.json against the rules in docs/TDD.md ("Data model"): a non-empty JSON
// array; every entry has exactly text, author and source; text and author are not blank; text is
// at most 200 characters; source is a page under https://en.wikiquote.org/wiki/; and no two quotes
// are the same once case, spacing and punctuation are ignored.
// Usage: node scripts/validate-quotes.mjs [path]   (default quotes/quotes.json; exits 1 on problems)
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MAX_TEXT = 200;
export const SOURCE_PREFIX = 'https://en.wikiquote.org/wiki/';
const FIELDS = ['text', 'author', 'source'];

// Lower case, keeping only letters and digits, so "Well done!" and "well  done" compare equal.
export function normalize(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function fieldErrors(field, value) {
  if (value === undefined) return [`${field} is missing`];
  if (typeof value !== 'string') return [`${field} must be a string`];
  if (value.trim() === '') return [`${field} is blank`];
  if (field === 'text') {
    const length = [...value].length;
    if (length > MAX_TEXT) return [`text is ${length} characters, over the limit of ${MAX_TEXT}`];
  }
  if (field === 'source' && !(value.startsWith(SOURCE_PREFIX) && /^\S+$/.test(value.slice(SOURCE_PREFIX.length)))) {
    return [`source must be a page under ${SOURCE_PREFIX}`];
  }
  return [];
}

// Returns a list of problems; an empty list means the quotes are fine.
export function validateQuotes(list) {
  if (!Array.isArray(list)) return ['the file must hold a JSON array of quotes'];
  if (list.length === 0) return ['the list is empty'];
  const errors = [];
  const seen = new Map();
  list.forEach((entry, i) => {
    const at = `entry ${i + 1}`;
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${at}: must be an object with text, author and source`);
      return;
    }
    for (const key of Object.keys(entry)) {
      if (!FIELDS.includes(key)) errors.push(`${at}: unexpected field "${key}"`);
    }
    for (const field of FIELDS) {
      for (const problem of fieldErrors(field, entry[field])) errors.push(`${at}: ${problem}`);
    }
    if (typeof entry.text === 'string') {
      const key = normalize(entry.text);
      if (seen.has(key)) errors.push(`${at}: same quote as entry ${seen.get(key) + 1}`);
      else seen.set(key, i);
    }
  });
  return errors;
}

// Reads and checks a quotes file. Returns the problems and, when it parsed, the list.
export function checkFile(path) {
  let raw;
  try {
    raw = String(readFileSync(path));
  } catch (err) {
    return { errors: [`cannot read ${path}: ${err.message}`] };
  }
  let list;
  try {
    list = JSON.parse(raw);
  } catch (err) {
    return { errors: [`not valid JSON: ${err.message}`] };
  }
  return { errors: validateQuotes(list), list };
}

export function validateFile(path) {
  return checkFile(path).errors;
}

export const DEFAULT_PATH = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'quotes', 'quotes.json');

export function formatProblems(path, errors) {
  return `${path}: quotes file has problems:\n${errors.map((e) => `  - ${e}`).join('\n')}`;
}

// The command line: checks the file named in args (or the repo's), prints the result, and returns
// the exit code.
export function main(args, out = console) {
  const path = args.length > 0 ? resolve(args[0]) : DEFAULT_PATH;
  const { errors, list } = checkFile(path);
  if (errors.length > 0) {
    out.error(formatProblems(path, errors));
    return 1;
  }
  out.log(`${path}: ${list.length} quotes OK`);
  return 0;
}

// This guard only runs when the file is started as a script, in a child process Stryker can't
// see; the spawned-script tests in validate-quotes.test.mjs cover it.
// Stryker disable next-line all: runs only in a child process (see above)
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2)));
}
