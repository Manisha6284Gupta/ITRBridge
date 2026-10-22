# Competition research — Indian ITR filing, 23 Oct 2026 (AY 2026-27 belated season)

Aggregated from 4 parallel research agents (≈ 45 fetches/searches + 6 Trustpilot API samples).
Purpose: what competitors sell / how their funnels + pricing work / user pain → how ITRBridge becomes
**simple · straight · cheap · to-the-point**. All prices as displayed on cited pages on this date —
re-verify before publishing (late-Oct discount season shifts weekly).

⚠️ Not created anywhere: "trial run" = page-level funnel walkthrough + review mining, no accounts/PANs used.

---

## 0. TL;DR market map

| Player | Backing/scale | What they actually sell | Representative price today | Big complaint |
|---|---|---|---|---|
| Clear (ClearTax) | $140M raised, ~$700M val (2021); B2B SaaS is the cash cow | Free software funnel → **CA-assisted humans** + lettuces of VAS | Free (salary only) → ₹506 CG self-serve → ₹2,499 assisted → ₹5,999/₹14,999 elite | 1.8/5 Trustpilot; paid experts do data entry; deadline glitches → user pays the ₹5k late fee |
| TaxBuddy (SSBA) | ₹16.9 Cr paid-up cap; ERI-registered; 3,000 experts | **People**, with an AI-DIY wrapper as funnel | ₹699 DIY / ₹999 assisted / ₹2,499 F&O / ₹9,999 premium / ₹21,199 scrutiny | 4.3/5 but chatbot-loop complaints; refund refused "summary = service delivered"; login gates everything |
| Quicko | $280K (Zerodha Rainmatter); 2M+ users claim | **Software first** — closest to a true self-serve product | Free ≤₹12L no-CG; ₹999 essential; ₹1,499 elite | No Trustpilot; "Coming Soon" holes for VDA/audit/revision; ITR-3 edge-case distrust |
| Tax2Win | Jaipur services firm; 3M users claim | **Human CA time** (+ DIY feeder priced by income band) | DIY ₹678–₹1,787 by income; eCA ₹2,314–₹12,704 | Peak-season CA ghosting; fees revealed after challan; refund refusals |
| myITreturn (Skorydov) | Oldest ERI (ERIP000249); 2M+ returns | Free self-serve as bait; **assisted humans** real product (₹2,200/₹5,000) | Self ₹0; assisted ₹2,200/₹5,000 +tax | Stale homepage price cards (₹199/₹500/₹1,000 vs "FREE"); no contact number (Play reviews) |
| **ezTax** (MYD Labs, Hyderabad) | ERI Type-2&3; 30L+ users claim | **Closest competitor** — cheap self-serve + assisted | Self-serve **from ₹249** (auto-rises with complexity); assisted ₹974–₹14,999 | Account + email-activation wall; complexity auto-upsell (crypto ₹1,499+) |
| Broker wave (Groww, Angel One, Paytm, Upstox) | Distribution, not products | **ClearTax toll-gate via broker prefill** (Groww & Angel One embed Clear; Paytm ₹11 intro offer; Upstox↔Quicko referrals) | ₹11 (Paytm intro) – discounted Clear plans | Consent-screen + "exclusive discount" funnels into the same Clear upsell maze |
| Zerodha | Not a filing product | Tax准备好 P&L/CG reports only; routes users to ITR-3/4 | ₹0 | Third parties float on its exports (Clear's Zerodha-upload funnel) |
| ET Money | Times Internet | Exit/unclear; report-download paywall anger | ₹999 CG report fee | "PSA: charging ₹999 to download CG report — scam" |
| **Government (ITD portal + offline utility)** | State | The actual free baseline: prefill + JSON offline utility | ₹0 (+₹1k late fee if missed) | Fine for ideal salaried ITR-1; CG = aggregates only, F&O = zero help (no turnover computation); mode-select bugs |

**Clearance math:** nobody in India does *no-signup + flat micro price + self-file-with-portable-JSON*.
Closest artifact: ezTax ₹249 self-serve (signup required). Most expensive human edge: F&O/audit ₹25k personal-CA quotes.

---

## 1. Clear (ClearTax / clear.in) — self-serve software is bait, humans are the product

- Verified prices (Oct 2026): self-serve CG/rental plan "starts at ₹506 ~~₹1,269~~"
  (cleartax.in/itr-2-filing); expert-assisted salaried "Basic ₹5,000 ~~₹2,499~~"; traders "Basic ₹6,247
  ~~₹2,499~~"; Elite ₹5,999; Luxe ₹14,999 year-round (cleartax.in).
- Free tier = only the simplest salary return; **each new income type walks up a price ring** (rental → CG →
  F&O → foreign), then "Hire an Expert."
- Funnel: signup gate before forms → PAN/OTP prefill → Form 16 upload → price ring shown per complexity.
- Upsell surface: notices ("Notice Protect"), scrutiny defence, Luxe advisory, ELSS/fund cross-sell, Black app.
- Backing: Defmacro Software, 2011; $75M Series C Oct 2021 (Kora+Stripe) at ~$700M; $25M ARR then;
  on-site claims 8M+ users, ₹5,346 Cr lifetime refunds; GST/e-invoice B2B is the real business.
- Trustpilot **1.8/5** (~42 sampled; 16×1★ in sample). Recurring: AI-only support; paid plans do data entry
  ("assistance primarily consisted of entering the figures from the documents I had already uploaded");
  wrong-form costs ₹17k extra tax (ITR-2 vs ITR-3, refile took 20 days/40 emails); deadline glitch → user pays
  ₹5k fine; refund refusals; PAN-deletion impossible (reddit r/cleartax).
- **Steal:** honesty as positioning ("we compute, you verify, you file"); per-source price-ladders are a gouging
  tell — never copy.

## 2. TaxBuddy (SSBA Innovations, taxbuddy.com) — AI-DIY wrapper over a services firm

- Verified prices: DIY "Salary + 1 House Property ₹699"; assisted ₹999; F&O ₹2,499; Premium ₹9,999
  (+₹1k BS/PL, +₹499 10E); scrutiny "from ₹21,199" (taxbuddy.com/itr-price). 18% GST extra on base.
- **Login gate on every filing CTA** (itr.taxbuddy.com/log/...), pricing page public but tools locked.
- ~20-services menu: notices, lower-deduction certs, US tax, MyBizCFO, appeals, HUF…, ERI-registered,
  refund policy: no refund once expert touches summary.
- Trustpilot 4.3/5 (166) but sampled 1★s: chatbot loop, unanswered week-long chats, wrong computation, ITD
  notice a year later, "first ask for payment". Every 5★ names a specific consultant (named human = the magnet).
- **Steal:** free-notice-checklist-with-filing (their "free notice compliance" costs them little); the named-human
  trust pattern (we can offer named human *by email* at zero COGS). **Avoid:** refunds-weaponized; login-before-value.

## 3. Quicko (quicko.com) — best-dressed incumbent in OUR lane

- Verified prices: **Basic Free ("Always!")** — income ≤ ₹12L, residents, salary+HP+OS, no CG;
  Essential **₹999** single-pass (adds CG + presumptive); Elite **₹1,499** (unlimited income/status/foreign,
  incl NRIs, notice support*). "Zero setup fees or hidden charges."
- Honest tier table **admits "Coming Soon!"** for VDA, unlisted shares, company-director, ITR-with-audit,
  amend-ITR — high-value edge cases they can't automate.
- Backed by Zerodha Rainmatter ($280K); product-first (Sandbox APIs, qna.tax, Quicko Pro CA marketplace).
- Reddit: UX praised ("Quicko felt clean, modern"); still 1★ cases "Quicko butchered my ITR-3 — 80C missed
  in one sub summation line in JSON".
- **Steal:** see-the-price-before-signup; flat one-time copy; "Coming Soon" honesty (we show static in/out-of-scope
  walls instead of limbo). **Avoid:** income ≤₹12L/CG-in-basic trap lines — our free tier computes everything
  it can detect and says exactly when it can't.

## 4. Tax2Win (Winiin Taxscope, tax2win.in) — human-time economics

- Verified prices: eCA assisted ₹2,314 (single F16) → ₹12,704 (foreign); **DIY priced by income band**
  ₹678 (0–5L) / ₹870 / ₹1,787 — all +tax; "free filing" claimed in FAQ *and* paid DIY cards on the same page
  (the free tier is deliberately murky).
- Mandatory mobile-OTP signup; upload happens before price; FOMO discounts.
- Complaints: MouthShut "charged 1,762 then wanted ₹3,000 more to refile — just get a CA for ₹1,500 instead";
  Trustpilot 3.1: paid ₹2,900–6,000, CA ghosted 20+ calls; 23 Sep 2026 1★ fresh this season; fee revealed
  "only after I paid challan"; 12 five-star reviews are one-word texts (solicitation pattern).
- **Steal:** Form-16/broker-upload as the hero hook; regime-comparison as feature #1. **Avoid:** pay-first-human-bottleneck;
  income-banded pricing; contradictory free-tier claims.

## 5. myITreturn (Skorydov, Mumbai) — hybrid bait ladder, oldest ERI

- Pricing page: self-filing "Absolutely FREE (No Taxes)" — but homepage retains legacy ₹199/₹500/₹1,000 cards;
  assisted ₹2,200 / ₹5,000 +tax; notices ₹1,499+. ERI ERIP000249; 2M+ returns claim.
- **Steal:** nothing new; validate that free self-serve never converts complexity — their real revenue is ₹2,200+ humans.
- Avoid: stale pages (template FAQ "How does Front's pricing work?" still on-page) — stale pages destroy trust faster than bad UX.

## 6. ezTax (MYD Labs, eztax.in) — closest existing competitor

- Self-serve **from ₹249** (S0 <₹5L flat ₹249; "auto selects based on your data"; crypto from ₹1,499);
  copy line: "We don't change price based on your income level. Always lowest pricing, guaranteed."
  Assisted ₹974–₹14,999 (+GST). ERI Type-2&3, 30L+ users claim, since 2016.
- Self-serve requires account + email-activation; assisted advertises "Quick Pay (no signup needed)" — for
  *buying humans*, not software (page 404s — flow unverified).
- **Validates:** ₹249 is a proven WTP point for self-serve e-filing; "no surprises" messaging works.
- **Open lane we take:** ₹49–99 × zero-signup × self-file-into-government-utility. Nobody occupies it.

## 7. Broker/fin-tech distribution wave — ClearTax won it

- **Groww:** since 8 Jul 2026, "File Tax" in-app → consent screen → data shared to **ClearTax** → "exclusive
  discounts" on paid Clear plans (groww.in/updates/cleartax-integration-on-groww).
- **Angel One:** ClearTax under "Quick Tools" (27 Jul 2026); email-OTP → CG auto-fetch → PAN link → pay a filing
  fee; the broker's own disclaimer: "only as a referral/redirection facilitator," service solely by Clear,
  outside exchange redressal.
- **Paytm:** 27 Jul 2026 partnership — ITR filing "starting at ₹11" intro (ET/Moneycontrol/Livemint) → ClearTax funnel.
- **Upstox:** partner-of-Quicko + Clear content; Zerodha stays a *report exporter* (Tax P&L / CG statements),
  third parties build funnels on those exports (Clear's Zerodha-upload page; aktai.app experiment).
- **ET Money:** charging ₹999 for the CG report download (reddit PSA) — report-gate resentment.
- Lesson: price/handoff wars with embedded brand funnels are unwinnable; the no-signup no-data-share posture is
  the opposite pitch ("your broker shares your investments with ClearTax; we never see your data").

## 8. Free government baseline (the true #1 competitor)

- ₹0 path: portal prefill (AIS/26AS) → online form **or** offline utility (ITR-1–4 and ITR-5–7 as two utilities) →
  JSON import → compute → file → e-verify.
- Salaried ITR-1 ideal case: genuinely adequate.
- CG: prefill gives aggregates only; broker break-ups must be typed by hand; 112A ≤ ₹1.25L exemption is the
  one carve-out ITR-1/4 accept; any 111A/other-LT/current-loss → ITR-2 (verify-vs-pay territory).
- F&O/intraday: zero help — no turnover computation, no P&L import; Zerodha's own docs say "use ITR-3 or 4".
- UX recurring pain quotes: mode-of-filing options vanish after selecting AY (belated bug threads), "pain in the
  ass", ₹1,000 late fines from friction.
- Where the whole paid market (and we) sits: the moment CG/F&O enters, ITD gives form fields, not computed results.

## 9. Legal plumbing (ERI)

- ERI scheme (Type 1/2/3, undertaking, bank guarantee, audit for 2/3) is a license to **submit** returns for
  others — not a requirement to *prepare*. Preparation-only, never-transmit tools sit outside the gate
  (inference from the scheme's stated purpose — flagged for formal legal review before real revenue).
- Market behavior already matches "referral facilitator" posture (Angel One's own disclaimer). Keep the dumb-pipe
  line: no portal credentials, no submission, user files via the free utility.

## 10. Voice of customer (Trustpilot API samples + reddit sweeps)

| Brand | TP rating | Sampled | Dominant complaints |
|---|---|---|---|
| ClearTax | 1.8/5 | 20 | AI-only support; glitch → user pays ₹5k late fee; "expert" = data entry; refunds ignored |
| TaxBuddy | 4.3/5 | 20 | Chatbot loops, no phone; "summary = service delivered" refund rule; misfile → notice a year later |
| Tax2Win | 3.1/5 | 20 | CA ghosting in peak weeks; fees pop after challan; refund refusals; 5★ wave looks solicited |
| Quicko | — | — | No TP profile; reddit: ITR-3 edge distrust ("butchered my ITR-3; JSON irony noted") |
| myITreturn | — | — | No TP profile; Play-store: no contact number, silent support |

Ranked pain patterns (cross-brand):
1. **Post-payment support collapse** (chatbotization, no phone, no escalation).
2. **Platform failure near deadline transfers the fine to the user** (₹5,000 late fees cited repeatedly).
3. **Paid "expert" = data entry with wrong-form mistakes** (ITR-2/ITR-3 mix-up cost ₹17k extra tax; notice after a year).
4. **Refund policy weaponized** ("we gave a summary ⇒ service delivered").
5. **Price opacity + complexity-gated jumps of 4–20×** (₹1,500 CG; ₹8k ITR-2 via CA; ₹25k F&O personal-CA quote).
6. **Every 5★ review names a specific human** — reachable named people are the actual paid commodity.
7. **Privacy/data anxiety** (PAN deletion impossible; "your data is not safe here").
8. **Notice-aftercare vacuum** — vendor vanishes when the department writes back; users pay again.

## 11. Synthesis — how ITRBridge becomes simple / straight / cheap / to-the-point

**Simple**
- One screen per step: drop files → 5 Q&A (hpCount, disqualifiers, bank/refund details) → compiled preview → download JSON → 2-min import guide.
- Zero signup, zero email, zero OTP, zero phone — PII never leaves the browser (IndexedDB only). Privacy is the trust moat everyone else's funders can't copy.
- UI is form-locked to what the parser detected (ITR-3 users never see ITR-1 noise; out-of-scope items get a static wall, not a "Coming Soon" limbo).

**Straight**
- One price card visible before any data is entered: flat by form class (e.g. ITR-1/4 ₹49–99 · ITR-2 ₹99–149 · ITR-3 ₹249 — final rubric to pin). Complexity and CG never change the price; "the price you see is the price you pay" beats every ladder above.
- Payment only AFTER the user sees their computed result (see-before-pay kills the #1 quoted trust crime: pay-first + surprise fees).
- Honest in-scope/out-of-scope statement printed on the product page (VDA/FA/audit out — same honesty Quicko fakes with "Coming Soon").

**Cheap**
- ₹49–249 undercuts the self-serve floor (₹249 ezTax / ₹699 TaxBuddy / ₹999 Quicko) by 3–20×; the price is *validated by the market* (₹249 proven; ₹11 shows intro pricing works at zero trust).
- The value wedge that justifies paying: F&O/broker P&L → validated ITR-3 JSON at ₹249 vs market ₹2,500–₹25,000; CG → validated ITR-2 JSON vs "₹1,500 and pray".

**To the point**
- Sell reductions in confusion, not labour: free computation preview with L1/L2 validation reports attached (the reports themselves are the demo).
- Bundle: notice-radar checklist PDF + "human answers by email within 48h, one question one answer" promise (copies the named-human magnet at ~zero COGS).
- SEO/distribution via the file format: "<broker> tax P&L → ITR-3 JSON", "Form 16 → ITR-1 without signup", "Groww ClearTax alternative" long-tails where the funnels above already rank.

**Must-not do** (hall of shame found in research): login-before-value; income-banded pricing; free-tier contradiction;
pay-then-queue; surprise fees after challan; "no refund once anyone looked"; PAN stored server-side without deletion;
AI-chat-only support.

---
*Method notes: no accounts created; Trustpilot samples via dataforseo (5 domains × 10–20 reviews, $0.009 total);
everyব price cited to a page — treat as a snapshot; ezTax Quick-Pay flow, Paytm ₹11 fine print, and Clear
standard-plan prices unverified in this pass. ERI conclusion flagged for lawyer review before monetization.*
