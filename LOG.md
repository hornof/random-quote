# Build log

One line per iteration: date · what changed · tests (pass/fail count). Append-only; the builder writes it.

- 2026-12-01 · setup: CI and deploy workflows, project skeleton (build, serve, perf), one unit and one browser test · unit 2/2 pass, browser 3/3 pass, LCP 759 ms locally
- 2026-12-02 · quote picker (#10): `src/pick.js` with `pickIndex` and `nextIndex`, unit and property tests · pick tests 24/24 pass, mutation 13/13 killed (100%) on `src/pick.js`, planted bug (`k <= current`) caught by 11 tests
- 2026-12-02 · card #11: quotes/quotes.json (20 quotes, Wikiquote sources), scripts/validate-quotes.mjs, build runs it and fails on a bad list · unit 81/81 pass
- 2026-12-02 · card #11: validator CLI moved into a tested main(); more source and length tests · unit 89/89 pass, Stryker 99.29% on validate-quotes.mjs
- 2026-12-02 · card #12 the page: src/index.html (mockup look, light and dark, 34rem column, 600 px switch), src/main.js, build inlines quotes and script into one file, browser tests R1–R7, R6 and R8 build tests · unit 14/14 pass (build, contrast files), browser 69/69 pass (3 browsers at 375, @width also at 1280), 9.0 KB raw, 4.0 KB transferred from GitHub Pages, LCP 632 ms locally; planted bug (nextIndex(undefined)) caught by R2 and R3 tests
- 2026-12-02 · card #13 live smoke test: scripts/smoke.mjs (waits up to 30 min for the build tag, then quote, button and no-other-site checks in Chromium), `smoke` job in deploy.yml after each deploy to main, deploy queues moved to job level · unit smoke 37/37 pass, browser smoke 12/12 pass (chromium; skipped in firefox and webkit), smoke against the live site passed (d37cbf8 already live, 1 load), LCP 607 ms locally and 875 ms on the live site
- 2026-12-02 · card #13 review fixes: live at the first load now logs an upper bound from the merge, not "Live after 0 s" (liveLines); deploy.yml main queue differs by event, smoke job gets contents: read and a 45-minute limit · unit smoke 43/43 pass, browser smoke 12/12 pass (chromium; skipped in firefox and webkit), smoke against the live site passed
- 2026-12-02 · retrospective: docs/retro/timing.md and timeline.py (where the time went), HISTORY entries for Build and Live, .claude/worktrees/ ignored · no code change
- 2026-12-02 · retrospective wording: "owner's turn" is time waiting on the owner, not the owner's working time · no code change
