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

## 2026-12-01: TDD approved (gate 2)
- [PR #7](https://github.com/hornof/random-quote/pull/7). A static page on GitHub Pages: one HTML file of about 10 KB with the quotes inlined, no framework, no server, $0.
- GitHub Pages has no PR previews, so the site deploys from a `gh-pages` branch, with a preview folder per PR. The main deploy is set to leave those folders alone, or every merge would wipe them.
- Review caught that the planned 300-character quote limit would push the button off a phone screen; it's 200, with a test at the limit.
- Testing only the picker function would miss a page that always opens on the same quote, so 30 real page loads must show at least 2 quotes.
- GitHub Pages' publish time isn't ours to control: the live check waits up to 30 minutes and only logs the time, instead of failing at 10.

## 2026-12-02: Build
- Four cards: #10 the quote picker and #11 the quotes, built in parallel; then #12 the page; then #13 the live smoke test.
- Review caught real bugs: Emerson's quote sat under "Attributed" on Wikiquote, so it was swapped; previews showed GitHub's test-merge commit, not the PR's; a mutation run never tested anything, because Stryker's sandbox changed the page template.
- The two rollback PRs (#17, #18) were made with `gh pr revert` during the outage and started no workflows at first. #17's quick set ran once Actions caught up; #18's CI ran only after it merged.
- GitHub's Webhooks and Actions outage, from 08:26 Pacific, blocked CI on the last PRs. The owner chose to merge the two rollback PRs on main's earlier full run of the exact same tree, and #13 on a full CI run done locally.

## 2026-12-02: Live
- Live at https://hornof.github.io/random-quote/: 20 sourced quotes, the "Another quote" button, dark mode, and LCP about 0.6–0.9 s.
- The rollback trial worked: reverting the page took the live site back to "Coming soon" within about a minute, and reverting the revert brought it back.
- The run took 244 minutes, counting the owner's overnight sleep as 5. About a third of it was the project waiting on the owner (gates, decisions and merges), not a measure of the owner's effort. See [retro/timing.md](retro/timing.md).

