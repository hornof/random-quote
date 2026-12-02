# random-quote: where the time went

The final numbers for the apb test run that built random-quote, for the retrospective. The owner found the run far too slow and wants the next one shortened drastically. Ideas so far: one browser, no phone layout, maybe a project that isn't a website. This file is the evidence for that discussion.

Measured by [`timeline.py`](timeline.py) from `.apb/events.jsonl` (every turn, shell command and agent start and stop) and the GitHub Actions run history, up to the last merge (PR #19, 2026-12-02 09:47 Pacific).

## Per phase (minutes)

Each phase ends at the exact merge time of the PR that closes it, except phase 5 (cards), which ends when the first builds started. Everything after the last merge is cut off, so reruns give the same numbers.
- The buckets overlap. CI can run while a reviewer works, and the owner can be "up" while a builder runs. So rows don't add up to wall time.
- "Owner's turn" runs from a turn that handed the owner the ball to the owner's next message or the next automatic wake-up (usually the owner's merge or comment). It is time the project waited on the owner, not a measure of the owner's effort: it covers reading and deciding, and any time away from the screen.
- About 7 hours of the owner sleeping, in phase 7, counts as 5 minutes, by the owner's choice.

| Phase | Wall | Owner's turn | Orchestrator turns | Builders | Reviewers | CI |
|---|---|---|---|---|---|---|
| 1 Setup: repo, board, Claude's account | 12 | 1 | 3 | 0 | 0 | 0 |
| 2 PRD (gate 1) | 24 | 14 | 8 | 0 | 4 | 0 |
| 3 TDD (gate 2) | 18 | 7 | 6 | 0 | 4 | 0 |
| 4 CI, hosting and setup check | 32 | 7 | 11 | 0 | 5 | 10 |
| 5 Cards | 4 | 2 | 2 | 0 | 0 | 1 |
| 6 Build #10 picker and #11 quotes (parallel) | 30 | 7 | 5 | 14 | 6 | 22 |
| 7 Build #12, the page (sleep adjusted) | 56 | 29 | 4 | 26 | 5 | 22 |
| 8 Rollback trial | 19 | 8 | 7 | 0 | 5 | 16 |
| 9 Build #13, live smoke test | 48 | 6 | 6 | 18 | 7 | 8 |
| **Total** | **244** | **81** | **53** | **59** | **36** | **80** |

That's 4 builder runs and 10 reviewer runs. Every PR except #3 (Setup) got a review, docs and reverts included.

## Inside the agents' time (minutes)

| | Span | Tests | git and gh | Other commands | Thinking, writing, waiting |
|---|---|---|---|---|---|
| Builders | 61 | 4 | 2 | 5 | 51 |
| Reviewers | 36 | 1 | 2 | 1 | 33 |

Caveat: builders ran their long test suites as background commands. Those log almost no time, and web lookups aren't logged at all, for example confirming the 20 quote sources on Wikiquote. So "Tests" is a floor, and part of the 51 minutes is waiting on those background runs.

## Where it went, in short

- **About a third of the run was the project waiting on the owner** (81 of 244 minutes, with the overnight sleep counted as 5). It comes from the number of hand-offs, so the fix is fewer of them, not a faster owner:
  - every gate, decision and merge waits on the owner;
  - 11 PRs each needed a merge;
  - about 15 questions went to the owner: PRD and TDD decisions, review Decisions, three merge-without-CI calls and the stuck card.
- **Process overhead is about the same size as building:**
  - phases 1–5 and 8 (setup, PRD, TDD, CI and hosting, cards, rollback trial) took 109 wall minutes;
  - the three build phases (four cards) took 134;
  - nothing a visitor sees came out of the first group.
- **Reviews:** 36 minutes of reviewer time across 10 rounds, plus the fix rounds they caused. They also caught real bugs:
  - a planned 300-character quote limit that would have pushed the button off a phone screen, caught at TDD review;
  - a misattributed Emerson quote;
  - a preview deploy that showed the wrong commit;
  - a mutation run that never tested anything.
- **CI ran 80 minutes of wall time,** mostly alongside other work. The three browsers at two widths and the mutation testing are the heavy parts.

## Process problems and what each cost

| Problem | Cost | Where it's written up |
|---|---|---|
| The watcher missed a second CI run on the same PR, so the owner had to ask "done?" | about 5 min of owner wait | coordination #2; hornof/apb#211 |
| The cards step was skipped after the TDD, so the board looked finished for about 35 minutes | confusion, not minutes | coordination #2 |
| The rollback trial was planned on a README change, which can't show on the page | one decision, then two extra PRs after #12 | TDD Decision 19 |
| A browser install hung in CI | about 12 min | not written up (orchestrator session only) |
| A brief told a builder to force-push, and Claude Code's safety check rightly blocked it | about 1 min | not written up (orchestrator session only) |
| GitHub's Webhooks and Actions incident (githubstatus.com, opened 08:26 Pacific, still open after 09:47); Actions was partly, then mostly, down | a card moved by hand; no full CI run on #17, and no CI before merge on #18 and #19; 3 merge-without-CI decisions; one full CI run done locally; about 40 min (an estimate, not measured) | PRs #17, #18, #19 |
| End-of-turn hook checks sent turns back (wording, missing replies, assignees) | many small round trips | throughout |

## Not measured

- How long each of the owner's GitHub actions took, apart from the wait.
- Time spent in the browser on the early looks.
- Thinking time split from writing time inside an agent.
- The CI column includes cancelled runs, and #18's catch-up runs that fired after it merged (in phase 9). The effect is a few minutes.

— Claude (orchestrator)
