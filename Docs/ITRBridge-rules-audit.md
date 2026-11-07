# Statutory rules audit (living document)

Audit date: **2026-10-24**. Scope: every statutory rule implemented in Tasks 1–15B3 (engine, deductions,
salary/HRA/HP/other-sources, interest, gates, due dates). This is the Task 19B audit.

**Bottom line: not all rules are validated.** The audit found **8 code/golden mismatches** and **6
implementation gaps/partials**. A frozen golden is a regression pin, not legal proof. F1 is a frozen golden
whose tax number is wrong; it must be reopened. F17 (gate money units) and F18 (80EEA stamp-cap units) were
found during the task-mapping pass.

Status legend: **Verified** = official source confirms the rule and the code matches; **Partial** = rule
sourced but code only partly implements it (loud warning/limitation); **Mismatch** = official source
contradicts code or golden; **Not implemented** = no code; **Pending** = not sourced/needs utility check.

## Official sources used

- ITD salaried AY 2026-27: https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1
- ITD senior/super-senior AY 2026-27: https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-2
- ITD business/profession AY 2026-27: https://www.incometax.gov.in/iec/foportal/help/individual-business-profession
- ITR-1 FAQ: https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/ITR1-FAQ
- ITR-4 FAQ: https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/itr%204-faqs
- Income-tax returns FAQ (due dates, 234F, belated): https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-tax-returns
- CBDT ITR-1 validation rules AY 2026-27:
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT_e-Filing_ITR%201_Validation%20Rules_AY%202026-27.pdf
- CBDT ITR-2 validation rules AY 2026-27:
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT__e-Filing_ITR%202_Validation%20Rules_AY%202026-27_V1.0.pdf
- CBDT ITR-3 validation rules AY 2026-27:
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-06/CBDT_e-filing_ITR-3_Validation%20Rules_V1.0_AY%202026-27.pdf
- CBDT ITR-4 validation rules AY 2026-27:
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-05/CBDT_e-Filing_ITR%204_Validation%20Rules_AY%202026-27.pdf
- Notification 45/2026 (ITR forms; two house properties):
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-04/Notification%20No.45_2026.pdf
- Notification 46/2026 (special-rate schedule):
  https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-04/Notification%20No.46_2026.pdf
- Finance Bill 2025 + Memorandum (87A amendment/exclusion):
  https://www.indiabudget.gov.in/budget2025-26/doc/Finance_Bill.pdf
  https://www.indiabudget.gov.in/budget2025-26/doc/memo.pdf
- CBDT Circular 13/2025 (87A on special-rate income):
  https://www.incometaxindia.gov.in/w/circular-no.-13-/2025-order-under-section-119-of-tbe-income-tax-act-1961-for-waiver-of-interest-payable-under-section-220-2-due-to-late-payment-of-demand-in-certain-cases
- Section 112A: https://www.incometaxindia.gov.in/w/section-112a-60
- Section 115BBH (VDA): https://www.incometaxindia.gov.in/w/section-115bbh
- Computation of tax for individuals (rates/surcharge/rebate table):
  https://www.incometaxindia.gov.in/w/computation-of-tax-for-individual-1
- 87A official explainer: https://www.incometaxindia.gov.in/w/what-is-rebate-under-section-87a-for-f.y-2025-26-and-who-can-claim-it-
- Section 234F: https://www.incometaxindia.gov.in/w/section-234f
- Sections 234A/B/C and Rule 119A:
  https://www.incometaxindia.gov.in/w/interest-payable-by-the-taxpayer-under-the-income-tax-act%E2%80%8B%E2%80%8B
  https://www.incometaxindia.gov.in/w/interest-and-fees
  https://www.incometaxindia.gov.in/w/rule-119a
- Section 288A / 288B:
  https://www.incometaxindia.gov.in/w/section-288a-41
  https://www.incometaxindia.gov.in/w/section-288b-50
  https://www.incometaxindia.gov.in/w/how-to-round-off-total-income-before-computing-tax-liability-
- House property / self-occupied:
  https://www.incometaxindia.gov.in/w/income-from-house-property
  https://www.incometaxindia.gov.in/self-occupied-house-property
- 80G FAQ: https://www.incometax.gov.in/iec/foportal/sites/default/files/2025-12/FAQs_80G_Section_mentioned_(final)_to_upload.pdf
- Deduction source register: `Docs/ITRBridge-deduction-rules-sources.md`

## A. Tax computation

