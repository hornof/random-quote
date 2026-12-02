// Quote picker (TDD "Data model"). `random` returns a number in [0, 1),
// like Math.random, and is passed in so tests can control it.

/** A whole number from 0 to n - 1, each equally likely. */
export function pickIndex(n, random = Math.random) {
  return Math.floor(random() * n);
}

/**
 * A whole number from 0 to n - 1 other than `current`, each equally likely,
 * when n >= 2; 0 when n is 1. Picks among the n - 1 others, then skips over
 * `current`.
 */
export function nextIndex(current, n, random = Math.random) {
  if (n < 2) return 0;
  const k = pickIndex(n - 1, random);
  return k < current ? k : k + 1;
}
