# Build log

One line per iteration: date · what changed · tests (pass/fail count). Append-only; the builder writes it.

- 2026-12-01 · setup: CI and deploy workflows, project skeleton (build, serve, perf), one unit and one browser test · unit 2/2 pass, browser 3/3 pass, LCP 759 ms locally
- 2026-12-02 · quote picker (#10): `src/pick.js` with `pickIndex` and `nextIndex`, unit and property tests · pick tests 24/24 pass, mutation 13/13 killed (100%) on `src/pick.js`, planted bug (`k <= current`) caught by 11 tests
