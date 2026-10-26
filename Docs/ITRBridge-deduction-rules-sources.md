# Deduction / relief rules — government sources

Purpose: every statutory cap, tier, window or eligibility rule we implement must be traceable to an official
Income Tax Department / CBDT source. The oracle is our source for **computed expected values**, but a local
oracle patch is not proof of law; this file is.

AY 2026-27 is governed by the **Income-tax Act, 1961**; the Income-tax Act 2025 applies from AY 2027-28
(tax year 2026-27). The Form 10E / Form 39 distinction below follows that.

## Sources used

- ITD, Salaried Individuals AY 2026-27: https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1
- ITD, Senior/Super Senior AY 2026-27: https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-2
- ITD, Business/Profession AY 2026-27: https://www.incometax.gov.in/iec/foportal/help/individual-business-profession
- CBDT ITR-1 validation rules AY 2026-27:
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT_e-Filing_ITR%201_Validation%20Rules_AY%202026-27.pdf
- CBDT ITR-4 validation rules AY 2026-27:
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT_e-Filing_ITR%204_Validation%20Rules_AY%202026-27.pdf
- CBDT ITR-3 validation rules AY 2026-27:
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-06/CBDT_e-filing_ITR-3_Validation%20Rules_V1.0_AY%2026-27.pdf
- ITD, 80G FAQs: https://www.incometax.gov.in/iec/foportal/sites/default/files/2025-12/FAQs_80G_Section_mentioned_(final)_to_upload.pdf
- ITD Form 10E user manual: https://www.incometax.gov.in/iec/foportal/help/statutory-forms/popular-form/form10e-um
- ITD Form 10E FAQ: https://www.incometax.gov.in/iec/foportal/help/statutory-forms/popular-form/form10e-faq
- ITD income-tax forms FAQ (Form 10E vs Form 39):
  https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-tax-forms

## Implemented rules and proof

| Rule | Value implemented | Government source / note |
|---|---|---|
| 80C / 80CCD(1B) | ₹1.5L / ₹50k | ITD AY 2026-27 pages; existing constants. |
| 80DD / 80U | Flat ₹75k normal, ₹1.25L severe (80%+); 80DD dependent, 80U self | ITD Salaried AY 2026-27 page; CBDT AY 2026-27 ITR-1 validation rules #203-204 and ITR-4 rules #229-231. Flat irrespective of expense. |
| 80DDB | Actual expenditure, capped ₹40k; ₹1L if patient is senior citizen | ITD AY 2026-27 page; ITR-1 instructions ("expenditure actually incurred", maximum); AY 2026-27 validation rules #5-7. |
| 80D | Self/family ₹25k (₹50k senior); parents ₹25k (₹50k senior); preventive ₹5k; eligible total ≤₹1L | CBDT AY 2026-27 validation rules (80D rows 2a/2b, eligible amount ₹1L). |
| 80EE | ₹50k; loan sanctioned 1-Apr-2016..31-Mar-2017; loan ≤₹35L | ITD AY 2026-27 page; AY 2026-27 ITR-4 validation rules #276. |
| 80EEA | ₹1.5L; loan 1-Apr-2019..31-Mar-2022; stamp value ≤₹45L; not with 80EE | ITD AY 2026-27 page; AY 2026-27 ITR-4 validation rules #278-279; #123 exclusivity. |
| 80EEB | ₹1.5L; electric-vehicle loan 1-Apr-2019..31-Mar-2023 | ITD AY 2026-27 page; AY 2026-27 validation rules. |
| 80GGC | 100%, no cash | ITD AY 2026-27 page: no deduction if any contribution is cash. |
| 80GGA | 100%; no deduction if GTI includes business/profession income; cash >₹2,000 disallowed (donations on/after 1-Jun-2020) | ITD AY 2026-27 page; AY 2026-27 ITR-1 validation rule #143. v1 excludes **all** cash (safe, no over-claim), pending D34. |
| 80G | 100%/50%, with/without qualifying limit; cash >₹2,000 disallowed; limited categories capped at 10% of adjusted GTI | ITD 80G FAQs + AY 2026-27 page. The 10% limit is implemented in `core/summaries.ts` (Task 20); 100/50 split + cash >₹2,000 + 80GGC party PAN remain Task 22/24 (D32). |
| 80TTA / 80TTB | ₹10k savings / ₹50k senior deposits | ITD AY 2026-27 page; old-regime only. |
| Old-regime-only | All above except 80CCD(2) | CBDT validation rules explicitly say "Old Tax Regime" for these sections; new regime warns/skips. |
| s.89 relief | **Not implemented** | Form 10E is mandatory for s.89 relief: ITD Form 10E manual/FAQ. Oracle supports `relief_89` as an input but the plan deliberately excluded it from the golden sweep. **Task 19A (explicit — plan amended 2026-10-23).** |

## Open proof / policy notes

- **80CCD(2) old regime**: 14% of salary for Central/State Government employers, 10% for other employers
  (CBDT ITR-1 rules #120/#4; ITR-2 #339/#345; ITR-4 #47). The engine currently uses 10% for every old-regime
  employer — under-deduction for government employees. **D42; Task 19F.**
- **80CCD(1)**: 10% of salary (20% of GTI where no salary) in addition to the ₹1.5L 80C/80CCC/80CCD(1)
  aggregate (CBDT ITR-1 rule #3). The engine folds it into the 80C bucket and does not apply the sub-cap;
  Form 16 amounts are pre-capped, manual aggregates are not. **D42; Task 19F.**
- **80EEA stamp cap**: statutory ceiling is ₹45 lakh; the current rules call `toRupees` on a rupee value,
  making the effective ceiling ₹45,000. **D44; Task 19F.**
- **80G 10%-AGI**: implemented in `core/summaries.ts` (Task 20) as 10% of adjusted gross total income for the
  two limited schedules (ITD 80G FAQ Q21-22); e2e remains Task 24. 100/50 split and cash/party checks remain
  open (D32).
- **80GGA cash**: official AY 2026-27 help says >₹2,000 (post-1-Jun-2020); older Act text/instructions use
  ₹10,000. v1 excludes all cash, which cannot over-claim. D34 tracks the exact threshold if later supported.
- **s.89**: Form 10E is mandatory; the oracle already accepts `relief_89`, but the contract has no field and no
  task owns it. A new task is required (recommended before Task 20 final-payable).
- **Residence**: 80DD/80U/80DDB are resident-only; the contract has no residency input (pre-existing, D36).
- The oracle remains the source of computed expected values; this file is the legal/eligibility evidence for
  our local oracle patches. If a rule cannot be sourced here, it must not ship.