| Rule | Implemented value / behaviour | Source | Status |
|---|---|---|---|
| New-regime slabs AY 2026-27 | 0–4L nil; 4–8L 5%; 8–12L 10%; 12–16L 15%; 16–20L 20%; 20–24L 25%; >24L 30% | ITD salaried page; tax-rate table | Verified |
| Old-regime slabs | 2.5L/5L/10L regular; 3L/5L/10L senior; 5L/10L super-senior | ITD salaried/senior pages | Verified |
| Standard deduction | ₹75k new / ₹50k old, capped at salary | ITD page; ITR-1 rule #215; ITR-4 rule #262 | Verified |
| 87A old | ₹12.5k, total income ≤₹5L; resident individual | 87A explainer; ITD page | Verified (amounts) |
| 87A old + special rates | Engine allows 111A/112, excludes 112A and VDA/winnings; warns | s.112A(6); Circular 13/2025 (new regime); no old-regime special exclusion | Partial — interpretation risk; engine warning |
| 87A new | ₹60k, threshold ₹12L on **s.288A-rounded slab-rate income**; rebate and marginal relief only against slab tax; special-rate income outside | Finance Bill 2025 memo; Circular 13/2025; ITD page | **Verified — Task 19C (D38)** |
| Surcharge tiers | 10/15/25/37% old; 10/15/25% new (37% old only) | ITD salaried page; tax-rate table | Verified |
| 15% surcharge cap | 111A/112/112A/dividend income | ITD salaried page; tax-rate table | Verified (dividend attribution is an approximation — F14) |
| Surcharge marginal relief | Official formula; engine proportional-mix approximation at threshold | ITD tax-rate table; code warning | Partial — needs utility comparison |
| Health & education cess | 4% on tax + surcharge | ITD tax-rate table | Verified |
| s.288A | Total income nearest ₹10, paise ignored | s.288A; ITD FAQ | Verified — `round10r` matches |
| s.288B | Amount payable/refund nearest ₹10 | s.288B | Verified; final total rounded; field-level utility check D29 |
| CG 111A | 20% (on/after 23-Jul-2024) | Section 111A/ITD tax table | Verified |
| CG 112A | 12.5%; ₹1.25L aggregate exemption | Section 112A; ITD capital-gains page | Verified |
| CG 112 | 12.5% (on/after 23-Jul-2024) | Section 112; ITD tax table | Verified |
| VDA | 30%, no deductions/set-off | Section 115BBH | Verified |
| Winnings | 30% (115BB/115BBJ) | ITD tax table; Notification 46/2026 | Verified |
| HP 30% / ₹2L / ₹2L | 30% of NAV; ₹2L aggregate self-occupied interest (₹30k repair/pre-1999); self-occupied NAV nil; old HP loss set-off ₹2L; co-owner shares add to 100 and the person's share is applied first | ITD HP page; s.24(b); s.71(3A) | Verified — Task 19E (D40); D24 co-owner share matches the 50% golden (`720abdd`) |
| Family pension | 1/3, ₹25k new / ₹15k old | ITR-4 rule #261; ITR-2 rule #215 | Verified |
| 80CCD(2) | 14% new; 14% old CG/SG, 10% others; basic+DA required | ITR-4 #263; ITR-1 #120/#4; ITR-2 #339/#345 | Verified — Task 19F (F6/F7/D14) |
| 80CCD(1) | 10% salary / 20% GTI; inside ₹1.5L 80C aggregate | ITR-1 rules #3; instructions | Verified — Task 19F (F9/D42) |
| s.16(ii) entertainment | ₹5k or 1/5 of basic salary, CG/SG/PSU old only | ITR-2/3/4 AY 2026-27 rules; ITR-1 rule #57 | Verified — Task 19F/19H (F8/F19/D41) |
| HRA worksheet | Least of actual HRA, rent−10% basic+DA, 50/40% | ITD salary/HRA instructions | Verified; commission included with the Rule 2A warning (`c71d079`); utility field verification pending (F13, D25) |
| s.89 relief | Transcribed Form 10E amount, after cess, capped | Form 10E manual/FAQ; ITR-1 rules 27/140 | Verified — Task 19A (F16/D2) |
| 234A/B/C | 1%/month or part; periods/bases | ITD interest page; Rule 119A | Verified; **Partial F12** |
| 234F | ₹1,000 if TI ≤₹5L, else ₹5,000; nil at/below the exemption | Section 234F; ITD FAQ | Verified — fixed in the 2026-10-26 review (F11). 234-I code landed (`f684318`); its rule is now source-verified by the CBDT AY 2026-27 validation rules (ITR-1 324/328, ITR-2 694/695, ITR-3 990/991, ITR-4 392/397) and the ITD FAQ (1 Jan 2027). The app still cannot ask for the revised-return facts |
| Due dates | 31-Jul-2026 (non-audit); 31-Aug-2026 (ITR-4/presumptive) | ITR-1/ITR-4 FAQs; returns FAQ | Verified; Task 24 mapping correct |

