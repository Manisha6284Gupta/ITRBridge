# ITR-Flow: Zero-Scrutiny "Pay-Per-Task" CBDT Tax JSON Compiler
**Master Product, Architecture, UX, Security & Execution Blueprint**

---

## 1. Executive Summary & Legal Doctrine

* **Core Concept:** A stateless, zero-signup, pay-per-task web utility that converts raw user tax documents (Form 16 PDFs, ITD Prefill JSONs, Broker Tax P&L Excels, and camera-scanned receipts) into 100% schema-validated **CBDT JSON files** ready for direct upload to `incometax.gov.in`.
* **The "Dumb Pipe" Regulatory Defense:**
  * Operates strictly as a client-initiated file format converter and schema compiler—**not** a licensed e-Return Intermediary (ERI) or tax advisory service.
  * Zero government portal scraping, zero user credential/OTP collection, and zero permanent database storage.
  * The user downloads the compiled `.json` file and uploads it to the official Income Tax portal themselves, retaining full statutory verification responsibility.
* **Product Scope (What to Build vs. Skip):**
  * **ITR-1 (Sahaj):** Salaried individuals, 1 house property, savings/FD interest, and LTCG (Section 112A) up to ₹1.25 Lakh.
  * **ITR-4 (Sugam):** Freelancers/Professionals (Section 44ADA) and small businesses/shopkeepers (Section 44AD) declaring presumptive profit, plus LTCG up to ₹1.25 Lakh. *(90% identical to ITR-1 schema; adds Schedule BP presumptive fields and 4 summary financial numbers).*
  * **ITR-2:** Salaried/non-business individuals with stock/mutual fund capital gains (Schedule CG & ISIN-wise Schedule 112A with mandatory quarterly breakups).
  * **ITR-3 (Business/Presumptive Scope):** Selected for a business/profession head. v1 computes presumptive 44AD/44ADA business only; actual F&O/intraday business income is refused for manual review. Auto-populates the 4 relevant schedules: `Part A-BS` (No Accounts summary), `Part A-P&L` (presumptive/speculative turnover), `Schedule BP`, and `Schedule CYLA/BFLA` (loss carry-forward). Excludes factory depreciation, manufacturing, and audit schedules.
  * **Explicitly Excluded:** **ITR-5** (LLPs/Firms), **ITR-6** (Pvt Ltd Companies), and **ITR-7** (Trusts) due to complex partnership deed math (Section 40(b)), MCA cross-audits, and mandatory hardware DSC tokens.

---

## 2. Market Arbitrage, Pricing & Annual Usage Calendar

### A. Pricing Strategy (Inclusive of 18% GST)
* **ITR-1 JSON:** ₹25 (Introductory) $\rightarrow$ ₹49 (Standard)
* **ITR-4 JSON (Freelancers / Presumptive):** ₹49 (Introductory) $\rightarrow$ ₹79 (Standard)
* **ITR-2 JSON (Unlimited Capital Gains Import):** ₹49 (Introductory) $\rightarrow$ ₹99 (Standard)
* **ITR-3 JSON (Business / Presumptive Compiler):** ₹99 (Introductory) $\rightarrow$ ₹149 (Standard)

*Competitor Context:* ClearTax, Quicko, and TaxBuddy charge ₹999 to ₹5,999 for ITR-2/3/4, locking broker Excel imports behind steep paywalls and spamming users via call centers. ITR-Flow wins on micro-pricing, zero login, and zero spam calls.

### B. The 12-Month Tax Usage Calendar
* **June 15 – July 31 (Peak Tsunami - 65% Volume):** Form 16s are issued; salaried employees and retail investors scramble to file ITR-1, ITR-2, and ITR-4 before the July 31 deadline.
* **August 1 – October 31 (Sustained High Volume - 20% Volume):** business filers compile presumptive ITR-3/ITR-4 returns up to the August/September deadlines. Actual F&O/intraday business income is a manual-review path in v1.
* **November 1 – December 31 (Steady Tail - 10% Volume):** Belated (`139(4)`) and Revised (`139(5)`) returns for missed deadlines or omitted disclosures.
* **January – May (Baseline - 5% Volume):** **ITR-U (Updated Returns)** for taxpayers responding to automated ITD mismatch notices, plus advance tax estimations.
* **Zero Idle Burn:** 100% serverless architecture ensures ₹0 infrastructure cost during off-peak days.

