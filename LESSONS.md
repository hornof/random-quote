# Lessons

What debugging and testing taught, written as it happens. Each lesson that becomes a rule also goes in CLAUDE.md.

- 2026-12-02 · A step's `env:` can't override `GITHUB_SHA` (or other `GITHUB_*` defaults): the runner sets them, so the PR preview kept showing GitHub's test-merge commit. Pass your own variable (`BUILD_SHA`) and check out `github.event.pull_request.head.sha`. Also: the fix was marked done in PR #8 without looking at a preview, and the PR #9 review caught it. Check a deploy change on the deployed page, not just in the workflow file.