## B. Deductions and reliefs

Full source detail is in `Docs/ITRBridge-deduction-rules-sources.md`. The table below records the audit
status, not a second source register.

| Rule | Implemented | Status |
|---|---|---|
| 80C / 80CCC / 80CCD(1) aggregate | ₹1.5L; 80CCD(1) 10%-salary/20%-GTI sub-cap | Verified — Task 19F (F9) |
| 80CCD(1B) | ₹50k | Verified |
| 80CCD(2) | 14% new; 14% old CG/SG, 10% others; basic+DA required | Verified — Task 19F (F6/F7) |
| 80D | self/family ₹25k (₹50k senior), parents ₹25k (₹50k senior), preventive ₹5k, eligible ≤₹1L | Verified rule; tier detail D32 |
| 80DD / 80U | flat ₹75k / ₹1.25L; dependent vs self | Verified; tier/resident D36 |
| 80DDB | actual, cap ₹40k / ₹1L senior | Verified; tier/resident D36 |
| 80E | actual education-loan interest, no cap | Verified |
| 80EE / 80EEA / 80EEB | ₹50k / ₹1.5L / ₹1.5L; windows/stamp/loan caps | Verified — Task 19F fixed the 80EEA stamp-cap units (F18) |
| 80G | 100/50%, cash >₹2k per donee PAN disallowed, 10% AGI for limited categories | Verified rule; 10% + cash flag implemented (F10); 50% derivation landed (`e2e4d3b`); aggregate-claim ownership D32 |
| 80GGA | 100%; no business income; cash excluded in v1 | Verified; D34 closed (safe no-overclaim) |
| 80GGC | 100%, no cash; party name/PAN required on every form | Verified; plugin-enforced (ITR-1 rule 329, ITR-3 rule 669) |
| 80TTA / 80TTB | ₹10k / ₹50k, old only | Verified; resident-only D36 |
| 80GG | ₹60k cap in rules, no contract/engine field | Not wired; D32 |
| s.89 | transcribed Form 10E relief, after cess, capped | Verified — Task 19A (F16) |

## C. Interest, fee and dates

| Rule | Verified value | Code status |
|---|---|---|
| 234A | 1%/month or part from day after due date; paid tax stops clock; full payment before due date = no interest | Implemented; correct shape |
| 234B | 1%/month from 1-Apr; advance <90% of assessed; assessed ≥₹10k; senior-no-business waiver | Implemented |
| 234C | 1%/month; 15/45/75/100 instalments; 12%/36% Q1/Q2 safe harbours; 3/1 months; single 15-Mar presumptive; CG/dividend/winnings slice excluded when its tax is paid by FY-end | Verified — Task 19G (D43) |
| Rule 119A | Base floored to ₹100, fraction ignored; part month = full month | Implemented |
| Interest rounding | s.288B: each 234A/234B/234C component rounded to the nearest ₹10, half-up | Applied — Task 19G (D43) |
| 234F | ₹1,000 / ₹5,000 | Implemented (audit F11); 234-I code landed (`f684318`), and the rule now has a CBDT AY 2026-27 validation-rule citation. D1 stays PARTIAL because no screen asks for the revised-return facts |
| Due dates | 31-Jul-2026; ITR-4 31-Aug-2026 | Task 24 mapping correct |

## D. Eligibility gates and presumptive rules

| Rule | Verified value | Code status |
|---|---|---|
| ITR-1/4 house properties | Up to **two** from AY 2026-27 | **Fixed — Task 19D (F2)** |
| ITR-1/4 112A | Up to ₹1.25L allowed | Implemented |
| ITR-1/4 ₹50L cap | Excludes positive 112A up to ₹1.25L | **Fixed — Task 19D (F5)** |
| 44AD | ₹3Cr if cash ≤5%, else ₹2Cr; 6% digital / 8% cash minimum | Implemented; statutory caps (F17 fixed) |
| 44ADA | ₹75L if cash ≤5%, else ₹50L; 50% minimum | **Fixed — Task 19D (F4)** |
| 44AB | ₹1Cr / ₹10Cr cash-condition; tool refuses audit cases | Conservative refusal; statutory ₹1Cr (F17 fixed) |
| Agricultural income | ₹5,000 carve-out; above = loud refusal | Implemented |
| ITR-1/4 disqualifiers | 111A, 112, slab CG, capital loss, VDA, winnings, B/F loss, intraday, >2 HP, foreign/director/unlisted/194N | Implemented (HP count fixed — F2) |

## E. Findings (implementation belongs to the owning task)

