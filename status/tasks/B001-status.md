# B001 status — IFSC lookup on bank details

## Files changed (B001 only)

New:
- `src/ui/session/ifsc.ts` — `validIfsc`, `cachedIfsc`, `lookupIfsc`, `clearIfscCache`. Calls `https://ifsc.razorpay.com/{IFSC}` with a 5-second `AbortController`, shares one in-flight request per code, and keeps found / not-found answers for the page session. Network errors, 5xx and unreadable bodies become `unavailable` and are not cached.
- `src/ui/components/IfscStatus/index.tsx` — the checking / found / not-found / unavailable line: spinner or icon, `role="status"` or `role="alert"`, green / red / amber.
- `test/ui/session/ifsc.test.ts` — cache, 404, network error, 5-second timeout, and one-request-for-two-callers.
- `test/ui/components/IfscStatus.test.tsx` — each state, its words, its role and its icon.

Modified:
- `src/ui/scenes/section/index.tsx` — blur-only trigger for a valid IFSC; state keyed by field id **and** code; edit clears the state; empty `bankName` is filled from `BANK` and a typed name is left alone; privacy line under the bank accounts; status under the input; Continue blocks on not-found and on a check still running; `formatMessage` uses `validIfsc`; `bankRowReady` and `detailsAreComplete` treat a cached 404 as not complete.
- `data/ui/copy.en.json` — added `section.details.ifscChecking`, `.ifscFound`, `.ifscNotFound`, `.ifscUnavailable`, `.ifscPrivacy`; removed the old `section.details.ifscVerified` (nothing else used it).
- `src/ui/session/copy.types.ts` — regenerated with `npm run copy:types`.
- `src/ui/theme/app.css` — `.section__ifsc-status`, `.section__ifsc-spinner`, `ifsc-spin`, `.section__ifsc-privacy`, reduced-motion rules.
- `test/ui/scenes/section/details.test.tsx` — replaced the old format-valid assertion and added the IFSC cases.
- `test/e2e-ui/journey.spec.ts` — `mockIfsc` route for every test that fills an IFSC, and the found-text assertion.

The working tree also has unrelated changes from other work (AGENTS.md, opencode.json, CollapsibleCard files, several other section tests, and existing `.section__remove` / `.collapsible-card__*` hunks in `app.css`, `section/index.tsx` and `journey.spec.ts`). I did not change those.

## Tests run

- `npx tsc --noEmit` — clean.
- `npx vitest run test/ui/session/ifsc.test.ts test/ui/components/IfscStatus.test.tsx test/ui/scenes/section/details.test.tsx test/ui/scenes/section/index.test.tsx` — 4 files, 108 tests passed.
- `npx vitest run` — 163 files passed, 1 skipped; 1906 tests passed, 1 skipped.
- Playwright was not run (it needs the dev server). The e2e file now mocks the directory so it cannot call the real API when it is run.

## Self-review and reviewer findings

Reviewer session: `ses_dd4cace24ffeeiuiIrvOixkty1` (read-only subagent, B001 brief plus the listed hunks).

The reviewer found five items. All were fixed:

1. Important — one e2e test called `addBankAccount` without mocking the directory, so it would call the real API. Fix: moved `mockIfsc(page)` into `addBankAccount`; every test that fills an IFSC now uses the mock.
2. Important — lookup state was keyed by field id only, so removing an earlier bank account made the next row inherit the removed row's result (wrong bank or a stale 404). Fix: each entry now stores its code and is used only when the input still holds that code. Added the test “keeps the right result when removing a bank account shifts a row”.
3. Minor — Continue could pass while a lookup was still running. Fix: a `checking` result now blocks Continue with the checking line; a slow directory can hold the person for up to 5 seconds, after which it becomes non-blocking `unavailable`. Covered by the new test “blocks Continue while the IFSC check is still running” (pending fetch, Continue not called, checking line shown).
4. Minor — the IFSC pattern existed twice. Fix: `formatMessage` now calls `validIfsc`.
5. Minor — the status was both described by `aria-describedby` and announced by its role, so it could be read twice. Fix: `aria-describedby` carries the format error only; the status keeps `role="status"` / `role="alert"`.

My own pass also found and fixed: the About you overview counted a 404 row as complete (`detailsAreComplete` / `bankRowReady` now read the session cache), and the e2e found-text assertion replaced the removed “IFSC format valid” text.

## Open risks

- A prefilled or saved IFSC is checked only when the person blurs the field, per the brief. Opening the screen or clicking Continue does not start a lookup, so a prefilled non-existent branch is not blocked until someone blurs that field.
- After a 404 resolves, the parent has already auto-saved details as complete from the edit that made the format valid. The Section's Continue and the About you overview (on its next render) block, but the left rail can keep showing details as done until the parent renders again.
- The directory is a third-party service. Data can be stale or the service unavailable; the app then says it could not check and does not block.
- The status line sits inside the field's `<label>` (the format error already did), so its text can join the input's accessible name. The live region still announces it and `aria-describedby` no longer repeats it; the cleaner layout fix would move the live region outside the label.
- This is a branch check, not account verification. The account number and name are never sent or checked.
- The brief mentions an 80E loan row with an IFSC; `data/ui/sections/savings.en.json` has no such field today. The generic `format: "ifsc"` path is ready, but the bank card is the only live case.
- Tests use `clearIfscCache()` between cases. The production cache lives for the page session and is cleared by a reload.

No commit and no push were made.
