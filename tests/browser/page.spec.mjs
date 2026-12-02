import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { QUOTES, buildFrom, contrast, luminance, openBuilt, parseRgb, quoteOfLength, shown } from './helpers.mjs';

const BUTTON = 'Another quote';

test('the page loads, with its title and build tag', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('random-quote');
  await expect(page.locator('meta[name="build"]')).toHaveAttribute('content', /\S+/);
});

test.describe('R1 a random quote on load', () => {
  test('a quote and its author show with no click, and they match one entry in quotes.json', async ({ page }) => {
    await page.goto('/');
    const { text, author } = await shown(page);
    const entry = QUOTES.find((q) => q.text === text);
    expect(entry, `"${text}" is not in quotes.json`).toBeDefined();
    expect(author).toBe(entry.author);
    await expect(page.locator('blockquote')).toBeVisible();
    await expect(page.locator('figcaption')).toBeVisible();
  });

  test('30 fresh loads show at least 2 different quotes', async ({ page }) => {
    const seen = new Set();
    for (let i = 0; i < 30; i += 1) {
      await page.goto('/');
      seen.add((await shown(page)).text);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });

  test('quote text is inserted as text, never as HTML', async ({ page }) => {
    const text = 'Bold <b>claims</b> & <img src=x onerror="window.hacked=1"> stay text.';
    const author = 'A <i>Tester</i>';
    await openBuilt(page, '/markup.html', buildFrom([{ text, author }]));
    expect(await shown(page)).toEqual({ text, author });
    expect(await page.locator('blockquote *, figcaption *').count()).toBe(0);
    expect(await page.evaluate(() => window.hacked)).toBeUndefined();
  });
});

test.describe('R2 another quote', () => {
  test('50 clicks: each shows a quote different from the one before it', async ({ page }) => {
    await page.goto('/');
    const button = page.getByRole('button', { name: BUTTON });
    let before = await shown(page);
    for (let i = 0; i < 50; i += 1) {
      await button.click();
      const after = await shown(page);
      expect(after.text).not.toBe(before.text);
      const entry = QUOTES.find((q) => q.text === after.text);
      expect(entry?.author).toBe(after.author);
      before = after;
    }
  });

  test('with a one-quote list the button keeps showing that quote and nothing breaks', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openBuilt(page, '/one.html', buildFrom([{ text: 'The only one.', author: 'Solo' }]));
    await page.getByRole('button', { name: BUTTON }).click();
    expect(await shown(page)).toEqual({ text: 'The only one.', author: 'Solo' });
    expect(errors).toEqual([]);
  });
});

// Measures the R3 layout rules for whatever is on screen.
function measureLayout() {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const inside = (sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return r.left >= -0.5 && r.top >= -0.5 && r.right <= vw + 0.5 && r.bottom <= vh + 0.5 && r.width > 0 && r.height > 0;
  };
  const button = document.querySelector('button').getBoundingClientRect();
  const quote = document.querySelector('blockquote');
  return {
    text: quote.textContent,
    noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    quoteInside: inside('blockquote'),
    authorInside: inside('figcaption'),
    buttonInside: inside('button'),
    quoteSize: parseFloat(getComputedStyle(quote).fontSize),
    buttonW: button.width,
    buttonH: button.height,
    quoteAlign: getComputedStyle(quote).textAlign,
    authorAlign: getComputedStyle(document.querySelector('figcaption')).textAlign,
  };
}

function checkLayout(m, width) {
  const where = `"${m.text.slice(0, 40)}…" at ${width} px`;
  expect(m.noSideScroll, `sideways scroll, ${where}`).toBe(true);
  expect(m.quoteInside, `quote off screen, ${where}`).toBe(true);
  expect(m.authorInside, `author off screen, ${where}`).toBe(true);
  expect(m.buttonInside, `button off screen, ${where}`).toBe(true);
  expect(m.quoteSize, where).toBeGreaterThanOrEqual(18);
  expect(m.buttonW, where).toBeGreaterThanOrEqual(44);
  expect(m.buttonH, where).toBeGreaterThanOrEqual(44);
  const align = width < 600 ? 'left' : 'center';
  expect(m.quoteAlign, where).toBe(align);
  expect(m.authorAlign, where).toBe(align);
}

