# random-quote: how it was built

The history of this project, one entry per stage, oldest first. A newcomer should be able to read it in five minutes and understand why the project looks the way it does. The PRs hold the details; this file holds the turning points.

What's worth writing down:
- **Decisions and why.** What was chosen, what was turned down, and the reason.
- **Surprises.** What turned out harder, easier or different than expected.
- **Mistakes and the fix.** What went wrong, and the rule added so it doesn't happen again.
- **Changes of mind.** A feature that moved to later, a requirement that was dropped.

What isn't: routine progress ("wrote tests, they pass"), anything the board or the PR list already shows.

## 2026-12-01: Setup
- Repo and board created. PRD input: https://github.com/hornof/random-quote/issues/1

## 2026-12-01: PRD approved (gate 1)
- [PR #5](https://github.com/hornof/random-quote/pull/5). No technical uncertainties: `hornof.github.io` has no custom domain, so the address is exactly as asked.
- The mockups drew two downloaded fonts, which would have broken the page's 50 KB limit on their own. The owner chose the device's own fonts instead.
- The PRD said the quote is centered, while the phone mockups lined it up on the left; it's left on phones and centered on wide screens, as drawn.
- Many popular quotes are credited to the wrong person, so Claude drafts the list from authors who died before 1930, each with a recorded source, for the owner to review.
- The load-time goal became under 1.5 s on Lighthouse's simulated slow 4G (not 1 s), an estimate the TDD can tighten once there's a page to measure.
