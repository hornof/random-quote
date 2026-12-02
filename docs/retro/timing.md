# random-quote: where the time went

The final numbers for the apb test run that built random-quote, for the retrospective. The owner found the run far too slow and wants the next one shortened drastically. Ideas so far: one browser, no phone layout, maybe a project that isn't a website. This file is the evidence for that discussion.

Measured by [`timeline.py`](timeline.py) from `.apb/events.jsonl` (every turn, shell command and agent start and stop) and the GitHub Actions run history, up to the last merge (PR #19, 2026-12-02 09:47 Pacific).

## Per phase (minutes)

Each phase ends at the merge that closes it.
- The buckets overlap. CI can run while a reviewer works, and the owner can be "up" while a builder runs. So rows don't add up to wall time.
- "Owner's turn" runs from a turn that handed the owner the ball to the owner's next message or GitHub action.
- About 7 hours of the owner sleeping, in phase 7, counts as 5 minutes, by the owner's choice.

| Phase | Wall | Owner's turn | Orchestrator turns | Builders | Reviewers | CI |
|---|---|---|---|---|---|---|
| 1 Setup: repo, board, Claude's account | 13 | 1 | 4 | 0 | 0 | 0 |
| 2 PRD (gate 1) | 24 | 14 | 7 | 0 | 4 | 0 |
| 3 TDD (gate 2) | 17 | 7 | 6 | 0 | 4 | 0 |
| 4 CI, hosting and setup check | 32 | 7 | 11 | 0 | 5 | 10 |
| 5 Cards | 4 | 2 | 2 | 0 | 0 | 1 |
| 6 Build #10 picker and #11 quotes (parallel) | 30 | 7 | 5 | 14 | 6 | 22 |
| 7 Build #12, the page (sleep adjusted) | 58 | 31 | 4 | 26 | 5 | 24 |
| 8 Rollback trial | 18 | 8 | 7 | 0 | 7 | 15 |
| 9 Build #13, live smoke test | 47 | 5 | 6 | 18 | 5 | 7 |
| **Total** | **244** | **81** | **53** | **59** | **36** | **80** |

That's 4 builder runs and 10 reviewer runs: every PR, including docs and reverts, got a review.

## Inside the agents' time (minutes)

| | Span | Tests | git and gh | Other commands | Thinking, writing, waiting |
|---|---|---|---|---|---|
| Builders | 61 | 4 | 2 | 5 | 51 |
| Reviewers | 36 | 1 | 2 | 1 | 33 |

Caveat: builders ran their long test suites as background commands. Those log almost no time, and web lookups aren't logged at all, for example confirming the 20 quote sources on Wikiquote. So "Tests" is a floor, and part of the 51 minutes is waiting on those background runs.

## Where it went, in short

- **The owner's turn is a third of the run** (81 of 244 minutes):
  - every gate, decision and merge waits on the owner;
  - 11 PRs each needed a merge;
  - about 15 questions went to the owner: PRD and TDD decisions, review Decisions, three merge-without-CI calls and the stuck card.
- **Process overhead is about the same size as building:**
  - phases 1–5 and 8 (setup, PRD, TDD, CI and hosting, cards, rollback trial) took 108 wall minutes;
  - the three build phases (four cards) took 135;
  - nothing a visitor sees came out of the first group.
- **Reviews:** 36 minutes of reviewer time across 10 rounds, plus the fix rounds they caused. They also caught real bugs:
  - a 300-character quote limit that broke the phone layout;
  - a misattributed Emerson quote;
  - a preview deploy that showed the wrong commit;
  - a mutation run that never tested anything.
- **CI ran 80 minutes of wall time,** mostly alongside other work. The three browsers at two widths and the mutation testing are the heavy parts.

## Process problems and what each cost

| Problem | Cost | Where it's written up |
|---|---|---|
| The watcher missed a second CI run on the same PR, so the owner had to ask "done?" | about 5 min of owner wait | coordination #2; hornof/apb#211 |
| The cards step was skipped after the TDD, so the board looked finished for about an hour | confusion, not minutes | coordination #2 |
| The rollback trial was planned on a README change, which can't show on the page | one decision, then two extra PRs after #12 | TDD Decision 19 |
| A browser install hung in CI | about 12 min | PR #14 |
| A brief told a builder to force-push, and the deny list rightly blocked it | about 1 min | PR #14 |
| GitHub's Webhooks and Actions outage, 08:26 to after 09:47 | a card moved by hand; no CI on PRs #17–#19; 3 merge-without-CI decisions; one full CI run done locally; about 40 min | PRs #17, #18, #19 |
| End-of-turn hook checks sent turns back (wording, missing replies, assignees) | many small round trips | throughout |

## Not measured

- How long each of the owner's GitHub actions took, apart from the wait.
- Time spent in the browser on the early looks.
- Thinking time split from writing time inside an agent.

— Claude (orchestrator)
