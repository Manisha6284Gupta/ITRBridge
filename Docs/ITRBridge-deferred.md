# ITRBridge — Deferred items register (living document)

Purpose: every consciously postponed item lives here with an owner and a status, so nothing is
lost when a session ends or the work ledger (git-ignored) is deleted.
**Rule:** when a task defers anything, add a row in the same commit. When an item is implemented,
mark it DONE with the commit hash — never delete the row silently.

Money-affecting rows (marked 💰) must be closed before any screen shows a final payable/refund figure.

| # | Item | Plain meaning | Impact | Owner | Status |
|---|------|---------------|--------|-------|--------|
| D1 | 234F late-filing fee (₹1,000 / ₹5,000) | The oracle and golden know the late fee; no task owns it yet | 💰 final payable | Task 20/24 | OPEN |
| D2 | s.89 relief (salary-arrears relief) | Needs a contract field and a user input; currently excluded from the golden sweep | 💰 final payable | contract/UI task (post-Task 11) | OPEN |
| D3 | "Municipal taxes exceed rent" warning | The engine only receives the netted property total; needs the raw property sheet | warning only | Task 11/24 normalizer | OPEN |
| D4 | Additional year support: rate card + `data/cbdt/` schemas + golden snapshot per year | The product is multi-year by design: the engine is rate-card-driven. Each new FY/TY adds a card + schema pack + snapshot — **no engine fork**. The Form 16 parser already reads any year; Task 24 routes the document's year to its card | 💰/forms (roadmap) | each new year (Task 3 pattern) | OPEN (roadmap) |
| D5 | Other-year static notices ("verify the TY 2026-27 form", etc.) | Only meaningful once a second year card exists (follows D4) | warning only | with D4 | OPEN |
| D6 | Sub-rupee rounding edge in special-tax buckets (±99p) | Only if several capital-gain buckets are each under ₹1; no real case hits it; the golden sweep would catch a regression | 💰 (theoretical) | Task 20 golden review | OPEN |
| D7 | Slab-rate capital gains (`stcg_slab`) hand-tested only | No oracle golden case exists yet for a discriminating input | test gap (low) | Task 6/20 follow-up | OPEN |
| D8 | Browser PDF-worker configuration | Tests run in Node (pdf.js fake worker); the upload UI must set the worker | UI wiring | UI/plugin-era task | OPEN |
| D9 | `TaxPaymentsFrag` reconciliation of `tds`/`tcs` contract fields | `NormalizedIncome.tds/tcs` currently exist only for the mixed-presumptive warning condition | contract hygiene | Task 11 | OPEN |
| D10 | Normalizer must derive `deductionsOld['80tta_ttb']` (savings/FD split) | The engine cannot see the savings/FD split; the normalizer owns the derivation (Task 5 rule). Form 16 supplies the printed 80TTA/TTB amount when present | 💰 old-regime tax | Task 11/24 | OPEN |
| D11 | Form 16 line 7(a)/7(b) treatment at assembly | Part B reports house-property/other-sources income already offered for TDS. **Owned explicitly by Task 24** (plan amended 2026-10-23): `mapForm16Income` surfaces them as `reported`; the orchestrator includes them only when that head is otherwise absent, and warns loudly on a possible double count. Fixture-level test required in Task 24's e2e | 💰 total income | Task 24 (explicit) | OPEN |
| D12 | Cross-source reconciliation for ALL overlapping fields (founder directives 2026-10-23) | Every value carries its source (`prefill`/`form16`/`broker`/`manual`). Overlaps are compared to the paisa; a mismatch **never blocks** — it is a visible alert listing both values + sources. The value used follows explicit precedence **manual > form16 > prefill** (broker owns its domain); the alert names the used value. The onus stays with the user (we never file). Covers identity, salary figures, professional tax, std deduction, TDS/TCS, advance/self-assessment tax, interest/dividend, B/F losses, Chapter VI-A, line-7 income — not TDS alone. **Owned explicitly by Task 24** via `src/core/sourceReconciliation.ts` | 💰 total income / credits (product trust) | Task 24 (explicit) | OPEN |
| D13 | Prefill detail validation (value-level) | Task 11's mapper previously only whitelisted keys. Plan amended 2026-10-23: the mapper validates types, money paise-exactness (one rupee→paise conversion), ISO dates, PAN/TAN/IFSC formats, non-negative credits, duplicate rows; invalid values are omitted and reported in `errors[]` with paths (never coerced/zeroed). Cross-source alerts stay Task 24 (D12); final schema/rule validation stays Tasks 21–23. **Owned explicitly by Task 11** | forms/credits correctness | Task 11 (explicit) | OPEN |

Closed rows stay for history:

| # | Item | Closed by |
|---|------|-----------|
| — | (none yet in this register; earlier deferrals — warnings channel, assembly owner, interest assumptions, money-guard scope, 44AD/44ADA profit floors, CG coherence, HP loss-cap note, `assertMoney` home — were closed in commits `2681a7b` / `b461fcd`) | — |
