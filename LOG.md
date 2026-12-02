# Build log

One line per iteration: date · what changed · tests (pass/fail count). Append-only; the builder writes it.

- 2026-12-01 · setup: CI and deploy workflows, project skeleton (build, serve, perf), one unit and one browser test · unit 2/2 pass, browser 3/3 pass, LCP 759 ms locally
- 2026-12-02 · quote picker (#10): `src/pick.js` with `pickIndex` and `nextIndex`, unit and property tests · pick tests 24/24 pass, mutation 13/13 killed (100%) on `src/pick.js`, planted bug (`k <= current`) caught by 11 tests
- 2026-12-02 · card #11: quotes/quotes.json (20 quotes, Wikiquote sources), scripts/validate-quotes.mjs, build runs it and fails on a bad list · unit 81/81 pass
- 2026-12-02 · card #11: validator CLI moved into a tested main(); more source and length tests · unit 89/89 pass, Stryker 99.29% on validate-quotes.mjs