### C. Pvt Ltd Accounting & GST / ITC Offset
* Razorpay Corporate Account registered under the Pvt Ltd entity.
* Domestic B2C sales include 18% Output GST. This liability is offset directly against the company's accumulated **Electronic Credit Ledger (Input Tax Credit / ITC Wallet)** from business expenses (hardware, cloud bills, payment gateway GST, CA fees), resulting in zero cash tax outflow until the ITC wallet is exhausted.

---

## 3. Locked-In Technical Stack & Serverless Architecture

* **Frontend Framework:** **Astro 5 + React Islands** hosted on **Cloudflare Pages** (₹0 static hosting). Astro compiles 100+ programmatic SEO landing pages into pure static HTML at build time for instant Google indexing; React hydrates the interactive compiler workspace.
* **Styling & Motion:** **Tailwind CSS + Framer Motion** + **Radix UI / shadcn** primitives.
* **In-Browser Local OCR:** **Tesseract.js (WebAssembly Worker)** running 100% inside client browser RAM for physical receipt scanning.
* **Edge Routing & State:** **Cloudflare Workers** managing requests + **Cloudflare KV** storing ephemeral job states (`PENDING`, `PAID`, `COMPLETED`) with a strict **15-minute TTL**.
* **Temporary Staging Buffer:** **Cloudflare R2** holding uploaded documents with an automated **1-hour deletion lifecycle rule** + manual shred webhook.
* **Core Tax & Parser Engine:** **AWS Lambda (Python 3.12)** using `pdfplumber` (Form 16), `openpyxl`/`pandas` (Broker P&L), `pydantic` (validation), and `jsonschema` (CBDT verification).
* **AI Schema Fallback:** **Amazon Bedrock (Amazon Nova Micro / Lite)** covered by AWS Activate credits, used strictly to map unrecognized broker/document headers into the universal data contract.
* **Payments:** **Razorpay Dynamic UPI QR API** (`POST /v1/payments/qr_codes`). Embeds exact amount and `job_id` into the QR payload; auto-unlocks downloads via `payment.captured` webhook in 2–4 seconds.

---

## 4. Apple-Grade UX Flow & Plain-Language System

### A. Visual Design Tokens ("Obsidian & Emerald Ray")
* **Background Canvas:** `#09090b` (Deep Obsidian).
* **Surface Cards:** `#121215` with 1px subtle borders (`#27272a`) and frosted glass overlays (`backdrop-blur-xl`).
* **Accent:** Neon Mint / Emerald (`#10b981`) with subtle radial ambient glow (`rgba(16, 185, 129, 0.08)`).
* **Typography:** `Geist Sans` or `Inter` for clean UI hierarchy; `JetBrains Mono` for PANs, currency figures, and system badges.

### B. The 4-Stage Apple-Like User Journey
1. **Zero-Scroll Dropzone Hero:** User lands directly on the workspace—no marketing fluff or login walls. Pill switcher selects the target flow. Accepts simultaneous drops of `Prefill.json`, `Form 16 PDF`, and `Broker Tax P&L .xlsx` (reusing the modular broker parser from TallyBridge).
2. **The Extraction Canvas & Dynamic Island:**
   * Instead of a 40-field blank form, a fluid **Live Receipt Card** assembles immediately: *"We found 94% of your return ready. 3 missing confirmations to finalize."*
   * A floating top **Dynamic Island** pill shows real-time status: `🟢 AY 2026-27 • Estimated Refund: ₹14,200`. Every edit recalculates the ticker live with spring animations.
