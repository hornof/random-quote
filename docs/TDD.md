# TDD — random-quote   (status: APPROVED 2026-12-01, by hornof, in [PR #7](https://github.com/hornof/random-quote/pull/7))

Built from the [approved PRD](PRD.md) (revision 2). Requirement numbers below (R1–R10) are the PRD's section 5 numbers.

## Stack & architecture

### What a user does, and what's out of scope
- A visitor opens the page and sees a random quote (R1), presses "Another quote" for a different one (R2), on a phone or a computer (R3), in light or dark mode (R7), with a keyboard or screen reader if they like (R5).
- The owner changes the list by editing one file in a PR (R8); CI checks it (R9).
- Out of scope (PRD section 9): accounts, favorites, sharing buttons, quotes from an outside service, categories, search, other languages, and working with JavaScript off.
- The operator is the owner, working from a laptop and GitHub.

### Rough numbers
- Visitors: the owner and people they send the link to; well under 1,000 page views a month. GitHub Pages' soft limit is 100 GB of traffic a month, so the free tier is plenty.
- Data: about 20 quotes at about 200 bytes each is about 4 KB. The list grows by hand, a few at a time, so one JSON file is enough and it can ship whole inside the page.
- Page weight: about 4 KB of quotes, 3 KB of CSS and 2 KB of JavaScript, all inlined into one HTML file of about 10 KB, against the 50 KB limit (R4). One request, so Lighthouse's simulated slow 4G spends its time on the connection, not on downloads.

### Stack: rung 1, static files on static hosting
- **Hosting:** GitHub Pages, deployed from the `gh-pages` branch, at https://hornof.github.io/random-quote/ (PRD section 8).
- **Build:** a Node script (`scripts/build.mjs`, Node 22, no runtime libraries) checks the quotes file and writes `dist/index.html`. It inlines the CSS, the JavaScript and the quotes into one file, and writes the commit it was built from into `<meta name="build" content="<sha>">`. It takes `--quotes <path>` (default `quotes/quotes.json`), so tests can build the page from a test list. No framework: one screen with one button doesn't need one, and every kilobyte counts against R4.
- **CI:** GitHub Actions, from apb's CI template (tdd step 5).
- **Deploys:** a push to `main` builds and publishes `dist/` to the root of `gh-pages`. A PR builds and publishes to `gh-pages` under `pr-preview/pr-<N>/`, giving a preview address `https://hornof.github.io/random-quote/pr-preview/pr-<N>/`, and removes it when the PR closes (the `rossjrw/pr-preview-action` action, pinned to a release). The main deploy uses `JamesIves/github-pages-deploy-action`, pinned to a release, with `clean-exclude: pr-preview/`, so publishing `main` never deletes the previews; this is the pairing the preview action documents. GitHub Pages has no previews of its own; previews let the reviewer and the owner try each PR before it merges.
- Why not rung 2: nothing needs server logic. There's no form, no stored user data and no API.

### Architecture
```
owner ──PR──> GitHub repo ──Actions: build──> gh-pages branch ──> GitHub Pages ──HTML──> browser
                                │                                             (one file: CSS, JS, quotes inlined)
                                └──on a PR──> gh-pages/pr-preview/pr-N/ ──> preview address
```
- **Read path:** the browser fetches `index.html` (about 10 KB). An inline script picks a quote and puts it on the page before first paint.
- **Write path:** the owner edits `quotes/quotes.json` in a PR. CI validates it, and the merge deploys it.
- **Trust boundary:** the only input is the quotes file, written by the owner, and it is checked at build time. The page inserts quote text as text (`textContent`), never as HTML.

### Data model
`quotes/quotes.json` is a JSON array, one object per quote:

| Field | Type | Rule |
|---|---|---|
| `text` | string | Required, not blank, at most 200 characters (longer quotes would push the button below a 375 × 667 screen, R3) |
| `author` | string | Required, not blank |
| `source` | string | Required: a URL starting `https://en.wikiquote.org/wiki/`, the author's page where the quote is listed with its source |

