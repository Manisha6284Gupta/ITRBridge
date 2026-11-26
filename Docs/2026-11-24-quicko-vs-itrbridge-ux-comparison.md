# Quicko vs ITRBridge: UX/UI comparison

Comparison of the live sites and screens from 2026-11-24.

> **Checked 2026-11-26 against the working tree.** The ITRBridge column was checked against the code and the current `/app` screen. The Quicko column and the screenshots named in §8 are notes from 24 November; those picture files are not in this repo, so the Quicko claims cannot be re-checked here.

## 1. Navigation

| Area | Quicko | ITRBridge |
|---|---|---|
| Top | Incomes, File, Deductions, Bank Accounts, Additional Details | 8-point left rail: Start, About you, Income, Deductions, Summary, Old or new, Fix these, Your file, step sheet |
| Flow | Dashboard → ITR start → Job setup wizard → Files page → manual ITR form | Start → Facts → Details → Income → Salary → Other income → Savings → Paid → Review |

Quicko is friendlier to first-time users; ITRBridge has the fundamentals (onboarding, forms, review, tax computation).

## 2. Where the forms live

- Quicko: Incomes/File/Deductions/Bank Accounts/Additional Details tabs, plus Tax Computation with tabs (Overview, Computation of Income & Tax, Regime Analyser, Loss Adjustment, Interest & Penalty, Tax Relief, Assets & Liabilities, Tax Audit, Financial Statements).
- ITRBridge: Left rail of 8 points and a step sheet; screens are Facts, Documents, Salary, Other income, Savings, Paid, Review, etc.

## 3. Field-by-field comparison

### Details / Personal info

- Quicko: Starts from PAN, name, DOB, gender; displays account menu and header with name/PAN.
- ITRBridge: Details screen asks name, PAN, address, state, PIN, bank row(s), and verification sections. Has a “Change” control in the review screen.

### Salary

- Quicko: Dedicated salary card, “Add Salary”, includes a hint and tax paid. Supports multiple employers.
- ITRBridge: Salary section includes employer name, gross salary, tax deducted, exemptions, address/nature, and a quiet “Required” mark. We show validation errors on submit.

### Bank accounts

- Quicko: Has “Add More Bank Accounts” and bank links (e.g. bankers/OTP redirects).
- ITRBridge: Details screen has a bank row group; supports multiple accounts for refunds and TDS.

### Income sources

- Quicko: Incomes tab with per-category cards: Salary, House Property, Capital Gains, Business & Profession, Other Incomes.
- ITRBridge: Income section includes Salary, Other income, Shares, and a menu for more categories.

### Savings/Deductions

- Quicko: Very dense deduction list with amounts per section.
- ITRBridge: Seven-gate savings screen (Investments, Interest, Health, Medical, Education loan, Disability, Donations).

### Tax computation

- Quicko: Tax Computation tab with live totals, tax due, ITR filing due date, regime analyser, loss adjustment, and a compliance audit.
- ITRBridge: Review screen with summary + ledger; tax computation visible but not yet as detailed as Quicko.

## 4. Validation

| Property | Quicko | ITRBridge |
|---|---|---|
| Inline blur | Yes (Angular validation messages on fields) | Mostly required-on-submit |
| Quiet marks | No (“Required” text) | Yes |
| Money formatting | ₹0,000 style with decimals | ₹12,00,000 style |
| Forms | Fast typings with real-time messages | Errors listed in one alert on submit |

## 5. UX differences (opportunities for our app)

- ITRBridge has fewer top-level steps: possibly merge 6 points into 3–4. This is a product decision, not a finding. The locked blueprint and the agreed top bar (brand, "You / Start" pill, save icon, theme switch) stay unless the founder changes them.
- ITRBridge doesn’t yet have a full Tax Computation page with tabs like Quicko.
- Some ITRBridge screens use separate steps where Quicko uses per-category cards inside one scrollable page.

## 6. Upload documents

| Document | Quicko | ITRBridge (today) |
|---|---|---|
| Form 16 (PDF) | Yes | Yes |
| Portal prefill (JSON) | Yes (same file type, auto prefill) | Yes |
| Broker statement (XLS/XLSX) | No | Yes |
| Form 26AS | Yes (not re-checked) | Yes — text-layer PDF reader in `src/ui/session/documents.ts` |
| AIS | Yes (not re-checked) | Yes — CSV/JSON/PDF reader in `src/ui/session/documents.ts` |
| Form 15D | Yes (not re-checked) | No reader today |
| 80C/80D/80G/Donation documents | No (not re-checked) | Yes for 80C/80D receipts — `deductions` reader in `src/ui/session/documents.ts` |
| Old ITR-1/2/3/4 | Yes | No |

## 7. Recommendation for future upgrades

1. Keep the AIS, 26AS and 80C/80D readers already built. The two paper kinds still missing are bank interest and Form 12BB — their parsers exist but are not wired in. Older returns need a founder decision.
2. Merge the 8-point rail into a 3–4-step flow.
3. Add a Tax Computation screen with tabs similar to Quicko.
4. Add cards for salary, house, dividend, shares on the income section to reduce “traversing pages”.

## 8. Screenshots taken

- Quicko: `quicko-add-live.png`, `quicko-details.png`, `quicko-itr-start.png`, `quicko-itr-form.png`, `quicko-itr-deductions.png`, `quicko-itr-tax-computation.png`, `quicko-itr-proceed.png`.
- ITRBridge: `itrbridge-start.png`, `itrbridge-income-menu.png`, `itrbridge-salary.png`, `itrbridge-savings.png`, `itrbridge-paid.png`, `itrbridge-review.png`, `itrbridge-start-visual.png`.

## 9. Our look and feel gap (from screenshots)

The app is functionally good, but the look/feel is like a utility form, not a product. Biggest gaps:

| Area | Current ITRBridge | Quicko-like target |
|---|---|---|
| Start screen | Two entry cards, paper chips with guides and a privacy line; still no walkthrough of the real flow | One clear next action and a short walkthrough with real example figures — no time promise |
| Icons | Paper chips, actions and save state use icons; other screens need a check | Keep one icon set; no emoji |
| Spacing | Some space, but title/body look cramped in places | Bigger gaps between sections, centered hero, more padding |
| Shadow/elevation | Minimal | Cards have subtle shadows, main content has a background |
| Accent color | Few callouts | Brand accents on key buttons, links, progress |
| Progress bar | We now have the ring | The ring shows live readiness; a mini progress bar helps people scan |
| Typography | Space Grotesk used, but no hierarchy | Bigger display font for hero/titles, smaller for labels |
| Cards vs forms | ITRBridge is form-like | Show steps/cards (Documents → Facts → Your return) like Quicko’s tabs |

### Quick wins for our app

1. Give the start screen one clear next action and a short walkthrough using real files and real numbers. Do not promise a filing time — that claim has no source.
2. Add accent color to the left panel (the “Ledger”), key buttons, and a few links.
3. Increase padding/margins on major screens; don’t crowd form fields.
4. Use the existing icon set on main actions; do not add emoji.
5. Use a larger font for titles and smaller for meta text.
