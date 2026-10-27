# ITRBridge — wedge, pricing & brand (decision doc, 23 Oct 2026)

Status: **pending founder approval** — reply with any ₹/wording change, else this is locked and feeds the UI phase.
Evidence base: `Research/competition-2026-10.md` (all competitor rows, cited).

---

## 1. Wedge & positioning

**Lead the marketing with capital gains + presumptive business (ITR-2/ITR-3/ITR-4); ship all four forms from day 1** (one pipeline covers them). Actual F&O/intraday business income is a manual-review path in v1.

Why this wedge:
- The free government utility already wins the *ideal* salaried ITR-1 — competing only there is weak.
- At capital gains/presumptive business the ITD portal gives **fields, not answers** (no turnover computation, no broker break-up import),
  and the market's answer is ₹1,500 (Clear CG plan) to **₹25,000** (personal CA for F&O).
- ₹249 for a broker-P&L → validated ITR-3 JSON is a category-defining price; credibility earned there
  commoditizes ITR-1 (₹49) almost for free.

Segments: individual residents, resident-only rules, non-audit (turnover < ₹1 Cr). Out-of-scope is printed, not hidden.

## 2. Price card (flat by form class — complexity never changes the price)

| Form | Price | Why |
|---|---|---|
| ITR-1 | **₹49** | Salaries; beats the ₹699–₹999 DIY floor by ~15× |
| ITR-4 | **₹99** | Presumptive business — one more parse lane |
| ITR-2 | **₹149** | Capital-gains schedules; market ₹1,500+ |
| ITR-3 | **₹249** | Broker P&L → BP/PL; market ₹2,500–₹25,000 |

**Card rules (each maps to a documented competitor crime):**
1. Full price card visible **before any data is entered** (vs Clear/TaxBuddy login-gates).
2. Payment only **after** the user sees their computed, validated result (vs pay-then-queue everywhere).
3. Same price regardless of income size, schedule count, or number of documents (vs income-banded ladders).
4. Displayed price is the **final price** — everything included (vs Tax2Win's "fees pop up after challan").
5. **Money-back:** if the ITD offline utility fails to import the JSON (mechanism, not user data errors) → 100%
   refund by email within 48h, no questions. This is our liability token replacing the CA's signature.
6. Support promise: **a human answers by email within 48h** — one question at a time, no chatbot loop (vs the
   #1 complaint pattern across Clear/TaxBuddy/Tax2Win).

## 3. Brand

**Name:** ITRBridge (working name → final unless renamed).
**One-liner:** *"One price. No login. Your data never leaves your laptop."*
**Support lines:**
- See your tax computed before you pay a rupee.
- Validated against the government's own schema (report attached to every compile).
- Import into the free government utility in two minutes — with the video.
**Anti-brief (we never do):** upsells · income-banded pricing · login-before-value · chatbot-only support ·
surprise fees · "no refund once anyone looked" · PAN stored server-side.

## 4. Honest walls (printed on the product page)

Not supported in v1 — stated up front, never behind "Coming Soon":
NRI / foreign assets & RSUs · crypto/VDA · audit-required turnover (≥ ₹1 Cr) · ITR-U · e-filing submission
(you file via the free utility; we never touch the portal — no credentials, ever).

## 5. Launch gates (all must be true before the price card goes live)

1. Core 24-task pipeline green (plan: `docs/superpowers/plans/2026-10-22-itrbridge-core-pipeline.md`).
2. Founder golden spot-reviews signed (Tasks 4/10/12/20 inputs).
3. Policy + pricing pages live; money-back terms written.
4. L3's AY-2026 template TODO resolved or the exact-validation claim carefully worded.
5. Payments (Razorpay QR / qr_id) integrated per blueprint Appendix B — currently parked, activates here.

## 6. Open items

- Final brand name + domain.
- Any ₹ adjustment on the card (defaults proposed above).
- Payment rails implementation (parked until integration phase).