3. **Progressive Disclosure & Auto-Regime Arbitration:**
   * The engine calculates **Old vs. New Tax Regime** automatically in the background.
   * Since 85%+ of users save more under the New Regime, **all Old Regime deduction prompts (80C, 80D, HRA receipts) are hidden by default**, showing a single confirmation toggle.
   * Only if the Old Regime saves money (or the user toggles it) do the specific missing document drawers smoothly expand.
   * Inline tap-to-edit on all numbers; lateral 4px macOS-style shake animation on invalid PAN/checksum entries.
4. **Three-Tap Dynamic UPI Checkout:**
   * User reviews the full tax summary and regime comparison for **₹0**.
   * Clicks **"Unlock Official CBDT Upload JSON"** $\rightarrow$ scans the Dynamic UPI QR $\rightarrow$ QR morphs into an emerald checkmark $\rightarrow$ `.json` auto-downloads alongside a 15-second visual guide on where to upload it on `incometax.gov.in`.

### C. Plain-Language Translation Dictionary & Retrieval Guides
Eliminate all tax jargon (`Section 80D`, `80TTA`, `10(13A)`) from the primary UI. Pair every plain-English question with an expandable **"Where do I find this?"** helper:

| Statutory Rule | Plain-Language UI Prompt | Inline "How to Retrieve" Visual Guide |
| :--- | :--- | :--- |
| **Sec 56(2)(id) / 80TTA / 80TTB** | **"Did your bank account earn any interest this year?"** | **NetBanking:** Accounts $\rightarrow$ *Download Interest Certificate*.<br>**ITD Portal:** Open *AIS* $\rightarrow$ Check Line `SFT-005`. |
| **Sec 80D (Medical)** | **"Did you pay health insurance for yourself or parents?"** | requires Insurer Name + Policy Number + Amount. Search email for *"80D Certificate"* or use the **Hold to Camera** button. |
| **Sec 10(13A) (HRA)** | **"Are you paying rent for your home?"** | Requires Place of Work, Rent Paid, and Landlord PAN (if rent > ₹1,00,000/yr). Offers safe fallback adjustment if PAN is unavailable. |
| **Sec 24(b) / 80EE** | **"Do you have an active home loan?"** | Download the 1-page *"Provisional Interest Certificate"* from SBI/HDFC/ICICI portal (extracts Bank Name, Loan Acc No, Sanction Date, and Balance). |
| **Sec 80C** | **"Did you invest in PPF, ELSS, or Life Insurance?"** | Prompts for Policy/Document Number and amount (only shown if Old Regime is active). |

---

## 5. Security, Privacy & Zero-Knowledge Camera Architecture

Security is engineered into the pipeline and marketed via prominent inline badges below the dropzone:

1. **In-Browser WASM Privacy Camera ("Continuity Camera" UX):**
   * Users click **`[ 📷 Hold Receipt to Camera ]`** for physical insurance policies, rent slips, or loan letters.
   * HTML5 `getUserMedia` captures the frame to an offscreen `<canvas>` inside a frosted scanning reticle.
   * **Tesseract.js (WebAssembly Worker)** extracts Policy Numbers and Amounts **100% locally inside browser RAM**, populates the input boxes, and destroys the image buffer. **Zero image bytes ever leave the user's device.**
2. **Client-Side PII Shield:** Browser-side JS (`pdf.js` / `SheetJS`) parses files locally before upload to scrub unnecessary sensitive metadata where applicable, while keeping required tax identifiers encrypted in transit via **TLS 1.3**.
3. **RAM-Only Execution & 15-Min Auto-Purge:** No relational databases (no Postgres/MongoDB). Files live only in ephemeral memory/R2 with a live 15-minute countdown timer.
4. **Cryptographic Instant Shredder:** Post-download button **`[ 🗑️ Shred My Data Now ]`** triggers an immediate `DELETE` call to purge R2 and KV buffers, returning a `SHA-256 Buffer Shredded` confirmation badge.

