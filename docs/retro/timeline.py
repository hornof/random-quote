"""Retrospective timing for random-quote: where the time went, per phase.

Sources: .apb/events.jsonl (every turn, tool call and agent start/stop) and GitHub Actions runs.
Usage: python3 timeline.py <repo dir> <runs.json>
  runs.json: gh run list --limit 200 --json databaseId,workflowName,headBranch,event,createdAt,updatedAt,status,conclusion
Buckets (minutes, overlapping work is counted in each bucket it touches, so buckets don't add up to wall time):
  wall          phase start to end
  human_hold    from a turn ending with the ball with the human, to the next message or wake-up
  orch_turns    orchestrator turns: prompt to Stop
  builder       builder agents, first to last event
  reviewer      reviewer agents, first to last event
  ci            GitHub Actions CI and Deploy runs (created to updated)
"""
import json
import sys
from datetime import datetime, timezone

repo, runs_file = sys.argv[1], sys.argv[2]


def t(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


events = [json.loads(line) for line in open(f"{repo}/.apb/events.jsonl")]
for e in events:
    e["t"] = t(e["time"])
events.sort(key=lambda e: e["t"])

# Phase boundaries (UTC): each phase ends at the exact merge time of the PR that closes it, except
# phase 5 (cards), which ends when the first builds started.
PHASES = [
    ("1 Setup (repo, board, account)", "2026-12-02T06:57:45Z", "2026-12-02T07:10:15Z"),
    ("2 PRD (gate 1)", "2026-12-02T07:10:15Z", "2026-12-02T07:34:27Z"),
    ("3 TDD (gate 2)", "2026-12-02T07:34:27Z", "2026-12-02T07:52:09Z"),
    ("4 CI + hosting + setup check", "2026-12-02T07:52:09Z", "2026-12-02T08:24:32Z"),
    ("5 Cards", "2026-12-02T08:24:32Z", "2026-12-02T08:28:30Z"),
    ("6 Build #10 + #11 (parallel)", "2026-12-02T08:28:30Z", "2026-12-02T08:59:00Z"),
    ("7 Build #12 the page", "2026-12-02T08:59:00Z", "2026-12-02T16:40:21Z"),
    ("8 Rollback trial", "2026-12-02T16:40:21Z", "2026-12-02T16:58:56Z"),
    ("9 Build #13 smoke test", "2026-12-02T16:58:56Z", "2026-12-02T17:47:21Z"),
]


# Everything is cut off at the last phase's end, so later sessions don't change the numbers.
END = t(PHASES[-1][2])
events = [e for e in events if e["t"] <= END]


def overlap(a0, a1, b0, b1):
    lo, hi = max(a0, b0), min(a1, b1)
    return max(0.0, (hi - lo).total_seconds() / 60)


# Intervals per bucket.
human, orch = [], []
open_turn = None
hold_start = None
for e in events:
    ev = e["event"]
    if ev == "UserPromptSubmit":
        if hold_start is not None:
            human.append((hold_start, e["t"]))
            hold_start = None
        if open_turn is None:
            open_turn = e["t"]
    elif ev == "Stop" and "sent_back" not in e:
        if open_turn is not None:
            orch.append((open_turn, e["t"]))
            open_turn = None
        if e.get("holder") == "human":
            hold_start = e["t"]
if hold_start is not None:
    human.append((hold_start, END))

# The owner slept ~7 h during phase 7. By the owner's choice, any single wait over 2 h counts as CAP
# minutes, and the same time comes off the phase's wall time (reported as "adjusted").
CAP = 5
SLEEPS = [(a, b) for a, b in human if (b - a).total_seconds() > 2 * 3600]

agents = {}
for e in events:
    aid = e.get("agent_id")
    typ = e.get("agent_type") or ""
    if not aid:
        continue
    a = agents.setdefault(aid, {"type": typ, "start": e["t"], "end": e["t"]})
    a["type"] = a["type"] or typ
    a["end"] = max(a["end"], e["t"])
builders = [(a["start"], a["end"]) for a in agents.values() if a["type"].endswith("builder")]
reviewers = [(a["start"], a["end"]) for a in agents.values() if a["type"].endswith("reviewer")]

runs = json.load(open(runs_file))
ci = [(t(r["createdAt"]), t(r["updatedAt"])) for r in runs if r["workflowName"] in ("CI", "Deploy")]

rows = []
for name, s, e in PHASES:
    p0 = t(s)
    p1 = t(e) if e else END
    slept = sum(overlap(a, b, p0, p1) for a, b in SLEEPS)
    capped = min(slept, CAP) if slept else 0
    row = {"phase": name, "wall": (p1 - p0).total_seconds() / 60 - slept + capped}
    for key, ivs in (("human_hold", human), ("orch_turns", orch), ("builder", builders), ("reviewer", reviewers), ("ci", ci)):
        # Merge overlapping intervals first, so parallel agents count once per bucket.
        clipped = sorted((max(a, p0), min(b, p1)) for a, b in ivs if b > p0 and a < p1)
        merged = []
        for a, b in clipped:
            if merged and a <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], b))
            else:
                merged.append((a, b))
        row[key] = sum((b - a).total_seconds() / 60 for a, b in merged)
        if key == "human_hold":
            row[key] = row[key] - slept + capped
    rows.append(row)

import re
CATS = [
    ("tests", re.compile(r"vitest|playwright|stryker|npm (run )?test|npm run (perf|mutate|smoke)|scripts/(perf|smoke)\.mjs")),
    ("git+gh", re.compile(r"^\s*(git|gh)\b")),
    ("install+build", re.compile(r"npm ci|npm install|npm run build|scripts/build")),
]
print("Agent time split (minutes): command time by kind; the rest of each agent's span is thinking and writing.")
for kind in ("builder", "reviewer"):
    span = sum((a["end"] - a["start"]).total_seconds() / 60 for a in agents.values() if a["type"].endswith(kind))
    by = {c: 0.0 for c, _ in CATS}
    by["other"] = 0.0
    for e in events:
        if not (e.get("agent_type") or "").endswith(kind) or "duration_ms" not in e:
            continue
        cmd = e.get("command", "")
        m = next((c for c, rx in CATS if rx.search(cmd)), "other")
        by[m] += e["duration_ms"] / 60000
    cmd_total = sum(by.values())
    print(f"  {kind:9} span {span:5.0f}  " + "  ".join(f"{c} {v:4.0f}" for c, v in by.items())
          + f"  thinking+writing {span - cmd_total:5.0f}")
print()
cols = ["wall", "human_hold", "orch_turns", "builder", "reviewer", "ci"]
print(f"{'phase':34}" + "".join(f"{c:>11}" for c in cols))
for r in rows:
    print(f"{r['phase']:34}" + "".join(f"{r[c]:11.0f}" for c in cols))
tot = {c: sum(r[c] for r in rows) for c in cols}
print(f"{'TOTAL':34}" + "".join(f"{tot[c]:11.0f}" for c in cols))
print(f"\nagents: {sum(1 for a in agents.values() if a['type'].endswith('builder'))} builder runs, "
      f"{sum(1 for a in agents.values() if a['type'].endswith('reviewer'))} reviewer runs; data up to {END.isoformat()}")
json.dump(rows, open(runs_file.replace("runs.json", "phases.json"), "w"), indent=1, default=str)
