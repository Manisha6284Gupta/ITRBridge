# P1.3 Old blocker validation — 2026-12-03

PM validation only. No product fix, audit rerun or delegation is approved by
this document. Sources are the P1.3 Old report, the current product code, the
CBDT ITR-1 schema, a temporary pipeline reproduction (removed after the run),
and the official Income Tax Department AY 2026-27 salaried-taxpayer page.

## Verdicts

| Finding | Verdict | Tax effect | Required action |
|---|---|---|---|
| P1.3-01 blank page before Old or new | **Valid blocker.** The Old form contains a lawful negative house-property income value, but the review ledger accepts only non-negative amounts. | The written Old return has the right house row; the app cannot display the comparison or finish the return. | Add a signed ledger reader for the schema fields that allow losses, with regression tests. Do not clamp the loss. |
| P1.3-02 house interest/income shows zero on the first Your tax screen | **Not a separate defect on that screen.** The screen is using the recommended New side before a regime is chosen. New-regime self-occupied interest is not deductible, so the New row is zero. | No wrong Old value is shown by this evidence. The Old side cannot be reached because of P1.3-01. | Recheck the house figures after choosing Old in the rerun. Do not change the New tax rule. |
| P1.3-03, P1.3-04, P1.3-05 | Not decided in this blocker validation. | — | Leave for the PM's separate finding review. |

## P1.3-01 — exact root cause

The failure is in the **review ledger reader**, not in `readTotals` and not in
the house-property calculation.

1. `normalizeHouseProperty` in `src/core/houseProperty.ts:224-244` computes a
   self-occupied Old-regime net of `0 - 0 - ₹2,00,000`. The Old row is therefore
   a loss of ₹2,00,000.
2. `buildRow` in `src/sections/houseProperty/index.ts:37-51` writes that net to
   `Rentdetails.IncomeOfHP`. In the reproduction, the Old ITR-1 contains
   `IncomeOfHP: -200000` (rupees), while the New ITR-1 contains `0`.
3. The CBDT ITR-1 schema explicitly allows this value:
   `data/cbdt/ITR-1_2026_Main_V1.1.json` defines `IncomeOfHP` as an integer with
   `minimum: -99999999999999` and the same positive maximum. ITR-2 and ITR-4
   also allow a negative `IncomeOfHP`. The form compiles and passes schema
   validation with the negative Old value.
4. `toReviewLedger` in `src/ui/session/ledger.ts:46-67` reads every chapter from
   the written form. The house chapter calls
   `requiredAmount(property, 'Rentdetails.IncomeOfHP')` at
   `src/ui/session/chapters/house.ts:53-55`.
5. `amount` in `src/ui/session/chapters/read.ts:22-40` rejects every value
   `< 0` at line 26 and throws the observed message:
   `Ledger: Rentdetails.IncomeOfHP is not a rupee amount (-200000).`
   The error class is named `FormTotalsError`, but `readTotals` is not the
   thrower.
6. The normal review catches this error in `src/ui/scenes/_runner.tsx:732-739`,
   which is why a damaged review can still appear. `RegimeCompare` does not
   catch it: `src/ui/scenes/regimeCompare/index.tsx:81-82` calls
   `readComparison` for both regimes, and `readComparison` calls
   `toReviewLedger` at line 16. The Old-side throw therefore escapes during
   render and produces the blank page. Resume repeats the same path.

The temporary reproduction used the P1.3 financial values through
`buildManualInputs` and `compilePipeline`, with the filing date pinned to
2026-07-15. It confirmed all three facts: Old `IncomeOfHP` is `-200000`, New is
`0`, `toReviewLedger(result, 'old')` throws the exact reported error, and
`toReviewLedger(result, 'new')` does not throw. The temporary test file was
removed.

## Tax meaning

The official Income Tax Department page for AY 2026-27 salaried individuals
(`https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1`)
supports the treatment:

- ITR-1 covers salary and **one house property**. It excludes a person with a
  brought-forward loss or a loss still to be carried forward. P1.3 has a
  current-year loss, not a brought-forward loss.
- Under the Old regime, the page allows self-occupied home-loan interest up to
  **₹2,00,000** for a qualifying purchase/construction loan.
- P1.3's resulting ₹2,00,000 current-year house loss is absorbed by salary, so
  no house loss remains to carry forward. ITR-1 remains the right form.
- The New-regime section-24(b) table lists only let-out property. It does not
  allow the self-occupied interest deduction. A New-side `IncomeOfHP` of zero
  is therefore correct.

The bug is that a valid Old loss cannot be **displayed and carried through the
regime choice**. It is not a reason to remove the loss or force the New regime.

## Proposed repair boundary

1. In `src/ui/session/chapters/read.ts`, add a narrow signed-amount reader, or
   an explicit signed option, that keeps the existing integer, finite,
   safe-integer and sub-paise checks but permits a negative value.
2. Use it only for the house-property fields whose CBDT schemas allow a loss:
   `Rentdetails.IncomeOfHP` and, for ITR-2/ITR-3, the schedule total
   `TotalIncomeChargeableUnHP`. Keep `AnnualLetableValue`, `LocalTaxes`,
   `IntOnBorwCap`, the totals read by `readTotals`, and all unrelated ledger
   fields non-negative.
3. Do not catch and hide the error in `RegimeCompare`, do not clamp the Old
   loss to zero, and do not change the CBDT data. `ReviewRow.paise` already
   accepts a signed number and `formatRupees` already renders a minus sign.
4. Add failing-first tests that:
   - compile the P1.3 self-occupied case and assert Old `IncomeOfHP` is
     `-200000` while New is `0`;
   - read the Old ledger and assert `house.0.net` is `-20_000_000` paise;
   - render Old or new with the timely date and prove both regimes appear,
     Old is selectable and no 234F fee appears;
   - keep a negative value refused for a field such as `IntOnBorwCap`, whose
     schema minimum is zero.
5. After a separately approved fix, rerun **P1.3 Old timely** first. The other
   Wave 2 runs need their own approval.

No product file was changed and no worker was started during this validation.