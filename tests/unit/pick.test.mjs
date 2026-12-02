import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { pickIndex, nextIndex } from '../../src/pick.js';

// A random value in [0, 1), the range Math.random returns.
const unit = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });
const LARGEST_BELOW_ONE = 1 - Number.EPSILON / 2;

// Counts in the TDD's quote range (R10: 18 to 25 quotes).
const QUOTE_COUNTS = [18, 19, 20, 21, 22, 23, 24, 25];

describe('pickIndex (R1)', () => {
  it('returns a whole number in [0, n) for any n >= 1 and any random in [0, 1)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000 }), unit, (n, r) => {
        const i = pickIndex(n, () => r);
        expect(Number.isInteger(i)).toBe(true);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(n);
      }),
    );
  });

  it('maps each equal slice of [0, 1) to its own index (every index reachable)', () => {
    // Oracle: slice i of n is [i/n, (i+1)/n); its midpoint must give i.
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000 }).chain((n) =>
          fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n - 1 })),
        ),
        ([n, i]) => {
          expect(pickIndex(n, () => (i + 0.5) / n)).toBe(i);
        },
      ),
    );
  });

  it('is non-decreasing in random (both ends of the range)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000 }), unit, unit, (n, a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(pickIndex(n, () => lo)).toBeLessThanOrEqual(pickIndex(n, () => hi));
      }),
    );
    expect(pickIndex(20, () => 0)).toBe(0);
    expect(pickIndex(20, () => LARGEST_BELOW_ONE)).toBe(19);
  });

  it('returns 0 when n is 1', () => {
    fc.assert(fc.property(unit, (r) => pickIndex(1, () => r) === 0));
  });

  it.each(QUOTE_COUNTS)('with Math.random by default, 1,000 draws for n = %i show every index', (n) => {
    const seen = new Set();
    for (let k = 0; k < 1_000; k++) {
      const i = pickIndex(n);
      expect(Number.isInteger(i) && i >= 0 && i < n).toBe(true);
      seen.add(i);
    }
    expect(seen.size).toBe(n);
  });
});

describe('nextIndex (R2)', () => {
  const nAndCurrent = (minN) =>
    fc
      .integer({ min: minN, max: 10_000 })
      .chain((n) => fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n - 1 })));

  it('for any n >= 2, current and random, returns a whole number in [0, n) other than current', () => {
    fc.assert(
      fc.property(nAndCurrent(2), unit, ([n, current], r) => {
        const next = nextIndex(current, n, () => r);
        expect(Number.isInteger(next)).toBe(true);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(n);
        expect(next).not.toBe(current);
      }),
    );
  });

  it('reaches every other index exactly once across the n - 1 equal slices of [0, 1)', () => {
    // Oracle: the n - 1 slice midpoints must give exactly {0..n-1} without current.
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 200 }).chain((n) =>
          fc.tuple(fc.constant(n), fc.integer({ min: 0, max: n - 1 })),
        ),
        ([n, current]) => {
          const got = [];
          for (let k = 0; k < n - 1; k++) got.push(nextIndex(current, n, () => (k + 0.5) / (n - 1)));
          const expected = [];
          for (let i = 0; i < n; i++) if (i !== current) expected.push(i);
          expect(got).toEqual(expected);
        },
      ),
    );
  });

  it('gives the lowest other index at random = 0 and the highest just below 1', () => {
    fc.assert(
      fc.property(nAndCurrent(2), ([n, current]) => {
        expect(nextIndex(current, n, () => 0)).toBe(current === 0 ? 1 : 0);
        expect(nextIndex(current, n, () => LARGEST_BELOW_ONE)).toBe(current === n - 1 ? n - 2 : n - 1);
      }),
    );
  });

  it('with n = 1 returns 0 and never throws', () => {
    fc.assert(
      fc.property(unit, (r) => {
        expect(nextIndex(0, 1, () => r)).toBe(0);
      }),
    );
    expect(nextIndex(0, 1)).toBe(0);
  });

  it.each(QUOTE_COUNTS)(
    'with Math.random by default, 1,000 presses in a row for n = %i never repeat and show every index',
    (n) => {
      let current = pickIndex(n);
      const seen = new Set();
      for (let k = 0; k < 1_000; k++) {
        const next = nextIndex(current, n);
        expect(Number.isInteger(next) && next >= 0 && next < n).toBe(true);
        expect(next).not.toBe(current);
        seen.add(next);
        current = next;
      }
      expect(seen.size).toBe(n);
    },
  );
});
