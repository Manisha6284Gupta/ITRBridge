# ITRBridge — Deferred items register (living document)

Purpose: every consciously postponed item lives here with an owner and a status, so nothing is
lost when a session ends or the work ledger (git-ignored) is deleted.
**Rule:** when a task defers anything, add a row in the same commit. When an item is implemented,
mark it DONE with the commit hash — never delete the row silently.

Money-affecting rows (marked 💰) must be closed before any screen shows a final payable/refund figure.

| # | Item | Plain meaning | Impact | Owner | Status |
|---|------|---------------|--------|-------|--------|
| D1 | 234F late-filing fee (₹1,000 / ₹5,000) | The oracle and golden know the late fee; no task owns it yet. Needs the interest-stage fee + the final-payable block | 💰 final payable | Task 20 (explicit; extends Task 7's interest stage) | OPEN |
| D2 | s.89 relief (salary-arrears relief) | Needs a contract field, engine application after cess, and a user input; currently excluded from the golden sweep | 💰 final payable | Product backlog — not yet planned (founder to schedule; no existing task owns it) | OPEN |
| D3 | "Municipal taxes exceed rent" warning | The engine only receives the netted property total; needs the raw rent/municipal inputs | warning only | Task 14 (houseProperty plugin; raw inputs from the UI) | OPEN |
| D4 | Additional year support: rate card + `data/cbdt/` schemas + golden snapshot per year | The product is multi-year by design: the engine is rate-card-driven. Each new FY/TY adds a card + schema pack + snapshot — **no engine fork**. The Form 16 parser already reads any year; Task 24 routes the document's year to its card | 💰/forms (roadmap) | each new year (Task 3 pattern) | OPEN (roadmap) |
| D5 | Other-year static notices ("verify the TY 2026-27 form", etc.) | Only meaningful once a second year card exists (follows D4) | warning only | with D4 | OPEN |
| D6 | Sub-rupee rounding edge in special-tax buckets (±99p) | Only if several capital-gain buckets are each under ₹1; no real case hits it; the golden sweep would catch a regression | 💰 (theoretical) | Task 20 golden review | OPEN |
| D7 | Slab-rate capital gains (`stcg_slab`) hand-tested only | No oracle golden case exists yet for a discriminating input | test gap (low) | Task 6/20 follow-up | OPEN |
| D8 | Browser PDF-worker configuration | Tests run in Node (pdf.js fake worker); the upload UI must set the worker | UI wiring | UI/plugin-era task | OPEN |
| D9 | `TaxPaymentsFrag` reconciliation of `tds`/`tcs` contract fields | `NormalizedIncome.tds/tcs` currently exist only for the mixed-presumptive warning condition | contract hygiene | Task 11 | OPEN |
| D10 | Normalizer must derive `deductionsOld['80tta_ttb']` (savings/FD split) | The engine cannot see the savings/FD split; the assembly stage owns the derivation (Task 5 rule). Form 16 supplies the printed 80TTA amount when present; 80TTB must be derived at assembly (register note from the 2026-10-23 review) | 💰 old-regime tax | Task 24 (explicit, assembly) | OPEN |
| D11 | Form 16 line 7(a)/7(b) treatment at assembly | Part B reports house-property/other-sources income already offered for TDS. **Owned explicitly by Task 24** (plan corrected 2026-10-23 after review): `reported` is **NEVER auto-added** (the HP head needs the `houseProperty`/`housePropertyNew` pair and 7(a) may be a loss); each non-zero line raises a warning telling the user to add it to that head. Zero means "none" and warns nothing. Test required in Task 24's e2e | 💰 total income | Task 24 (explicit) | OPEN |
| D12 | Cross-source reconciliation for ALL overlapping fields (founder directives 2026-10-23) | Every value carries its source (`prefill`/`form16`/`broker`/`manual`). Overlaps are compared to the paisa; a mismatch **never blocks** — it is a visible alert with both values + sources. `reconcileSources` also returns the resolved `use` values (single owner of precedence, **leaf-level**): **manual > form16 > prefill**; manual > broker for CG overlaps (alert names the broker figure); broker owns its domain otherwise. Identity rows need `manualIdentity` (prefill-only fields are not compared). Year consistency (`form16.fy` vs prefill/rate card) is a HARD typed error, not part of D12. The onus stays with the user. **Owned explicitly by Task 24** via `src/core/sourceReconciliation.ts` + its test | 💰 total income / credits (product trust) | Task 24 (explicit) | OPEN |
| D13 | Prefill detail validation (value-level) | Task 11's mapper previously only whitelisted keys. Plan amended 2026-10-23 after review: validates types, **JSON-number money via `toPaise(String(v))` with exponent/>2dp rejection** (never float math), ISO dates, PAN/TAN/IFSC formats, non-negative credits, duplicate rows on the schema's real keys `(kind,date,amount,bsrCode,serial)`; invalid values omitted and reported in `errors[]` with paths (never coerced/zeroed); `ok = errors empty`. Also declares the carrier shapes: `TaxPaymentsFrag` (schema `TaxPayment` requires BSRCode/DateDep/SrlNoOfChaln/Amt — incomplete rows are display-only, never fabricated) and `TdsTcsFrag` (**non-salary** TDS/TCS only; salary TDS stays with Task 14 to avoid double credit). Cross-source alerts stay Task 24 (D12); final schema/rule validation stays Tasks 21–23. **Owned explicitly by Task 11** | forms/credits correctness | Task 11 (explicit) | OPEN |
| D14 | `basicPlusDa` has no source | The §80CCD(2) 14%/10% cap is only applied when basic+DA is known; Form 16 does not print it, so a re-entered employer-NPS figure would be uncapped. Needs a manual input wired at assembly | 💰 old-regime deduction cap | Task 24 (manual input; Task 14 consumes) | OPEN |
| D15 | Real prefill.json sample (source-gated prerequisite for Task 11) | The prefill whitelist, field casing and payment-row shapes cannot be invented from docs; Task 11 starts only when a real e-portal prefill export is supplied (founder/source-gated, like the Form 16 PDFs). No generated samples | correctness of the mapper | Task 11 (explicit, source-gated) | OPEN |

Closed rows stay for history:

| # | Item | Closed by |
|---|------|-----------|
| — | Earlier deferrals — warnings channel, assembly owner, interest assumptions, money-guard scope, 44AD/44ADA profit floors, CG coherence, HP loss-cap note, `assertMoney` home — closed in commits `2681a7b` / `b461fcd` | — |
| — | 2026-10-23 review fixes: section 10 2(f) read, 80E education-loan support (engine + parser), missing-anchor warnings, drift-branch unit tests, `hpPreClampNet` trust-boundary validation | `c8652a5` |
