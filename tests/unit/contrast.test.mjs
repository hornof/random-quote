// The browser tests' contrast helper, checked against values published by WCAG and WebAIM.
import { describe, expect, it } from 'vitest';
import { contrast, luminance, parseRgb, quoteOfLength } from '../browser/helpers.mjs';

describe('contrast helper', () => {
  it('matches known values', () => {
    const white = parseRgb('rgb(255, 255, 255)');
    const black = parseRgb('rgb(0, 0, 0)');
    expect(contrast(white, black)).toBeCloseTo(21, 5);
    expect(contrast(black, white)).toBeCloseTo(21, 5);
    expect(contrast(white, white)).toBeCloseTo(1, 5);
    // WebAIM: #767676 on white is 4.54:1, #777777 is 4.48:1.
    expect(contrast(parseRgb('rgb(118, 118, 118)'), white)).toBeCloseTo(4.54, 2);
    expect(contrast(parseRgb('rgb(119, 119, 119)'), white)).toBeCloseTo(4.48, 2);
    expect(luminance(white)).toBeCloseTo(1, 5);
  });

  it('reads the colour formats browsers report', () => {
    expect(parseRgb('rgba(1, 2, 3, 0.5)')).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    expect(parseRgb('rgb(1 2 3 / 0.25)')).toEqual({ r: 1, g: 2, b: 3, a: 0.25 });
    expect(parseRgb('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(() => parseRgb('color(srgb 1 0 0)')).toThrow();
  });
});

describe('quoteOfLength', () => {
  it('makes a quote of exactly the asked length', () => {
    for (const n of [1, 2, 10, 120, 199, 200]) expect(quoteOfLength(n)).toHaveLength(n);
  });
});
