# ITRBridge — Master Blueprint v2 (Confirmed)

**Status:** All points discussed and confirmed 1-by-1 with founder, Oct 2026.
**Supersedes:** `ITRBridge-master-blueprint.md` (v1 draft — kept untouched for reference; pricing/UX/calendar sections carried over unchanged below).
**Evidence pack:** `Research/direct-upload-verification.md` (CBDT signing mechanism unpacked from the official utility).

---

## 0. What changed vs the v1 draft

| # | Point | v1 draft said | v2 confirmed |
|---|---|---|---|
| 1 | Delivery path | User uploads JSON directly to portal | **MVP: JSON imports into the free ITD Offline Utility** (utility validates + signs + files). Direct upload via own registered Software Provider ID = post-MVP addon on the same code. |
| 2 | Forms & scope | ITR-1 … 4 | **Confirmed:** ITR-1/2/3/4; **hard cutoff turnover < ₹1 Cr** (no audit cases); crypto/VDA (s.115BBH) cut from v1. |
| 3 | Compute location | AWS Lambda (Python) | **Browser-first.** pdf.js + SheetJS + engine all run in the user's browser. No R2, no temp file store, no file shredding infra. MVP = a static site with **zero server-side state**. |
| 3b | Engine language | Python 3.12 runtime | **TypeScript** everywhere in production. itr-wala's Python engine is a **dev-time-only oracle** (local run, not shipped). |
| 4 | Workflow model | CI (GitHub Actions) | **Local-first**: oracle checks run via `npm test` on dev machine. CI optional later; nothing depends on public repos. |
| 5 | Edge & state | Workers + KV + R2 | **Workers + Durable Objects**, introduced **only in the payments phase**. KV rejected (60 s cross-colo staleness, 1 k writes/day free cap); R2 removed entirely. |
| 6 | Payments | Unlock JSON behind UPI QR | **Deferred** until the working model is validated with a real user. Design kept in appendix. |
| 7 | Validation | jsonschema gate only | **Three layers, all live before any real user**, plus human QA pass for the first 10–20 users (see §5). |
| 8 | Broker parsing | Shared parser dependency | **Option A: copy** `broker.ts`, `money.ts`, broker YAML profiles + fixtures into ITRBridge. TallyBridge stays untouched; reconcile later if ever worth it. |
| 9 | Build order | 3-day agent roadmap | **Working model first, payment plug later.** Order in §7. |

---

## 1. Product (unchanged core idea)

Zero-signup web utility: user drops **Form 16 PDF + ITD Prefill.json + broker P&L Excel (Zerodha/Groww/Upstox/Angel One)** → browser computes old-vs-new regime and compiles a CBDT-schema-valid ITR JSON → user imports it into the ITD Offline Utility and files.

**Founder milestone (definition of "the portal works"):** a real user's compiled JSON passes *utility → validate → file* end to end. We sign up for actual CBDT software-provider registration only after that.

**Legal posture ("dumb pipe", proudly):** never collect portal credentials, never submit on the user's behalf, never scrape the portal, no registered ERI ambitions in v1.

## 2. Scope (Point 2)

- **ITR-1:** salary + 1 house property + interest + 112A LTCG ≤ ₹1.25 L + agri ≤ ₹5 k.
- **ITR-2:** salary + capital gains (Schedule CG + ISIN-wise Schedule 112A); no business income.
- **ITR-3:** business/profession filers (the form gate selects it for a business head) — Part A-BS (no accounts summary), Part A-P&L (presumptive/speculative turnover), Schedule BP, Schedule CYLA/BFLA. v1 computes presumptive 44AD/44ADA business only; actual F&O/intraday business income is refused for manual review. No depreciation/manufacturing/audit schedules.
- **ITR-4:** presumptive (44AD/44ADA/44AE) + 112A ≤ ₹1.25 L.
- **Cuts (v1):** turnover ≥ ₹1 Cr (audit), crypto/VDA, brought-forward loss beyond the single Schedule-CFL question, FA/foreign assets, capital gains on non-equipment assignment, ITR-U.

## 3. Architecture (Points 3 + 3b/4 + 5)

> Full module/plugin architecture, tech-stack interactions, folder law and the complete diagram: **`Docs/ITRBridge-architecture.md`** (approval gate — supersedes the sketch below in detail; §3 sketch preserved for the elevator view).

```
Browser (100% of user-facing compute, ₹0/server/file)
  pdf.js (Form 16) · SheetJS (broker P&L) · Prefill.json (passthrough)
        ↓
  TS tax engine  ← dev-time oracle: itr-wala tax_engine.py, local pytest cross-check
        ↓
  TS CBDT compiler (envelope {ITR:{ITRx:{…}}}, PascalCase, full skeleton)
        ↓
  JSON download  →  user imports into ITD Offline Utility  →  utility validates + signs + files

Build: Astro 5 + React islands + Tailwind (+ Framer/Radix-shadcn) on Cloudflare Pages.
Server: none in MVP. In payments phase: Workers + Durable Objects (job_id → state), TTL'd.
```

Engine constants (SW ID / key / iterations, tax tables, schema filenames) live in **config files, not code** — ITD patches them mid-season.

## 4. Ground truths baked into the engine