- **Checks** (`scripts/validate-quotes.mjs`, run by the build and by the tests): the list is not empty; every entry has exactly these three fields and follows the rules above; and no two quotes are the same after ignoring case, spacing and punctuation (PRD review Note 9).
- **The 18-to-25 count (R10)** is checked once, on the quotes PR, not as a lasting rule. Otherwise it would stop the owner from adding a 26th quote (PRD review Note 8).
- **Operations:** there's no online API. In the browser, `src/pick.js` exports two functions:
  - `pickIndex(n, random)` returns a whole number from 0 to n−1.
  - `nextIndex(current, n, random)` returns a different whole number from 0 to n−1 when n ≥ 2, and 0 when n is 1.
  - `random` is passed in (default `Math.random`), so tests can control it.

### Where data lives
| Data | Store | Backup | Loss tolerance |
|---|---|---|---|
| Quotes | `quotes/quotes.json` in the Git repo | GitHub; every clone | Nothing beyond the last push |
| Built site | `gh-pages` branch, made by CI | Rebuilt from `main` on any push | None needed |
| Visitor data | None: no cookies, no storage, no analytics | n/a | n/a |

### Look (from the approved mockups)
- Colors, sizes and spacing are as drawn in [`docs/mockups/`](mockups/README.md). The light and dark color sets are CSS custom properties switched by `prefers-color-scheme`.
- **Fonts:** the device's own (PRD Decision 11). Quote: `'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif`. Everything else: `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`.
- **Column width (PRD review Note 7):** the quote column is at most `34rem` wide, as the desktop mockup draws it. At the desktop quote size (2.5rem) that's about 27–30 characters per line, inside the PRD's "no wider than about 60".
- **Alignment:** left on screens narrower than 600 px; centered at 600 px and wider (PRD Decision 12).
- **Motion:** a 200 ms opacity fade on a new quote, switched off under `prefers-reduced-motion: reduce`.

### Quality targets
| Target | Number | Check |
|---|---|---|
| Speed (goal 1, R4) | Largest Contentful Paint under 1.5 s in Lighthouse's default mobile run | `npm run perf`: Lighthouse against the built page |
| Size (R4) | Under 50 KB transferred, fonts included; no requests to other sites | Browser test counts every response |
| Availability | Whatever GitHub Pages gives | Not tested |
| Durability | The repo is the source of truth | Not tested; a clone is a full backup |
| Consistency | A merged change is usually live within 10 minutes (PRD section 10) | The smoke test logs the time from merge to live; it fails only after 30 minutes (Decision 18) |
| Security | No secrets, no user data; only the owner can change content (GitHub permissions) | Nothing to test beyond text-only insertion (in the R1 tests) |
| Cost | $0 | n/a |
| Operability | Roll back by reverting the merge commit; the next deploy republishes | Tried once, right after piece 3 merges (the rollback trial) |

### Security and secrets
- No logins, no roles, no personal data.
- Deploys use the workflow's own `GITHUB_TOKEN`, with `contents: write` limited to the deploy jobs. No token to store.

### Cost
$0: a public repo on GitHub Pages and Actions. Nothing grows with usage that has a bill.

## Test plan

Tools, at exact versions in `package-lock.json`:
- Vitest for unit tests, with fast-check for property-based tests.
- Stryker for mutation testing of `src/pick.js` and `scripts/validate-quotes.mjs`.
- Playwright for browser tests, in Chromium, Firefox and WebKit, with `@axe-core/playwright` for accessibility.
- Lighthouse for speed.

| PRD check | Test | Level | Runs |
|---|---|---|---|
| R1 a quote and author show with no click | Load the page and check that the blockquote and caption are filled, and that their text matches an entry in `quotes.json`. Then 30 fresh loads must show at least 2 different quotes, so a page that ignores the picker fails (Decision 17) | Browser | Every PR |
| R1 every quote appears over 1,000 loads | `pickIndex` with `Math.random`, 1,000 draws for n = 18…25: every index appears. Property: for any n ≥ 1 and any `random` in [0, 1), the result is a whole number in [0, n) | Unit, property | Every PR |
| R1 text is inserted as text | A quote containing `<b>` shows the characters `<b>` and adds no element | Browser | Every PR |
| R2 never the same twice in a row, every quote appears | Property: for any n ≥ 2, any current index and any `random`, `nextIndex` ≠ current. 1,000 presses in a row with `Math.random`, each starting from the index the last one returned: none repeats the one before, and every index appears. With n = 1 it returns 0 and never throws | Unit, property | Every PR |
| R2 the button changes the quote in the browser | 50 clicks: each shows a quote different from the one before it | Browser | Every PR |
| R3 readable at 375 × 667 | Width-dependent. For every quote in the list (click until each has shown): no sideways scroll (`scrollWidth ≤ clientWidth`), quote, author and button fully inside the viewport, quote text ≥ 18 px, button ≥ 44 × 44 px. Quote left-aligned below 600 px and centered at 600 px and above. The same layout checks on a page built from a test list whose quote is exactly 200 characters, at both widths | Browser | Every width |
| R4 under 50 KB, no other sites | Sum the transferred bytes of every response on load: under 50 KB. Every request goes to the page's own origin | Browser | Every PR |
| R4, goal 1 LCP under 1.5 s | `npm run perf`: Lighthouse default mobile run against `dist/`, served locally; fails if LCP ≥ 1.5 s | Lighthouse | Full set only (CI job `perf`) |
| R5 keyboard and screen reader | Tab reaches the button, and its focus outline is at least 2 px. Enter and Space each change the quote. The quote area has `aria-live="polite"`. axe finds no violations, in light and in dark | Browser | Every PR |
| R6 link preview | `dist/index.html` has `og:title` = "random-quote" and `og:description` = "A random inspiring quote, every time you open it." Pasting the live link into a chat app is checked by hand once, after the first deploy | Unit; by hand | Every PR; once |
| R7 dark colors | With `prefers-color-scheme: dark`, the page background's luminance is below 0.1 and every text and background pair is ≥ 4.5:1. The same contrast check in light mode | Browser | Every PR |
| R8 one file holds the quotes | The build reads only `quotes/quotes.json`. A test adds an entry to a temporary copy, builds, and finds it in the output | Unit | Every PR |
| R9 CI rejects a bad list | `validate-quotes` fails on: a missing or blank text, author or source; a source that isn't a Wikiquote URL; an extra field; an empty list; and a near-duplicate (case, spacing and punctuation ignored). The build exits non-zero on each. Property: any valid list passes, and adding a copy of any entry with its case, spacing or punctuation changed fails | Unit, property | Every PR |
| R10 18 to 25 quotes | Counted once by the reviewer on the quotes PR | Review | Once |
| Live site works | `npm run smoke -- <url> <sha>` after every deploy to `main`: it reloads the live page until its `build` meta tag shows the merged commit, for up to 30 minutes; it fails only if the new version never shows (Decision 18). Then it checks that a quote shows, the button changes it, and no request goes to another site. It reports the time from the merge to live | Browser, against the live site | After each deploy |
| Tests catch bugs | Stryker on `src/pick.js` and `scripts/validate-quotes.mjs`; fails below an 85% mutation score | Mutation | Full set only (CI job `mutation`) |

**Width-dependent tests:** only the R3 layout test, tagged `@width`. It runs at 375 × 667 and at 1280 × 800 in all three browsers. Every other browser test runs at 375 × 667 only. The Playwright projects are `chromium-375`, `firefox-375`, `webkit-375`, `chromium-1280`, `firefox-1280` and `webkit-1280`, and the 1280 projects run only `@width` tests.

**Time limits on child processes:**
- Playwright's `webServer` (a static server for `dist/`) has a 30 s `timeout`, and each test has Playwright's default 30 s.
- The build test that runs the build on a temporary copy uses `spawnSync` with `timeout: 20000`.
- `npm run perf` runs Lighthouse through chrome-launcher, with Lighthouse's `maxWaitForLoad` of 30 s and a 90 s `timeout` on the run.
- Stryker has `timeoutMS: 10000` per mutant.
- Every CI job has `timeout-minutes`.

## Work pieces

**Setup (tdd step 5, not a card):** one PR. It adds:
- the CI workflow, from apb's template with the Playwright project names above, plus two jobs that run only when `browsers-full` runs (the `full-tests` label, or a push to `main`): `perf` (`npm run perf`) and `mutation` (`npm run mutate`);
- the deploy workflow: `main` to the `gh-pages` root, and PRs to previews;
- `package.json` with the tools above and every npm script the pieces use (`build`, `test`, `test:browser`, `perf`, `mutate`, `smoke`), plus the Stryker config covering `src/pick.js` and `scripts/validate-quotes.mjs`, so pieces 1 and 2 don't both edit them;
- `.nvmrc` (22);
- a minimal build that publishes a placeholder page, with one passing unit test and one passing browser test, so CI has something to run.

Then Claude switches Pages to serve from the `gh-pages` branch. It's an admin setting, so Claude runs the command as the human (`env -u GH_TOKEN`). The setup check (tdd step 7) takes the one-line README change from tdd step 6 through every step: PR, preview, CI, review, merge, and a live page whose `build` tag shows the merge commit. `npm run perf` runs once against the placeholder page. The rollback trial waits for piece 3, because a README change doesn't show on the page (Decision 19).

1. **Quote picker.** `src/pick.js` with `pickIndex` and `nextIndex`, and their unit, property and mutation tests (R1 and R2, unit rows).
   - Needs: setup merged.
   - Can run alongside piece 2, since they touch different files.
   - What you look at: the PR's CI result, plus `npm test` if you like. There's nothing visible yet.
2. **Quotes and their checks.** `quotes/quotes.json` with about 20 quotes from authors who died before 1930, each with its Wikiquote source; `scripts/validate-quotes.mjs`, which the build runs; and its tests (R9, R10).
   - Needs: setup merged.
   - Can run alongside piece 1.
   - **Early look:** the quotes are a matter of taste.
   - What you look at: the list in the PR's `quotes.json` diff. Swap any quote you don't like; the reviewer has checked that each source page lists it.
3. **The page.** HTML, CSS and the inline script that wires the picker and the quotes together; the build inlining everything; light and dark; layout; motion; Open Graph tags; the browser tests for R1–R7; and the R8 build test.
   - Needs: pieces 1 and 2 merged.
   - **Early look:** the look and feel.
   - What you look at: the PR's preview address on your phone and on a computer. Press "Another quote" a few times, and switch your phone to dark mode once.
   - **Rollback trial**, right after the merge: Claude opens a PR reverting piece 3. After you merge it, Claude checks that the live page is back to the placeholder. Then Claude opens a PR reverting the revert, you merge it, and Claude checks that the page is back.
4. **Speed check and live smoke test.** The Lighthouse check behind `npm run perf` (LCP under 1.5 s), and `npm run smoke`, run by CI after each deploy to `main`.
   - Needs: piece 3 merged.
   - What you look at: the Lighthouse number in the PR's CI log, and after the merge, the smoke result on `main`'s run.

## Risks

1. **PR previews and the deploy workflow are the most moving parts in a tiny project.** The preview action and the main deploy (`JamesIves/github-pages-deploy-action`) both write to `gh-pages`; without `clean-exclude: pr-preview/`, publishing `main` would wipe the previews. Check: the setup PR gets a preview address, and the setup check (tdd step 7) confirms the live page updates and the preview is removed when the PR closes.
2. **LCP under 1.5 s may not hold under Lighthouse's simulated slow 4G.** It's an estimate from the PRD. Check: in the setup check, run `npm run perf` (added by the setup PR) once on the placeholder page. If even that fails, the owner decides on a new number before piece 3 starts.
3. **Misattributed or unsourced quotes.** The validator only checks that a source URL has the right form, not that the page lists the quote. Check: on piece 2's PR, the reviewer opens each source page and confirms the quote and author are there; any that fail are swapped before the owner looks.
4. **A third-party action changes under us.** `rossjrw/pr-preview-action` and the deploy action are pinned to a release, and devDependencies are pinned in `package-lock.json`. Check: CI uses `npm ci`, and the workflow names exact action versions.

## Decisions
| Question | Decision |
|---|---|
| How do the tests prove a random quote on load? | The picker's 1,000-draw unit test, plus 30 real page loads that must show at least 2 different quotes ([Decision 17](https://github.com/hornof/random-quote/pull/7#discussion_r4766228159); Test plan, R1) |
| What if a merge takes over 10 minutes to go live? | The smoke test waits up to 30 minutes, logs the time, and fails only if the new version never shows ([Decision 18](https://github.com/hornof/random-quote/pull/7#discussion_r4766228164); Test plan, live site) |
| Where does the rollback trial run? | Right after piece 3 merges, not in the setup check, because the README change there doesn't show on the page (Decision 19, owner in chat, 2026-12-02; [PR #9](https://github.com/hornof/random-quote/pull/9#issuecomment-7339259358)) |
