# FACTS-2 — no empty section may be skipped

## Why

The founder tested the four facts choices and found two defects:

1. **The app lets a person go on without filling the steps their answer opened.**
   Choose Salary, enter no employer and no salary, keep pressing Continue, and the
   app still builds a return with zero salary and says nothing. The same holds for
   the house property and shares steps. That breaks the rule that nothing is
   silent: an answer that says "I have this income" must not be dropped.

2. **The professional answer is ignored by the business checks.**
   `src/ui/session/checks/business.ts:16` and the last guard at
   `src/ui/scenes/_runner.tsx:770` look only at `facts.business === true`. A
   person who picks Professional (44ADA) and leaves the business step empty gets
   a return with the consulting income missing, with no message.

FACTS-1 (the four choices) is uncommitted on disk. Do not redo it. Do not widen
this brief.

## Root cause

`src/ui/scenes/section/index.tsx:2139` lets an untouched section go when it can
be empty:

```ts
if (spec.canBeEmpty && !started && found.length === 0) {
  setError(null);
  onNext();
  return;
}
```

`found` is the section's own rule list. Salary, house and shares return no issue
when they are empty, so the step is saved as done with nothing in it. The build
then has no backstop for them.

`checkLosses` already shows the right shape:

```ts
if ((answers.losses ?? []).length === 0 && facts?.carriedLoss === true) {
  issues.push({
    fieldId: 'losses',
    message: 'You said you have a loss carried forward, but the losses screen has no row. Add it, or go back and change that fact.',
  });
}
```

Copy that shape for salary, house and shares, and widen business to professional.
One rule source, so the section Continue and the last guard say the same words.

## What to change

### 1. The facts type reaches the checks

`src/ui/session/checks.ts:23` — widen the `facts` pick to
`'business' | 'professional' | 'salary' | 'house' | 'shares' | 'carriedLoss'`.
Pass it to `checkSalary`, `checkHouseProperty`, `checkBusiness` and the shares
path of `checkOtherSources`.

### 2. Each check reports an empty step the facts called for

Add, as the first issue in each list, in the same words as the existing losses
message:

- `src/ui/session/checks/salary.ts` — `facts.salary === true` and
  `salaryRowsFromFlat(answers).length === 0`:
  field `salaryRows`, message
  "You said you have a salary or a pension, but the salary screen has no employer. Add one, or go back and change that fact."
- `src/ui/session/checks/houseProperty.ts` — `facts.house > 0` and no house row:
  field `houseProperties`, message
  "You said you rent out a property or pay a home loan, but the house property screen has no entry. Add it, or go back and change that fact."
- `src/ui/session/checks/otherSources.ts` (the `shares` path only, not `other`) —
  `facts.shares === true` and `(answers.shareSales ?? []).length === 0`:
  field `shareSales`, message
  "You said you sold shares or mutual funds, but the shares screen has no sale. Add it, or go back and change that fact."
- `src/ui/session/checks/business.ts:16` — `facts.business === true ||
  facts.professional === true`, keep the existing message and field
  `businessKind`.

Nothing fires when the fact is false, `'unsure'`, or absent. A section that may
legitimately be empty (savings, paid, other) keeps no new rule.

### 3. The last guard mirrors all four

`src/ui/scenes/_runner.tsx:770-779` — replace the two ad-hoc checks with the same
four rules, or better, read the first issue from `sectionIssues` for the steps
the plan holds. The message the person sees must be the same as the Continue
message. Keep the existing facts `stop` refusal and the paused-section strip
before it. Do not add a guard for `details`, `savings`, `paid` or `other`: that
is wider than this brief and would break sessions that are legitimately empty
there.

## Tests first

- One test per new rule in the matched test file beside each check (salary,
  house, shares, business). Facts say yes, answers are empty: one issue, the
  field and the exact message. Facts false or `'unsure'`: no issue.
- `Professional` with no business answer: one issue with the business message
  (this is the founder's second finding).
- Section screen: press Continue on an empty Salary step with `salary: true` in
  facts: the message shows, the step is not saved, the screen does not move on.
- Runner: building with `salary: true` and no salary row shows the same message
  and builds no result. Same for `professional: true` with no business answer.
- The loss guard test that exists must stay green.
- `npx tsc --noEmit`, then the full `npx vitest run --maxWorkers=2`.

## Manual check

Dev server `http://localhost:4321`, start over, About you → Questions, choose
Salary, then try to reach Summary without entering an employer:

1. Press Continue on the empty Salary step. It must show the message and stay.
2. Use the steps in the side rail to reach Your tax. The build must refuse with
   the same message, and nothing may be downloadable.
3. Repeat with Professional and an empty business step.
4. Choose Retired: both steps stay locked and no new message appears.

Save the shots as `status/audit-e2e/shots/empty-*`.

## Out of scope

- No change to the four choices, their copy or their locks (FACTS-1).
- No change to the audit profiles, the plan cards or the old-regime question.
- No tax rule, no dependency, no new screen.
- No commit and no push. The founder tests first.
- `AGENTS.md` and `opencode.json` stay out of any commit.

## Hand-off

One fresh worker, failing tests first, then the code, then one read-only reviewer
over the whole diff, then the orchestrator's own `tsc` and full suite. Write
`status/tasks/FACTS-2-status.md` with the two founder findings, the files, the
tests, the manual results, the reviewer session id and any follow-ups. Report to
the orchestrator. Do not commit.
