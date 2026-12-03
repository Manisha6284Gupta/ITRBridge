# UIUX-1-W2 status

## Scope completed

- **UX1-2:** `visibleWhen` is parsed before the rows return and included in the rows result. The existing earlier-field validation is unchanged. Donations is hidden until `savingsHasDonations === 'yes'`.
- **M3:** In the existing `@media (max-width: 48rem)` block, `.pill-select` now wraps and has `max-width: 100%`.
- **M1:** In the same phone block, `.review__hero` now uses `grid-template-columns: 1fr`.

No other row field or approved finding was changed. No commit or push was made.

## Files

- `src/ui/session/sections.ts`
- `src/ui/theme/app.css`
- `test/ui/scenes/section/savings-details.test.tsx`
- `test/ui/theme/app-css.test.ts`
- `status/tasks/UIUX-1-W2.md` (this status file)

`AGENTS.md` and `opencode.json` were not touched.

## Tests

- `npx vitest run test/ui/scenes/section/savings-details.test.tsx test/ui/theme/app-css.test.ts` — **31 passed**.
- `npx vitest run test/ui/session/sections.test.ts` — **13 passed**, including the existing earlier-field validation.
- `npx tsc --noEmit` — **passed** on the final run.
- `npx vitest run` — **163 test files passed, 1 skipped; 1,931 tests passed, 1 skipped**.
- `git diff --check` on the four implementation/test files — **passed**.

The first type check and full-suite run overlapped W1's unfinished download-guide changes and failed there. Both passed on the final runs after those W1 changes were complete.

## Reviewer

- One read-only general reviewer subagent.
- Session ID: `ses_dd3fba864ffe5mIqwg7N15odZy`.
- In-scope findings: **none**.
- Out-of-scope follow-ups: **none**.
- Fixes after review: **none needed**.
- Verdict: **ship**.

## Not checked

- No real-browser or screenshot check was done because this worker's allowed files did not include screenshots or browser-check output. The phone rules are covered by the requested CSS string test only.
