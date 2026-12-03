# Brief — UX-1 (U003, desktop flow, visibility, validation, rows, back/refresh, review-to-download)

You are a read-only audit worker. Read first: `AGENTS.md`, `status/tasks/U003.md`, `status/audit-ui/REPORT.md` (the U001 findings, for dedupe), and this brief.

## Browser setup

- The dev server is already running at **http://localhost:4321/app**. Verify it; do not start or stop a server.
- Use **Playwright** with a fresh browser context. Do not use the `browse` MCP, the person's real browser profile, or an existing IndexedDB record. A fresh `chromium.launch()` context is clean.
- `@playwright/test` is installed. Write a scratch script under `status/audit-ui/scratch/ux1-*.mjs` (or use the `playwright` tool with a fresh context). No new dependencies.
- Desktop viewport: **1440x900**. Use a separate mobile pass only if a finding needs it; UX-2 owns mobile.
- Save screenshots under `status/audit-ui/shots/ux1-<page>-<state>.png`. Save scratch scripts under `status/audit-ui/scratch/`.
- Never edit `src/`, `test/`, `data/` or config. Do not edit `test/e2e-ui/journey.spec.ts`; it is evidence, not a tool. The seal step targets a removed `.seal-button` (U001 D10), so record the real behavior.

## Your scope

Desktop flow, form visibility, validation, row add/remove, back/refresh/resume, review-to-download.

Pages: start, resume, facts, details, questions, documents (single and batch), extraction, salary, house, other, shares, losses, business, savings, paid, regimeCompare, review, fixThese, manualReview, downloadGuide, export/seal. If a page is unreachable, record that and why; do not invent a path.

## Checks per page

- Page loads with no console error and no horizontal overflow.
- Expected fields render; fields hidden for the selected form stay hidden; required markers match the real requirement.
- Inline validation appears on blur or submit; the message is plain English, next to the field, and names what to do.
- Continue blocks on an empty required field and names it.
- Add and remove rows work; destructive actions confirm; cancelling keeps data.
- Back, refresh and resume keep the answers; no stale "Confirmed" seal after an edit.
- Empty, loading and error states: no file, unsupported file, reader failure, slow parse, no result.
- Review shows unresolved warnings and failed checks; Fix these links work; Manual review reasons are readable; Download and Seal work.

Use the manual path to seed a full filing. `test/e2e-ui/journey.spec.ts` has the step sequence (PAN, facts, details, bank, salary, other, savings, paid, review, regime, fix, download). Copy the steps into your scratch script; do not run the spec as-is if it stops on the removed seal control. The manual path is enough; the papers path needs a real AY 2025-26 Form 16, which is not in the repo.

Keyboard, aria, touch, reduced motion and contrast belong to UX-2. If you notice one, note it for the orchestrator rather than duplicating a full finding.

## Evidence per finding

- Page, viewport, browser version.
- Selector or visible text.
- Screenshot path under `status/audit-ui/shots/`.
- What happened, what should happen, and a concrete reproduction (the exact steps).
- Severity: `blocking` / `high` / `medium` / `low`.
- The smallest fix.
- If the page was not reached, say so.

Do not report style or taste. Every finding needs a concrete reproduction.

## Dedupe with U001

`status/audit-ui/REPORT.md` already reports the review page's missing issue list (F21), the stale seal (F22), the lost reader warnings (F23), the batch drop/classifier (F6/F7), the cross-source message (F8), and the hidden employer fields (F4/F5). If you observe the same behavior in the browser, label it `DUPLICATE of U001 <ID>` and add only the new browser evidence (screenshot, steps, console text). Do not count it as a new finding.

## Output

Write **only** `status/audit-ui/UX-1.md` (plus screenshots and scratch scripts). Do not edit source, tests, data or config. Do not commit.

The file must contain:
1. A page-by-page table: page, desktop result, blockers.
2. Findings grouped **Must fix**, **Should fix**, **Nice to have**.
3. `Verdict:` one line.
4. `Not checked:` what was skipped and why.
5. Server URL, browser name/version and viewport used.

Keep the file plain English. The orchestrator will consolidate it into `UIUX-AUDIT.md` and re-check every retained finding.
