# FACTS-1 status — four income choices, nothing open by default

## Result

Done on disk for the founder to test. Not committed and not pushed, as the brief
asks. `npx tsc --noEmit` is clean and the full unit suite is green.

## What changed

- The income question now offers exactly four choices: Professional (consultant,
  architect, doctor), Business (shop, trading, manufacturing), Salary (a salaried
  job or pension) and Retired or no source of income. The old Both and No source
  of income choices are gone from the data, the copy and the screen.
- `FilingFacts` has a new `salary: boolean`. Each choice writes all three flags,
  so picking a different choice clears the previous one.
- Locks in `lockedByFacts`: Salary opens only on `facts.salary === true`; Business
  opens on `facts.business === true || facts.professional === true`; an `unsure`
  answer opens neither; no choice (`facts === null`, or all flags false) locks
  both. Other sections keep their old locks.
- `sectionPlan` now includes the Business screen for Professional too, so the
  walk plan and the locks agree.
- Old saved records without `salary` load with `salary: false`, so a record with
  no choice cannot open Salary. Salary answers on such a record become paused,
  which is loud, not silent.
- The two examples are announced to screen readers as the radio's description
  (`aria-describedby`), not hidden behind a one-word name.

## Files

- `data/ui/facts.en.json` — the four income choices.
- `data/ui/copy.en.json` — labels, examples, answer sentences, unlock sentences.
- `src/ui/session/copy.types.ts` — regenerated with `npm run copy:types`.
- `src/ui/session/record.ts` — `FilingFacts.salary`.
- `src/ui/session/store.ts` — old record default `salary: false`.
- `src/ui/session/journey.ts` — `lockedByFacts` and the `sectionPlan` Business
  filter.
- `src/ui/scenes/facts/index.tsx` — `incomeState`, `incomePatch`, icons,
  answered tracking, answer/status/unlock text, examples, `BASE`.
- `src/ui/scenes/_runner.tsx` — `EMPTY_FACTS.salary`.
- Tests: `test/ui/scenes/facts/index.test.tsx`,
  `test/ui/session/journey.test.ts`, `test/ui/session/store.test.ts`, plus
  `salary: false` in the existing fixtures in `test/ui/scenes/runner.test.tsx`,
  `test/ui/scenes/resume/index.test.tsx`,
  `test/ui/scenes/downloadGuide/index.test.tsx`,
  `test/ui/session/form.test.ts`, and the marker fixture in
  `test/ui/components/LedgerPanel.test.tsx`.

## Tests

Written first, then the code. New coverage:

- facts screen: four choices render with the two examples; nothing is selected
  before a choice; each choice writes the right three flags; a different choice
  clears the previous one.
- journey: Salary opens only for Salary; Business opens for Business and
  Professional; `unsure` opens neither; no choice and `facts === null` lock both;
  `sectionPlan` includes Business for Professional.
- store: an old record without `salary` loads with `salary: false` and Salary
  locked.
- Existing assertions that encoded the old "professional opens salary" rule were
  updated (journey and runner helpers now choose Salary when a test needs the
  Salary screen).

Checks run:

- `npx tsc --noEmit` — clean.
- Targeted facts / journey / store — 87 passed before the reviewer fixes; 88
  passed after.
- Full `npx vitest run --maxWorkers=2` — 1,999 passed, 1 skipped (2,000 total).
- `npm run copy:types` — 1,381 keys regenerated.

## Manual check

Dev server at `http://localhost:4321`, fresh session, About you → Questions.
Observed section states in the journey rail:

| Choice | Salary | Business | Shot |
|---|---|---|---|
| No choice | locked | locked | `status/audit-e2e/shots/facts-none.png` |
| Salary | open | locked | `status/audit-e2e/shots/facts-salary.png` |
| Business | locked | open | `status/audit-e2e/shots/facts-business.png` |
| Professional | locked | open | `status/audit-e2e/shots/facts-professional.png` |
| Retired | locked | locked | `status/audit-e2e/shots/facts-retired.png` |

Repeat at 390×844 for the facts screen:
`status/audit-e2e/shots/facts-mobile-none.png` and
`status/audit-e2e/shots/facts-mobile-salary.png` (Salary open, Business locked).

Each settled card showed the expected sentence, status and unlock line; the
desktop and mobile layouts keep the four choices readable with the examples under
Professional and Business. No return was downloaded.

## Reviewer

One read-only reviewer over the whole diff: session
`ses_dca83ab14ffer4TflDniHPEyeP`.

Findings and what was done:

1. **Professional income silently dropped if the Business screen is skipped** —
   the compile guard in `_runner.tsx` and `checks/business.ts` only look at
   `facts.business === true`. Real gap, but outside this brief's files and
   behaviour; recorded below as a founder follow-up, not changed here.
2. **`sectionPlan` used only `facts.business`** — fixed: Professional now adds
   the Business screen to the plan, with a test.
3. **Examples not announced to screen readers** — fixed: the radio keeps a short
   name and the example is its `aria-describedby`.
4. **No test proved a new choice clears the old flags** — fixed with a test that
   starts from `salary: true` and picks Retired, checking all three flags become
   false.
5. **LedgerPanel fixture masked the real lock state** — fixed: the marker test
   builds its plan from a Professional session so the one locked row is real.
6. **Old "Both" records display only Professional** — the known two-source gap;
   recorded below.

The reviewer found no broken callers of the new required field, no leftover old
choice keys, and no store/first-load defect.

## Follow-ups for the founder (outside this brief)

- Professional income is dropped without a word when the Business screen is left
  empty. The compile guard (`src/ui/scenes/_runner.tsx`) and
  `src/ui/session/checks/business.ts` should treat
  `business === true || professional === true` the same way. This predates the
  task but the new Professional choice makes it reachable.
- Salary + business in one return (the four-choice model cannot express it).
- Salary + professional in one return.
- Business + professional in one return (the old "Both" choice).
- Old saved records that still hold `business: true` and `professional: true`
  show as Professional only, and choosing Business clears the professional flag.
- Old Professional records that already had salary answers load with
  `salary: false`, so those Salary answers become paused.
- The old-regime lock on a belated return (separate audit finding).
- The post-download reset seen in P1.2 (separate audit finding).

## Notes

- `AGENTS.md` and `opencode.json` were already modified before this task and were
  not touched; they are not part of this change.
- I did not create any of the repo-root scratch files (`cont.txt`, `facts2.txt`,
  `facts3.txt`, `fs.txt`, `pd.txt`, `pd2.txt`, `prof.txt`, and the others in
  `git status`). They were already there, so I left them alone.
- The dev server was already running; I did not start or stop it.
