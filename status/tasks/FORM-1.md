# FORM-1 — check each section's rules before Continue

## Goal

Today the form only checks that required boxes are filled. Every cross-field
rule (retirement is part of the section-10 total, co-owner shares add to 100,
cash is not more than turnover, and so on) runs at compile time in
`buildManualInputs` (`src/ui/session/answers.ts`). It throws the **first**
problem, so the person fixes one, presses Continue, and meets the next one on
Summary / Your tax. Some messages do not say which row or box is wrong.

Change it so each section checks its own rules when the person presses
Continue, shows **all** its problems at once, blocks Continue, and puts focus
on the first wrong box. The compile-time throw stays as the last guard, with
the same message.

## Design — one rule, two places

1. New file `src/ui/session/checks.ts`:
   - `export interface SectionIssue { fieldId: string | null; message: string }`
   - `export function sectionIssues(id: SectionId, answers: ManualAnswers): SectionIssue[]`
   - It calls one function per section, each in its own file:
     `src/ui/session/checks/<section>.ts` (details, salary, houseProperty,
     otherSources, savings, business, losses, tdsTcs).
2. Move each rule's **condition** from `buildManualInputs` into its check
   function. The mapper then calls `sectionIssues(id, answers)` and throws the
   first message. Delete the inline throw it replaces, so the rule exists once.
3. The section screen gets one optional prop, for example
   `checkIssues?: () => SectionIssue[]`. In the Continue handler, after
   `missingRequired` passes, call it. If it returns anything:
   - show every message (one line each) in the existing error area,
   - mark the fields and focus/scroll to the first one,
   - stop; do not call `onNext`.
   The runner passes the closure, so the check can read the whole answer set
   and not only this section's values.
4. Keep the existing single-error path for IFSC and the bank confirmation.
   These new messages come after it.

Do not add a new dependency, a schema keyword in the section JSON, or a new
screen.

## Rules to move, by section

Use the existing throw text as the message. Where it does not name the row or
the boxes, extend it in plain English and include both amounts in rupees where
two numbers disagree. Each issue names the input id to focus.

### details
- revised = yes: acknowledgement number is 15 digits; filed date is present.
- bank rows: account numbers differ; name, number, IFSC and type present;
  account confirmed; account number valid; bank name ≤ 125, number ≤ 20.

### salary
- a salary row exists but PAN is missing (points at Your details).
- TDS > 0 and employer TAN missing.
- employer name or gross salary missing.
- retirement exemptions > section-10 total + HRA exemption. Message must name
  the employer and both amounts, for example: “Employer 1: retirement
  exemptions (₹80,000) are more than the section-10 total (₹0). Raise the
  section-10 total to at least ₹80,000.”
- employer NPS claimed but basic plus DA missing.
- NPS answered without basic plus DA.

### houseProperty
- property number between 1 and the number of properties.
- co-owner name; co-owner share more than 0 and less than 100; PAN format when
  given.
- own share required when co-owners exist; own share more than 0 and at most
  100; co-owner rows required when own share is under 100.
- own share plus co-owner shares add to 100.
- loan lender type, name, account number, date; total loan, outstanding and
  interest.
- total interest paid agrees with the loan rows.
- whatever `houseProblem(answers)` already refuses.

### otherSources
- a kind is needed before an amount.
- share sale needs the share or fund name.
- share sale needs the ISIN the schedule asks for.
- NPS needs basic plus DA when the engine caps it.

### savings
- 80DDB needs who was treated and which disease.
- donation needs its donee fields; PIN is six digits.
- cash receipts are not more than the money received.

### business
- books kind is refused (existing message).
- turnover and profit present; not both zero.
- cash receipts not more than turnover.
- name; nature chosen; nature supports the chosen 44AD/44ADA.
- minimum profit floor and turnover cap.

### losses
- row needs its fields; amount more than zero.
- a loss under business/profession needs the business kind.

### tdsTcs
- TDS entry needs its missing fields; other TDS above 0 needs a row.
- TCS entry needs its missing fields; TCS above 0 needs a row.

If a rule cannot be shared without changing behaviour, keep it in the mapper
and add the same condition to the check, and write that down in the status
file. The preferred shape is one source.

## Tests

Failing test first, then the code.

- `test/ui/session/checks.test.ts`: one case per rule — a bad input returns the
  issue and its field, a good input returns nothing. Include the salary
  retirement case with both amounts in the message.
- `test/ui/scenes/section/checks.test.tsx`: salary at 390 — Continue is
  blocked, **all** its issues are shown, focus lands on the first field, and
  `onNext` is not called.
- A drift guard: `buildManualInputs` throws the same first message as
  `sectionIssues` for the salary retirement case and one other section.
- All existing tests stay green: `npx tsc --noEmit`, full `npx vitest run`.

## Manual check

The dev server is at `http://localhost:4321`. With the dummy salary from
`status/tasks/FORM-1-values.md` (write it if useful), set retirement 50,000 and
total 0, press Continue in Salary: the sentence appears on the Salary screen,
names the employer and both amounts, and Continue does not move. Then raise the
total to 50,000: Continue passes. Repeat one rule each for details, house,
business, losses and TDS. Save shots as `status/audit-ui/shots/form1-*`.

## Out of scope

- No tax rule change, no new field, no new screen, no new dependency.
- Do not change the wording of tax reasons or the review screens.
- `AGENTS.md` and `opencode.json` stay out of the commit. No push.

## Reviewer and hand-off

One read-only `general` reviewer over the whole diff, one round. Record the
session id and findings in `status/tasks/FORM-1-status.md`, with items, files,
tests, manual checks and anything not checked. Report to the orchestrator
through the API. Do not commit; the orchestrator commits after its own tests
and manual pass.