test.describe('R3 readable on a phone', () => {
  test('every quote in the list fits, with no sideways scroll @width', async ({ page }) => {
    await page.goto('/');
    const width = page.viewportSize().width;
    const seen = new Map();
    seen.set((await shown(page)).text, await page.evaluate(measureLayout));
    const button = page.getByRole('button', { name: BUTTON });
    for (let i = 0; i < 600 && seen.size < QUOTES.length; i += 1) {
      await button.click();
      const { text } = await shown(page);
      if (!seen.has(text)) seen.set(text, await page.evaluate(measureLayout));
    }
    expect(seen.size, 'not every quote showed in 600 clicks').toBe(QUOTES.length);
    for (const m of seen.values()) checkLayout(m, width);
  });

  test('a 200-character quote with a long author name still fits @width', async ({ page }) => {
    const text = quoteOfLength(200);
    expect(text.length).toBe(200);
    await openBuilt(page, '/long.html', buildFrom([{ text, author: 'Marie Jeanne Bécu, Comtesse du Barry-Longname' }]));
    checkLayout(await page.evaluate(measureLayout), page.viewportSize().width);
  });

  test('alignment switches at 600 px: left at 599, centered at 600', async ({ page }) => {
    await page.goto('/');
    await page.setViewportSize({ width: 599, height: 800 });
    expect(await page.locator('blockquote').evaluate((el) => getComputedStyle(el).textAlign)).toBe('left');
    await page.setViewportSize({ width: 600, height: 800 });
    expect(await page.locator('blockquote').evaluate((el) => getComputedStyle(el).textAlign)).toBe('center');
  });
});

test.describe('R4 small and self-contained', () => {
  test('everything loaded totals under 50 KB, all from the page own origin', async ({ page, baseURL }) => {
    const origin = new URL(baseURL).origin;
    const requests = [];
    const responses = [];
    page.on('request', (r) => requests.push(r.url()));
    page.on('response', (r) => responses.push(r));
    await page.goto('/', { waitUntil: 'load' });
    await page.getByRole('button', { name: BUTTON }).click();
    await page.waitForTimeout(300);
    let bytes = 0;
    for (const r of responses) {
      const sizes = await r.request().sizes();
      bytes += sizes.responseBodySize + sizes.responseHeadersSize;
    }
    expect(responses.length).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(50 * 1024);
    for (const url of requests) {
      if (url.startsWith('data:')) continue;
      expect(new URL(url).origin, url).toBe(origin);
    }
  });
});

test.describe('R5 keyboard and screen reader', () => {
  test('Tab reaches the button, which shows a focus ring of at least 2 px', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const button = page.getByRole('button', { name: BUTTON });
    await expect(button).toBeFocused();
    const ring = await button.evaluate((el) => {
      const s = getComputedStyle(el);
      return { width: parseFloat(s.outlineWidth), style: s.outlineStyle };
    });
    expect(ring.style).not.toBe('none');
    expect(ring.width).toBeGreaterThanOrEqual(2);
  });

  for (const key of ['Enter', 'Space']) {
    test(`${key} on the button changes the quote`, async ({ page }) => {
      await page.goto('/');
      const button = page.getByRole('button', { name: BUTTON });
      await button.focus();
      for (let i = 0; i < 5; i += 1) {
        const before = (await shown(page)).text;
        await page.keyboard.press(key);
        await expect(page.locator('blockquote')).not.toHaveText(before);
      }
    });
  }

  test('the quote area is a polite live region holding the quote and author', async ({ page }) => {
    await page.goto('/');
    const region = page.locator('[aria-live="polite"]');
    await expect(region).toHaveCount(1);
    await expect(region.locator('blockquote')).toHaveCount(1);
    await expect(region.locator('figcaption')).toHaveCount(1);
  });

  for (const colorScheme of ['light', 'dark']) {
    test(`axe finds no violations in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('/');
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }

  test('the page language is English', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('R7 light and dark colours', () => {
  // Every text colour and the background it sits on.
  async function colourPairs(page) {
    return page.evaluate(() => {
      const css = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
      const page = css('body', 'backgroundColor');
      return {
        page,
        pairs: {
          quote: [css('blockquote', 'color'), page],
          author: [css('figcaption', 'color'), page],
          link: [css('a', 'color'), page],
          button: [css('button', 'color'), css('button', 'backgroundColor')],
        },
      };
    });
  }

  for (const colorScheme of ['light', 'dark']) {
    test(`every text pair has at least 4.5:1 contrast in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('/');
      const { page: bg, pairs } = await colourPairs(page);
      const bgLum = luminance(parseRgb(bg));
      if (colorScheme === 'dark') expect(bgLum).toBeLessThan(0.1);
      else expect(bgLum).toBeGreaterThan(0.5);
      for (const [name, [fg, back]] of Object.entries(pairs)) {
        expect(parseRgb(back).a, `${name} background is see-through`).toBe(1);
        expect(contrast(parseRgb(fg), parseRgb(back)), `${name}: ${fg} on ${back}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});

test.describe('motion', () => {
  test('a new quote fades in over 200 ms', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.getByRole('button', { name: BUTTON }).click();
    const durations = await page.evaluate(() => document.getAnimations().map((a) => a.effect.getTiming().duration));
    expect(durations).toEqual([200]);
  });

  test('no fade under prefers-reduced-motion: reduce', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('button', { name: BUTTON }).click();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});