- Envelope: `{"ITR":{"ITR1":{…}}}` etc.; PascalCase; schema folder = draft-04 JSON + Validation-Rules PDF per form (ITR-1 543 KB, ITR-2 723 KB, ITR-3 1.06 MB, ITR-4 637 KB).
- CreationInfo (`SWCreatedBy`/`SWVersionNo`/`SchemaVer`) is **re-stamped by the utility at import** — we emit safe defaults and don't fight it.
- Gates encoded in the form-selector: total income ≤ ₹50 L (ITR-1/4), any B/F loss knocks out ITR-1/4, 112A ≤ ₹1.25 L, cash-share > 5% drops presumptive cap ₹3 Cr→₹2 Cr, turnover ≥ ₹1 Cr → audit (out of scope).
- Prefill JSON = **input only** (camelCase + `additionalProperties: false`; no CG/business/112A slots).
- Money: paise-exact integers everywhere (reuse `parseAmount`/`addMoney` logic copied from TallyBridge).
- AY 2026-27 tax math cross-checked against Budget 2025-26 tables + itr-wala's 93 golden tests + fuzzer.

## 5. Validation doctrine (Point 7) — all three layers live before the pilot

| Layer | Source | Catches |
|---|---|---|
| 1. Official JSON Schema | `ITR-1/2/3/4_2026_Main_V*.json` from the portal download page | shape, enums, regex, required |
| 2. Hand-translated rules | Validation Rules PDFs, **scoped to schedules we emit** | cross-field arithmetic, conditional-mandatory, form-eligibility |
| 3. Utility-as-judge | extracted utility bundle `Research/cbdt-utility/u2024/` | the exact template + upload-frame logic the real utility applies |

Working rules that keep layer 2 small and layer 3 honest:

- **Totals are computed, never typed** — every "Col X = Col Y + Col Z" rule is satisfied by construction.
- ASCII hygiene sanitizer on every outgoing string (the #1 real-world cause of "Invalid hash value identified").
- Any "blank schedule" class of bug from full-skeleton discipline is caught by layer 3 templates.
- **Pilot QA gate:** first 10–20 users get one human eyeball on the compiled JSON before filing. Every real-user trip → new rule merged within 24 h with the anonymized fixture added to the suite.

## 6. TallyBridge reuse (Point 8) — Option A: copy

Copied into ITRBridge: `normalize/broker.ts` (multi-tab matcher), `normalize/money.ts` (paise-exact), `data/profiles/brokers/*.yaml` (column aliases), `data/fixtures/broker/*.xlsx` (real statement fixtures become engine tests). TallyBridge repo is not modified. Acknowledged cost: the two codebases can drift; reconcile only if it ever matters.

## 7. Build order (Point 9)

1. **Engine (TS)** — regime arbitration slab engine, surcharge/cess/87A/marginal relief, 111A/112A/112 special rates, form eligibility gates. Test = itr-wala oracle on 100+ synthetic cases + its 93 golden tests.
2. **Parsers (TS)** — Form 16 (pdf.js table extraction + reading order), broker P&L (copied matcher + YAML alias configs), Prefill.json mapper. Test = TallyBridge fixtures + anonymized Form 16 samples.
3. **Compiler (TS)** — one ITR family JSON per form, full skeleton, validation layers 1–3 in `npm test`.
4. **UI** — Astro + islands; dropzone → extraction cards → regime/summary → download JSON + 15-second guide into the utility import. Design tokens and plain-language dictionary from v1 §4 carried over unchanged.
5. **Payment plug** (deferred, only after milestone) — Razorpay dynamic UPI QR; see appendix.

**Definition of done for the working model:** founder + ≥1 non-technical real user file successfully through the actual ITD utility, with zero manual edits inside the utility needed beyond confirm-and-submit.

## 8. Carried over unchanged from v1 (still agreed)

- **Pricing** (₹125–₹199 intro, ₹149–₹249 standard across forms) — revisit after the pilot; **payments disabled** until then; the unlock flow moves from "download JSON" to "utility-import JSON".
- **12-month usage calendar** (July tsunami, AY-late tail, ITR-U shoulder, zero idle burn).
- **UX**: Obsidian/Emerald tokens, 4-stage journey, Dynamic Island ticker, plain-language + "Where do I find this?" guides.
- **Security posture**: files parsed in browser RAM only; nothing uploaded server-side in MVP; payments phase stores only job state (no documents, ever).

## Appendix A — Post-MVP: own registered Software Provider ID

Blocking-unlock for "user never opens the utility" direct upload. Evidence: official utility's signing = iterated HMAC-SHA256 with a per-AY key + SW ID embedded in the bundle (`Research/direct-upload-verification.md`); the portal does digest-verification, not an official-app allowlist. Registration is administrative (form + KYC docs + ITD approval → own SW ID + secret key + iteration count). ERI taxonomy Type 3 = "own offline software utility" — Tax2Win registered. **DecisionEmoji:** parked until the utility-import milestone passes; when unblocked, this is a signing flag on the existing compiler, plus in-browser signing (keeps plan C).

## Appendix B — Payments design sketch (Phase 5, deferred)

Razorpay dynamic UPI QR (`POST /v1/payments/event_type-payments/qr_codes`) with exact amount + `job_id`; unlock via `qr_code.credited` webhook; **idempotency header `x-razorpay-event-id`**; correlation by **`qr_id` only, never by amount**; fee ≈ 2.36% effective (2% + 18% GST on fee); reconcile in DO-paid-state, TTL'd job record (15 min). Complete design lands when the milestone is hit.

## Appendix C — Open / not-yet-locked

- AY 2026-27 constants inside v1.2.5's encrypted container — irrelevant for the MVP (utility re-stamps CreationInfo); needed only for the post-MVP direct-upload signing phase (3 acquisition paths in the research note).
- Bedrock/Nova unknown-broker-format fallback — kept from v1 as a future capability, not in the build path for v1.