---

## 6. Separation of Code & Data (Anti-Vibe Coding Engineering)

To ensure zero system breakage when brokers or the CBDT update formats, code logic is strictly decoupled from data schemas:

1. **Modular Shared Parser (`/parsers/broker_pnl.py`):**
   * Reuses the core deterministic Excel parser from TallyBridge to extract Equity Trades (ISIN, Buy/Sell Dates, Quantity, Value, STCG, LTCG), F&O Turnover (absolute profit + absolute loss), Intraday P&L, and STT/Brokerage charges.
2. **Dynamic LLM Schema Mapper & KV Caching:**
   * All inputs normalize into a single strict **Universal Tax Profile (`Pydantic` gatekeeper model)**.
   * Known broker/document layouts use declarative JSON configs (`/schemas/brokers/zerodha_v1.json`).
   * If a user uploads an unrecognized broker statement, Lambda sends only the header row and 3 sample rows to **Amazon Nova Micro** to generate a column-mapping dictionary on the fly, caching that mapping in **Cloudflare KV** so all future uploads of that format run deterministically for **₹0 AI cost**.
3. **Official CBDT JSON Schema Gatekeeper:**
   * Download official annual CBDT schemas (`ITR-1_Main.json`, `ITR-2_Main.json`, `ITR-3_Main.json`, `ITR-4_Main.json`) into `/schemas/cbdt/`.
   * Before displaying the Razorpay QR code, the compiled output must pass `jsonschema.validate(instance=compiled_itr, schema=official_cbdt_schema)`. If validation fails, execution halts with a clear field error—guaranteeing **0 validation errors** when the user uploads the paid file to the government portal.
4. **Automated CI/CD Fixture Suite (`/tests/fixtures/`):**
   * Maintain a `pytest` suite containing anonymized Form 16 PDFs, multi-page Zerodha/Groww P&L sheets, and ITD `Prefill.json` files. GitHub Actions blocks deployment if any fixture fails CBDT schema validation.

---

## 7. 3-Day CLI Agent Build Roadmap

* **Day 1: Core Parsers, Tax Math & CBDT Schema Validator (Python)**
  * Set up `/schemas/cbdt/` with official CBDT JSON schemas for ITR-1, 2, 3, and 4.
  * Build the `UnifiedTaxProfile` Pydantic gatekeeper models and the Old vs. New Regime comparative tax calculator.
  * Integrate `/parsers/form16_pdf.py`, `/parsers/prefill_json.py`, and the shared `/parsers/broker_pnl.py`.
  * Build the deterministic CBDT JSON compilers and bind the `jsonschema.validate()` assertion gate.
* **Day 2: Serverless Edge Pipeline & Dynamic UPI QR (Cloudflare + AWS)**
  * Deploy the Python engine to AWS Lambda with a signed Function URL and Bedrock Nova Micro fallback for unknown table headers.
  * Build Cloudflare Worker API routes (`POST /api/compile-preview`, `POST /api/create-qr`, `POST /api/webhook/razorpay`, `DELETE /api/shred`).
  * Configure Cloudflare KV (15-min TTL) and Cloudflare R2 (1-hr lifecycle policy).
* **Day 3: Apple-Grade Astro/React Frontend, WASM Camera & SEO**
  * Build the Astro 5 shell + React Islands using the Obsidian & Emerald Ray design system (`Geist` + `JetBrains Mono`).
  * Implement the Extraction Canvas, Dynamic Island tax refund ticker, Progressive Disclosure drawers, and Plain-Language retrieval modals.
  * Embed the client-side `Tesseract.js` WASM camera scanner and the post-checkout Instant Shredder button.
  * Generate 100+ static programmatic SEO pages from a declarative `seo_routes.json` file (e.g., `/zerodha-pnl-to-itr2-json`, `/fno-losses-itr3-json-compiler`, `/freelancer-44ada-itr4-json`).