---
name: phase-workflow
description: Use at the start and end of every Aurelia Cove Resort task. Enforces the phase-by-phase process and the required report format from CLAUDE.md.
---

# Phase workflow

1. Read `CLAUDE.md` and `docs/PLAN.md`; find the current phase. Never start the next phase before the owner verifies the current one.
2. Inspect the repo first. Say which files you will create/change and why.
3. Implement one small task. No mock data once an API exists; no buttons that do nothing.
4. Run `npm run lint`, `npm run typecheck`, `npm test` from the repo root. Fix failures before continuing.
5. Business decisions about money, dates, cancellation or guest privacy: ask the owner one clear question; do not invent policy.
6. Update `docs/PLAN.md` checkboxes and any affected doc (API/DATABASE/BOOKING-FLOW).
7. Reply with: **Completed, Files changed, Commands (with working dir), Verification, Manual test, Next step, Known issue.**