| ID | Finding | Evidence / effect | Owner |
|---|---|---|---|
| **F1** | ~~New-regime 87A tests total income including special-rate income and gives marginal relief against slab+special tax.~~ **Fixed 2026-10-26 (Task 19C).** | Finance Bill 2025 memo IV.3/IV.5 and Circular 13/2025: 111A/112/112A/115BB etc. are excluded from 115BAC(1A) for 87A. `new_rebate_special_note` (salary ₹11L + 112A ₹2L) now expects rebate ₹42,500 on slab tax, special tax ₹9,375, cess ₹375 = **₹9,750**; the oracle and engine use s.288A-rounded slab-rate income, and the warning states special-rate income is outside 87A. Golden regenerated; frozen 2026-10-26. | **Task 19C — D38 (fixed)** |
| **F2** | ~~ITR-1/4 gate rejects two house properties.~~ **Fixed 2026-10-26 (Task 19D).** | ITR-1 FAQ/Notification 45: up to two HP in ITR-1/4 from AY 2026-27. `gates.ts` now disqualifies only `hpCount > 2`; tests pin 2 → ITR-1/4 and 3 → ITR-2. | **Task 19D — D39 (fixed)** |
| **F3** | ~~HP self-occupied model is per-property, not aggregate; ₹30k branch absent; self-occupied NAV can be non-zero.~~ **Fixed 2026-10-26 (Task 19E).** | s.24(b)/ITD self-occupied page: ₹2L aggregate across two SOPs; ₹30k for repairs/pre-1999/construction >5 years; SOP NAV nil. `core/houseProperty.ts` now refuses SOP rent (`HP_SOP_RENT`) and a missing loan purpose (`HP_LOAN_QUALIFICATION_MISSING`), allocates one aggregate cap in input order, and refuses mixed categories (`HP_LOAN_CATEGORY_MIXED`). | **Task 19E — D40 (fixed)** |
| **F4** | ~~44ADA gate ignores the cash ≤5% condition.~~ **Fixed 2026-10-26 (Task 19D).** | ITR-4 FAQ: ₹75L only if cash ≤5%, else ₹50L. `gates.ts` now applies ₹75L only when cash ≤5%, else ₹50L; tests pin both sides. | **Task 19D — D39 (fixed)** |
| **F5** | ~~₹50L gate uses total income including 112A.~~ **Fixed 2026-10-26 (Task 19D).** | ITR-1 page: cap excludes 112A up to ₹1.25L; ITR-4 rule #267 says total income excluding 112A ≤₹50L. `gates.ts` now subtracts positive 112A capped at the ₹1.25L exemption; tests pin the boundary. | **Task 19D — D39 (fixed)** |
| **F17** | ~~Gate money thresholds are 10× the statutory rupee amounts.~~ **Fixed 2026-10-26 (commit `0d5d4cc`, found during Task 19).** | `GATE_LIMITS.income50L` is now 500,000,000 paise (₹50L); `auditTurnover1Cr` 1,000,000,000 (₹1Cr); `PRESUMPTIVE_CAPS` are ₹3Cr/₹2Cr/₹75L/₹50L. Boundary tests corrected (₹50L exactly vs +1 paisa, ₹1Cr audit, ₹3Cr/₹2Cr 44AD, ₹75L/₹50L 44ADA). | **Fixed — Task 19; F2/F4/F5 fixed by 19D** |
| **F6** | ~~Old-regime 80CCD(2) uses 10% for all employers.~~ **Fixed 2026-10-26 (Task 19F).** | Old cap is 14% for CG/SG, 10% for others (ITR-1 #120/#4; ITR-2 #339/#345; ITR-4 #47). `NormalizedIncome.employerNpsGovernment` selects 14%; unknown old category falls back to 10% with a loud warning. | **Task 19F — D42 (fixed)** |
| **F7** | ~~80CCD(2) cap is skipped when `basicPlusDa` is missing/zero, with no warning.~~ **Fixed 2026-10-26 (Task 19F).** | Official cap is a % of salary; D14 records the missing input. Both `compute.ts` and `core/deductions.ts` now throw typed `NPS_BASIC_DA_REQUIRED` when NPS is claimed without basic+DA — never an uncapped claim. | **Task 19F — D14 (fixed); Task 24 supplies the input** |
| **F8** | ~~s.16(ii) entertainment allowance is missing.~~ **Fixed 2026-10-26 (Task 19F); base corrected in Task 19H.** | Old CG/SG/PSU employees may deduct ₹5,000 or 1/5 of **basic salary** (Act s.16(ii): salary exclusive of allowances/benefits/perquisites; ITR-1 #57; ITR-2 #35/#36; ITR-3 #172/#173; ITR-4 #67/#68). Parser/contract/salary plugin carry it; non-government claims are dropped loudly, the new regime warns, and a claim without basic salary is dropped loudly (F19). | **Task 19F/19H — D41 (fixed)** |
| **F9** | ~~80CCD(1) 10%-of-salary (20%-GTI) sub-cap is not applied.~~ **Fixed 2026-10-26 (Task 19F); base corrected in Task 19H.** | s.80CCD(1) + Explanation: 10% of **basic+DA** (20% of GTI when no salary), inside the ₹1.5L 80C/80CCC/80CCD(1) aggregate. Parser keeps `80ccd_1` separate; engine and deduction normalizer apply the sub-cap; a salary-based claim without basic+DA throws `CCD1_BASIC_DA_REQUIRED` (F20). | **Task 19F/19H — D42 (fixed)** |
| **F18** | ~~**80EEA stamp-duty cap is effectively ₹45,000, not ₹45 lakh.**~~ **Fixed 2026-10-26 (Task 19F).** | `DEDUCTION_LOAN_LIMITS['80eea'].stampCap` is a form-grid rupee value (`4_500_000`); `sections/deductions/rules.ts` compared it through `toRupees(...)`, producing `45_000`. The rule now compares directly; tests pin ₹1L pass and ₹50L fail. | **Task 19F — D44 (fixed)** |
| **F19** | s.16(ii)'s 20% limb used 17(1) salary, which includes allowances. | Act s.16(ii) says “one-fifth of his salary (exclusive of any allowance, benefit or other perquisite)”; ITR-2/3/4 rules say “1/5th of basic salary”. The form now carries `basicSalary`; a claim without it is dropped with a loud leftover. Low impact because the ₹5,000 cap usually binds. | **Task 19H (fixed)** |
| **F20** | 80CCD(1)'s 10% sub-cap used gross salary, which includes allowances/perquisites. | Act s.80CCD Explanation: salary includes DA but excludes all other allowances and perquisites. The cap now uses `basicPlusDa`; a salary-based claim without it throws `CCD1_BASIC_DA_REQUIRED`. | **Task 19H (fixed)** |
| **F10** | 80G 10%-AGI fixed 2026-10-26 (Task 20); L2 cash gate added 2026-10-26 and corrected 2026-10-27 (Task 22 review); 100/50 derivation landed 2026-10-27; aggregate-claim ownership remains open. | 80G FAQ Q21-22: the limit is 10% of adjusted GTI (GTI before Chapter VI-A − all Chapter VI-A except 80G − LTCG − 111A STCG). `core/summaries.ts` refuses limited eligible donations above it (`SUMMARY_LIMIT_EXCEEDED`); `core/L2.ts` refuses an eligible 80G amount that still includes cash above ₹2,000 per donee PAN (ITR-1 Validation Rules AY 2026-27 rules 88/327; ITR-4 rule 108). The deductions plugin now derives `EligibleDonationAmt` as the post-₹2,000-cash-cap donation × the category's 100%/50% basis-point rate (`RATE_80G_BP`, `e2e4d3b`), and L2 reads the same table. A real ₹3,000 cash fixture pins the boundary; only the first ₹2,000 of cash per PAN counts as eligible. It is intentionally skipped when the deductions plugin wrote only the aggregate 80G block (no donee rows): that path stays a loud plugin leftover. 80GGC party name/PAN is enforced by the deductions plugin. Aggregate-claim ownership and the 80D tier input stay open (D32). | **Task 20/22 + D32 — 100/50 fixed; aggregate ownership open** |
| **F11** | 234F fixed 2026-10-26 (oracle-pinned); 234-I code landed 2026-10-27. | s.234F: ₹1,000 when total income ≤ ₹5L, else ₹5,000; nil at/below the basic exemption. `computeInterest` returns `f234`, and the form writes it. 234-I now accepts the s.139(5) revised-return facts and writes the fee/`ReturnFileSec=17`/`ReceiptNo`/`OrigRetFiledDate`; 234F and the s.115BAC(6) belated lock follow the ORIGINAL filing date, while 234A/B/C follow the revision date (`f684318`). The 1 Jan–31 Mar 2027 window and ₹1,000/₹5,000 split are now backed by the CBDT AY 2026-27 validation rules and the ITD FAQ. D1 stays PARTIAL because no UI path supplies the revised-return facts. | **D1 — PARTIAL (source verified, UI question missing)** |
| **F12** | ~~234C special-income exception not modeled; interest ₹10 rounding not applied.~~ **Fixed 2026-10-26 (Task 19G).** | s.234C proviso: no interest on the CG/dividend/winnings shortfall when that tax is paid by the next instalment/31-Mar. `InterestArgs.specialRateTax` + `specialRateTaxPaidBy` remove the slice from the 234C base when paid by FY-end; absent/late timing keeps the loud caveat. Each 234A/234B/234C component is now s.288B-rounded to ₹10, half-up. | **Task 19G — D43 (fixed)** |
| **F13** | ~~HRA worksheet excludes commission.~~ **Fixed 2026-10-27 (`c71d079`).** | HRA salary base includes commission as a fixed % of turnover (Rule 2A); the code now adds `commission` to basic+DA and emits a warning that the fixed-percentage condition is user-confirmed. Form 16 printed 10(13A) stays authoritative, so the worksheet remains a cross-check only. Utility field-description verification remains. | D25 — PARTIAL (worksheet fixed; utility check open) |
| **F14** | Surcharge marginal relief/dividend 15% cap are approximations for mixed special-rate income. | Code emits warnings; official formula requires the actual income mix. The Task 20 form writer uses the net surcharge for both the before/after-marginal pair — utility comparison still needed. | Task 22/24 + utility |
| **F15** | ~~80GGC party name/PAN not plugin-enforced.~~ **Verified fixed 2026-10-26 (pre-existing Task 15 review code; re-checked in Task 22).** | The deductions plugin requires the political party name and PAN on every form (ITR-1 rule 329, ITR-3 rule 669); a row without them is not written and is reported in leftovers. | **DONE — Task 22 verification** |
| **F16** | ~~s.89 relief absent.~~ **Fixed 2026-10-26 (Task 19A).** | Form 10E mandatory; `NormalizedIncome.relief89` is transcribed, netted after cess, capped at pre-relief tax, warns that Form 10E must be e-filed, and feeds the post-relief assessed tax to 234A/B/C. `relief_89` golden enabled; `Section89` (ITR-1/4) and `TaxRelief.Section89` (ITR-2/3) writers landed in Task 20. | Task 19A/20 — D2 (fixed) |

## F. Golden / test impact

- **F1 fixed `new_rebate_special_note`.** The corrected total is **₹9,750** (rebate ₹42,500, special ₹9,375,
  cess ₹375), not ₹26,000; the oracle and engine now use s.288A-rounded slab-rate income. Golden regenerated
  2026-10-26; frozen 2026-10-26.
- F2/F4/F5 are fixed as gate tests (not engine goldens): `two → ITR-1/4; three → ITR-2`, 44ADA cash >5%
  vs ≤5% caps, and the 112A-excluded ₹50L boundary. F17 is also fixed: the gate constants and their tests
  use statutory paise values (₹50L/₹1Cr/₹3Cr/₹2Cr/₹75L/₹50L).
- F18 is fixed with deduction-rule unit tests: ₹1L stamp value passes, ₹50L fails, and the ceiling is the
  statutory ₹45,00,000 in form-grid rupees.
- F6/F7/F8/F9 are fixed with unit tests (no new golden needed): government-employer 80CCD(2) at 14% old,
  unknown-category 10% warning, missing basic+DA refusal, s.16(ii) government/non-government branches, and the
  80CCD(1) 10%-salary/20%-GTI sub-cap inside the ₹1.5L aggregate. The `old_regime_deductions` golden now
  declares `employer_nps_government: false` so its pinned 10% cap/warning stays explicit. No current golden
  covers a government-employer NPS claim, s.16(ii), or 80CCD(1). F10's 10%-AGI rule is fixed in Task 20; F11
  still needs its owning task.
- **F12 fixed.** `specialRateTax`/`specialRateTaxPaidBy` remove the CG/dividend/winnings slice from the 234C base
  when paid by FY-end; unit tests cover exempt, absent and late timing, plus ₹10 half-up boundaries for
  234A/234B/234C. The `interest_234c_special_rate_exempt` golden pins the oracle path; every existing interest
  golden was regenerated for the ₹10 rounding (tax/income fields unchanged). Frozen 2026-10-26.
- **F19/F20 fixed with unit tests (no golden change).** No current golden claims s.16(ii) or 80CCD(1); the
  `old_regime_deductions` golden pins 80CCD(2)/80C/80CCD(1B), which are unaffected. The new tests pin the
  basic-salary 20% limb, the missing-basic-salary drop, the basic+DA 80CCD(1) cap, and the typed refusal.
- **Task 20 populated ITR-1 golden.** `test/golden/itr1-populated.json` was generated 2026-10-26 from the full
  walker + plugins + summaries compile (salary, HP, other sources, 112A, TDS, advance tax; new regime, ₹78,000
  tax, nil balance). It is a regression pin, not legal proof; founder review/freeze pending.
- The other frozen goldens remain a regression baseline; none is legal proof.

## G. Audit conclusion

- Core arithmetic (slabs, rebate amounts, surcharge/cess, 288A/288B, CG rates, VDA/winnings, family pension,
  deduction caps, 234A/B/C mechanics, due dates) is source-backed.
- The 87A special-rate issue was a **tax error in a frozen golden**, not a missing citation; Task 19C fixed the
  oracle/engine and regenerated the golden, frozen 2026-10-26.
- The NPS/salary findings from the 2026-10-24 audit, the 234C/₹10 interest finding, the 234F fee, and the 80G
  10%-AGI rule are fixed. On 2026-10-27 the 234-I code (revised-return facts + fee) and the 80G 100/50
  derivation landed. On 2026-11-07 the 234-I citation was verified in the CBDT AY 2026-27 rules, and D28 was
  confirmed as a real bug: ordinary other income was written into the line 2d special-rate field and line 7 was
  written gross. On 2026-11-08 D28 (`65005a3`) and D32 (`544b928`) were fixed: line 7 is net, line 1e carries
  ordinary income, 80G uses the eligible amount, and 80D uses its tiers. D46 is closed; D29 needs the utility
  import, not the key-trees. L3 now runs on the AY-2026 maps.
- The 2026-10-24 audit itself changed no code; fixes land in their owning tasks. The next audit batch is only for
  features added after 2026-10-24.

## H. Freeze review (2026-10-26)

The 19A/19C/19F goldens were checked against the 1961 Act (as amended for AY 2026-27), the Finance Act 2025,
and the official CBDT ITR-1/2/3/4 AY 2026-27 validation rules. **Founder approved 2026-10-26: freeze 19A, 19C,
the 19F golden and the 19G interest goldens**; 19F's two base defects are fixed in Task 19H.

- **19A — s.89 relief: freeze.** s.89(1) grants relief “as may be prescribed”; Form 10E is the prescribed
  application and the official Form 10E manual says it must be filed before the return. ITR-1 rule 27 and
  ITR-4 rule 56 apply relief as **Total Tax & Cess − Relief u/s 89**. The golden arithmetic matches:
  new ₹93,750 + ₹3,750 − ₹50,000 = **₹47,500**; old ₹2,47,500 + ₹9,900 − ₹50,000 = **₹2,07,400**.
  The engine transcribes Form 10E and caps at the pre-relief tax; it does not re-compute Rule 21A.
- **19C — 87A rebate: freeze.** Finance Act 2025 (Act No. 7 of 2025), clause 20, raises the new-regime rebate
  to ₹60,000 / ₹12,00,000 (AY 2026-27) and inserts the second proviso: the deduction “shall not exceed the
  amount of income-tax payable as per the rates provided in sub-section (1A) of section 115BAC”. The golden
  keeps the 112A tax outside the rebate: slab ₹42,500; 112A ₹9,375; rebate ₹42,500; cess ₹375; **₹9,750**.
  The ₹12.10L marginal case also matches (₹61,500 − ₹10,000 = ₹51,500 relief; cess ₹400; **₹10,400**).
  The `build-golden.mjs` note says “lifts total income over ₹12L”, but the case's total income is ₹11L; the
  expected numbers and warning are correct.
- **19F — NPS/80C/80EEA golden: freeze.** s.80CCD(2) gives 14% CG/SG and 10% others, with the new-regime
  proviso substituting 14%; ITR-4 rule 47 and ITR-3 rules 754/783/797 confirm. s.80CCE caps 80C+80CCC+80CCD(1)
  at ₹1.5L; 80CCD(1B) is a separate ₹50k. s.80EEA allows ₹1.5L with stamp value ≤ ₹45L and loan sanctioned
  1-Apr-2019–31-Mar-2022. The golden's old/new totals (₹1,62,240 / ₹81,900) match. Two base defects found
  outside the golden are fixed in Task 19H: F19 (s.16(ii) 20% base) and F20 (80CCD(1) 10% base).
- **19G — interest goldens: freeze.** 234A/234B/234C are s.288B-rounded to ₹10; the `interest_234c_special_rate_exempt`
  golden pins the s.234C proviso path. Tax/income fields are unchanged.

Sources: Income-tax Act, 1961 ss.16, 80CCD, 80CCE, 80EEA, 87A, 89 (CBDT text as amended); Finance Act 2025
(Act No. 7 of 2025); CBDT e-Filing ITR-1/2/3/4 Validation Rules AY 2026-27; Form 10E User Manual.

## I. Post-Task-20 architecture review (2026-10-26)

An independent reviewer audited `0d5d4cc..336dda2` (Tasks 19, 19A–19H, 20). Both architecture gates passed:
code/data separation (constants and manifests are data; `data/cbdt/` is read-only ground truth; integer
paise/basis-points) and plugin/module composition (SectionPlugin + per-form `schemaRef`, atomic registry
permits, manifest order, core-only cross-schedule reconciliation). Seven findings were fixed in the same range:

- **Net-tax tie (Critical).** `summaries.ts` rebuilt the net from rupee-rounded stations and compared it to the
  engine's s.288B paise total, so valid returns could throw by one ₹10 step. The tie now allows only the
  station-rounding envelope (≤900 paise) and still fails a full-step drift; a non-round-salary compile is pinned.
  Form rules 25/26/27/140 keep the written fields internally exact; the utility's own recomputation is D29.
- **Full s.89 relief (Critical).** The relief guard compared the rupee-rounded relief with the station-rounded
  gross and refused a valid return when a full relief sat ₹1 above it. The applied relief is now clamped to the
  gross with a ₹9 drift guard, and both the ITR-1/4 and ITR-2/3 branches are pinned at the boundary.
- **ITR-3 `TaxPayableOnTI` (Critical).** ITR-3's node requires 13 fields; the code wrote ITR-2's 4, replacing the
  seeded block. The 9 extra fields are now written for ITR-3 and an ITR-3 compile pins them.
- **44ADA cash condition (Critical).** The plugin always used the ₹75L cap; it now uses ₹50L when cash receipts
  exceed 5%, matching the ITR-3/4 gate and the s.44ADA proviso.
- **Registry coverage.** `pluginsFor` now throws on a manifest id with no registered plugin instead of silently
  returning a shorter list.
- **80CCD(1) single owner.** The engine's post-BF-set-off allowance is passed through `PluginContext.engine` and
  the form writes it, so the form and the tax computation cannot use different bases.
- **Part B special income.** `TaxResult.special` carries the post-HP-set-off 111A/112A/112 buckets; Part B-TI and
  the 80G limit read those instead of the pre-set-off CG rows.
- **Current-year carry-forward.** `ScheduleCFL.CurrentAYloss` is populated from the unabsorbed HP loss — the
  pre-clamp net when `hpPreClampNet` is supplied, so a let-out loss above the ₹2L s.71(3A) set-off cap is carried
  in full — and tied in summaries; `Part B-TI.LossesOfCurrentYearCarriedFwd` reads that node, not the all-years
  total.
- **s.234F / s.234-I.** `computeInterest` applies the oracle's 234F rule (nil at/below the basic exemption,
  ₹1,000 up to ₹5L, else ₹5,000) and the form writes it into the interest block and the totals; the golden sweep
  pins every case. On 2026-10-27 (`f684318`) 234-I accepts the revised-return facts, writes the fee and
  `ReturnFileSec=17`, and moves 234F/the belated lock to the ORIGINAL filing date. The fee window/amounts are
  now backed by the CBDT AY 2026-27 validation rules and the ITD FAQ; D1 stays PARTIAL because no screen
  supplies the revised-return facts.
- **80G/80GGC.** Schedule 80G flags cash donations above ₹2,000 per donee PAN; 80GGC now requires the political
  party name and PAN on every form (ITR-1 rule 329, ITR-3 rule 669), not just ITR-3. On 2026-10-27 (`e2e4d3b`)
  the plugin derives the 100/50 eligible amount from the post-cash-cap donation and L2 reads the same
  basis-point table. On 2026-11-08 (`544b928`) the tax math was moved onto the same derivation: 80G uses the
  eligible amount, and 80D uses the self/parents tiers. A claim without detail still warns loudly.

Net-tax form arithmetic (D29): the written fields follow the published ITR-1 rules 25/26/27/140 exactly — Tax
after Rebate = Tax − 87A rebate, Total Tax & Cess = that + cess, Total Tax/Fees/Interest = Total Tax & Cess +
234A/B/C + 234F + 234-I − 89 relief, and Balance after Relief + interest = the same total. s.288B rounds the
amount payable; it does not change those field identities. The utility comparison remains Task 23/24.

Still open from the same review: `parseForm16` has no basic-salary producer — verified against both bundled
fixtures (`traces_partb_sample.pdf`, `cleartax_sample.pdf`), neither of which prints a basic-salary line, so a
parser would guess; Task 24 must collect `basicSalary` at confirmation. The 80G 50%-split derivation and the
aggregate-claim ownership were fixed on 2026-11-08 (`544b928`); `DEDUCTION_LOAN_LIMITS` is renamed to `…Rupees` so the unit is
explicit. The 80G limit is now a named basis-point constant and the populated-golden test no longer bootstraps
its own fixture. Remaining minors: duplicated cap labels in the presumptive plugin and the stale self-occupied
HP warning (the warning text is golden-pinned, so changing it needs a golden review).

## Governance

1. A rule is “validated” only when this table says Verified with an official URL.
2. Any mismatch reopens the oracle patch + goldens; freezing is not immunity.
3. Audit-only: implementation stays in the owner task named here; Task 19B does not edit code.
4. The founder-led utility import remains the final form-level gate.
