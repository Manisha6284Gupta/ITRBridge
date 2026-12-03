# Brief — UX-2 (U003, mobile, touch, keyboard, focus, screen reader, reduced motion, contrast)

You are a read-only audit worker. Read first: `AGENTS.md`, `status/tasks/U003.md`, `status/audit-ui/REPORT.md` (the U001 findings, for dedupe), and this brief.

## Browser setup

- The dev server is already running at **http://localhost:4321/app**. Verify it; do not start or stop a server.
- Use **Playwright** with a fresh browser context. Do not use the `browse` MCP, the person's real browser profile, or an existing IndexedDB record.
- `@playwright/test` is installed. Write a scratch script under `status/audit-ui/scratch/ux2-*.mjs` (or use the `playwright` tool with a fresh context). No new dependencies.
- Mobile viewport: **390x844**. Use desktop 1440x900 only for keyboard/focus/contrast checks that need it.
- Save screenshots under `status/audit-ui/shots/ux2-<page>-<state>.png`. Save scratch scripts under `status/audit-ui/scratch/`.
- Never edit `src/`, `test/`, `data/` or config. Do not edit `test/e2e-ui/journey.spec.ts`; the seal step targets a removed `.seal-button` (U001 D10), so record the real behavior.

## Your scope

Mobile layout, touch targets, keyboard and focus, screen-reader labels, reduced motion and contrast.

Pages: start, resume, facts, details, questions, documents (single and batch), extraction, salary, house, other, shares, losses, business, savings, paid, regimeCompare, review, fixThese, manualReview, downloadGuide, export/seal. If a page is unreachable, record that and why; do not invent a path.

## Checks per page

- No horizontal overflow at 390x844; text wraps; no clipped content or hidden action.
- Touch targets are at least 44px (buttons, icon buttons, row add/remove, radio/checkbox labels, download link).
- Keyboard: tab order is logical; focus is visible; Enter/Space activate; Escape closes dialogs; no focus trap.
- Screen reader: icon-only buttons (trash, add, remove) have accessible names; errors are announced or associated with the field; collapsibles expose `aria-expanded`; required fields expose `aria-required`.
- Reduced motion: with `prefers-reduced-motion: reduce`, the page stays usable and no essential information is only in motion.
- Contrast: body text, help text, disabled states, error text and the primary action are readable; check the dark theme if the app offers it.
- The app must remain usable at 200% zoom or with large text if you can check it without a new tool.

Use the manual path to seed a full filing. `test/e2e-ui/journey.spec.ts` has the step sequence; copy the steps into your scratch script. The manual path is enough; the papers path needs a real AY 2025-26 Form 16, which is not in the repo.

Desktop flow, row add/remove, back/refresh and review-to-download belong to UX-1. If you notice one, note it for the orchestrator rather than duplicating a full finding.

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

`status/audit-ui/REPORT.md` already reports the review page's missing issue list (F21), the stale seal (F22), the lost reader warnings (F23), the batch drop/classifier (F6/F7), the cross-source message (F8), the hidden employer fields (F4/F5), and the capacity list (F12). If you observe the same behavior, label it `DUPLICATE of U001 <ID>` and add only the new mobile/accessibility evidence. Do not count it as a new finding.

## Output

Write **only** `status/audit-ui/UX-2.md` (plus screenshots and scratch scripts). Do not edit source, tests, data or config. Do not commit.

The file must contain:
1. A page-by-page table: page, mobile result, blockers.
2. Findings grouped **Must fix**, **Should fix**, **Nice to have**.
3. `Verdict:` one line.
4. `Not checked:` what was skipped and why.
5. Server URL, browser name/version and viewport used.

Keep the file plain English. The orchestrator will consolidate it into `UIUX-AUDIT.md` and re-check every retained finding.
