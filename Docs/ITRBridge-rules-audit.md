# Statutory rules audit (living document)

Purpose: prove every rule we implement against an official Income Tax Department / CBDT source. A frozen
golden only pins regression; it is **not** legal proof. If this audit finds a mismatch, the oracle patch and
goldens must be reopened and fixed.

Status legend: **Verified** = official source cited; **Partial** = some values sourced, some still pending;
**Pending** = not yet checked against a current AY 2026-27 source; **Not implemented** = no code.

## Verified (official source cited)

| Rule | Implemented value | Source |
|---|---|---|
| New-regime slabs AY 2026-27 | 0–4L nil; 4–8L 5%; 8–12L 10%; 12–16L 15%; 16–20L 20%; 20–24L 25%; >24L 30% | ITD Salaried AY 2026-27 page |
| Old-regime slabs | 2.5L/5L/10L regular; 3L/5L/10L senior; 5L/10L super-senior | ITD Salaried / Senior AY 2026-27 pages |
| Standard deduction | ₹75k new / ₹50k old | ITD AY 2026-27 page; CBDT ITR-4 validation rule #262 |
| 87A rebate | ₹60k new up to ₹12L; ₹12.5k old up to ₹5L; resident only | ITD AY 2026-27 page; ITR-1 FAQ |
| Surcharge tiers | 10/15/25/37% old; 10/15/25% new (37% old only) | ITD AY 2026-27 page |
| 15% surcharge cap | 111A/112/112A/dividend income | ITD AY 2026-27 page |
| Health & education cess | 4% on tax + surcharge | ITD AY 2026-27 page |
| 80C / 80CCD(1B) | ₹1.5L / ₹50k | ITD AY 2026-27 page; CBDT validation rules |
| 80CCD(2) | 14% new / 10% old of basic+DA | Partial: new 14% in CBDT ITR-4 AY 2026-27 rule #263; old 10% still needs a current citation. |
| 80D | self/family ₹25k (₹50k senior), parents ₹25k (₹50k senior), preventive ₹5k, eligible ≤₹1L | CBDT AY 2026-27 validation rules |
| 80DD / 80U | flat ₹75k / ₹1.25L; 80DD dependent, 80U self | ITD AY 2026-27 page; CBDT AY 2026-27 validation rules |
| 80DDB | actual expense, cap ₹40k / ₹1L senior | ITD AY 2026-27 page; ITR instructions; validation rules |
| 80EE / 80EEA / 80EEB | ₹50k / ₹1.5L / ₹1.5L; windows and loan/stamp caps | ITD AY 2026-27 page; CBDT AY 2026-27 ITR-4 validation rules #276-279 |
| 80G | 100/50%, cash >₹2,000 disallowed; 10% adjusted-GTI for limited categories | ITD 80G FAQs + AY 2026-27 page |
| 80GGC | 100%, no cash | ITD AY 2026-27 page |
| 80GGA | 100%; no business income; cash >₹2,000 from 1-Jun-2020 | ITD AY 2026-27 page; CBDT AY 2026-27 validation rule #143 |
| 80TTA / 80TTB | ₹10k / ₹50k, old regime only | ITD AY 2026-27 page; validation rules |
| 80DDB flags / Form 10IA | disease/type/Form 10IA details required | CBDT AY 2026-27 validation rules |
| s.89 relief | **Not implemented — Task 19A**; Form 10E mandatory | ITD Form 10E manual/FAQ |

## Partial / pending (do not call these “government-validated” yet)

| Rule | Status | What is missing |
|---|---|---|
| Capital-gains rates (111A 20%, 112A 12.5%, 112 12.5%) | Verified | CBDT AY 2026-27 ITR-3 validation rules: STCG 20%, LTCG 12.5%. The 112A ₹1.25L exemption is still Partial. |
| VDA / winnings 30% | Pending | Need the AY 2026-27 special-rate citation. |
| 87A marginal relief order and special-rate exclusion | Partial | 87A limits sourced; the marginal-relief interaction with special-rate income needs the Act/utility citation. |
| HP 30% standard deduction, self-occupied ₹2L interest, ₹2L loss clamp | Verified | ITD AY 2026-27 pages (s.24(b) ₹2L) and ITR-1/2 instructions: 30% of annual value; self-occupied interest ₹2L; HP loss set-off ₹2L. |
| Family pension 1/3, ₹25k new / ₹15k old | Verified | CBDT ITR-4 AY 2026-27 rule #261 (new ₹25k); CBDT ITR-2 AY 2026-27 rule #215 (old ₹15k). |
| 234A/234B/234C 1% per month, Rule 119A ₹100 floor | Partial | ITD instructions cite 1%; need current AY 2026-27 source for the floor/checkpoints. |
| 234F ₹1,000 / ₹5,000 | Pending | Need current AY 2026-27 fee page (older instructions confirm the amounts). |
| s.288A / s.288B rounding | Pending | Need Act/utility citation for nearest ₹10. |
| Due dates (31-Jul / 31-Aug presumptive) | Pending | Need current AY 2026-27 due-date source. |
| Interest/fee order and `D6` s.89 netting | Partial | Notification No.45/2026 shows D6 relief before total; engine order needs audit with Task 19A. |
| `TaxComputation.Section89` / `TaxRelief.Section89` | Not implemented | Task 19A. |

## Governance

1. A rule is not “validated” until this table says Verified with an official URL.
2. Any mismatch reopens the oracle patch + goldens; freezing is not immunity.
3. The deduction/source batch is in `Docs/ITRBridge-deduction-rules-sources.md`.
4. The next audit batch is capital gains, HP, family pension, interest/fee, rounding, due dates.
