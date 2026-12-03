# End-to-end manual filing audit — ITR-1, 2, 3, 4

> Status: draft for founder approval. No worker has been started. This plan only
> creates the profiles and the test protocol.

**Goal:** File sixteen realistic returns through the app as a person would —
typing every value, pressing Continue at every screen, uploading no papers — and
record every functional, validation, UI and edge-case defect in one place.

**Why:** the UI audit checked screens. It did not check whether a whole return
can be filed start to finish by a real kind of taxpayer. This run does that.

**Non-goals:** no code changes, no fixes, no commits during the audit. Paper
readers (PDF, image, spreadsheet) are not tested here; this is the manual path.
Tax-law accuracy is not re-derived; the engine and goldens are the truth. The
audit notes a wrong form or a refusal, not a different tax figure.

**Plan file:** this document. **Profile cards:** `status/audit-e2e/profiles.md`.
**Report template:** `status/audit-e2e/report-template.md`.
**Evidence:** `status/audit-e2e/<profile-id>/` (`report.md`, `shots/`, console
log, downloaded answers/return).

---

## 1. Correcting the example profiles

The founder's first two examples are not ITR-1 cases:

| Example | Correct form | Why |
|---|---|---|
| Professional income + savings interest | ITR-4 (44ADA) if within the cap and above the profit floor; otherwise ITR-3 | Professional income is business income. ITR-1 has no business schedule. |
| Business income + savings interest | ITR-4 (44AD) if within the cap and above the profit floor; otherwise ITR-3 | Same reason. |
| Retired pensioner + savings interest | ITR-1 | Pension is salary, and savings interest is other income. |

The catalog below keeps those three personas but files them on the form the
engine's gates actually choose. The worker records the form the app picks on
the final screen; a different form from the card is a defect.

The app's rail may say "ITR-3" for any business while the person fills. That is
a convenience label, not the verdict. The final form is what counts.

---

## 2. Profile catalog (16 main + 4 edge probes)

Full values are in `status/audit-e2e/profiles.md`. Each card gives facts,
personal details, every income row, deductions, the expected form, the regime
and one deliberate mistake to test the error message.

### ITR-1 — no business, no shares, no carried loss, at most two homes, income ≤ ₹50 L

| ID | Persona | Covers | Regime |
|---|---|---|---|
| P1.1 | Salaried software engineer, Pune | Salary, employer NPS (80CCD(2)), savings interest | New |
| P1.2 | Retired central-government pensioner, Chennai | Pension salary, FD interest, 80TTB, 80D senior | Old |
| P1.3 | Salaried manager with a home loan, Mumbai | One self-occupied house, home-loan interest, 80C | Old |
| P1.4 | Salaried teacher paying rent, Delhi | HRA, 80C, 80D, 80G donation | Old |

### ITR-2 — no business, at least one disqualifier

| ID | Persona | Covers | Regime |
|---|---|---|---|
| P2.1 | Salaried investor, Bengaluru | Salary + equity STCG and LTCG + savings interest | New |
| P2.2 | Retired investor with no salary, Pune | Dividends, FD interest, equity STCG and LTCG | New |
| P2.3 | Senior manager, Gurugram | Salary above ₹50 L, two homes (one let out) | New |
| P2.4 | Salaried investor with an old capital loss | Carried-forward STCG loss + current share sale | Old |

### ITR-3 — business or profession plus a disqualifier

The app refuses a business that keeps account books. These profiles reach ITR-3
through presumptive business plus another disqualifier, not through books.

| ID | Persona | Covers | Regime |
|---|---|---|---|
| P3.1 | Retail shop owner, Jaipur | 44AD + equity STCG + savings interest | New |
| P3.2 | Independent consultant, Hyderabad | 44ADA + equity STCG + FD interest, 80C | Old |
| P3.3 | Wholesale trader, Surat | 44AD with profit above ₹50 L, within the ₹3 Cr cap | New |
| P3.4 | Small manufacturer, Coimbatore | 44AD + carried-forward business loss | Old |

### ITR-4 — presumptive business, no disqualifier

| ID | Persona | Covers | Regime |
|---|---|---|---|
| P4.1 | Kirana shop owner, Lucknow | 44AD with some cash, savings interest | New |
| P4.2 | Freelance architect, Pune | 44ADA, FD interest, 80C, 80D | Old |
| P4.3 | Shop owner with a part-time salary, Nagpur | 44AD + salary + savings interest | New |
| P4.4 | Cash-heavy trader with a home loan, Indore | 44AD cash above 5% (₹2 Cr cap) + one home + 80C | Old |

### Edge probes (after the 16, two at a time)

| ID | Probe | What it should prove |
|---|---|---|
| E1 | Facts say **both** business and professional; one 44AD section filled | The app asks for both or refuses loudly; it must not silently drop one |
| E2 | 44AD + three homes | ITR-3, and the house screen handles three rows |
| E3 | 44ADA at ₹70 L turnover, all digital | ITR-4 at the ₹75 L cap |
| E4 | 44AD at ₹3 Cr turnover, all digital | ITR-4 at the ₹3 Cr cap |

E1 is expected to expose a product gap: the facts screen offers "both" but the
business screen has one kind. Record what happens; do not fix it in this run.

---

## 3. Worker protocol — one profile per worker

A worker is a tester, not an implementer.

1. **Read** `AGENTS.md`, this plan, its profile card and
   `status/audit-e2e/report-template.md`.
2. **Clean session.** Open `http://localhost:4321/app` in its own isolated
   browser context. Press **Start over** if a saved return appears. Never share
   a browser context with another worker.
3. **Type, do not seed.** Fill every screen through the UI. No IndexedDB edits,
   no API calls, no uploading papers. Skip the papers loop with the app's own
   "fill step by step" door.
4. **Follow the card.** Use the exact values. Where the card says "mistake
   probe", type that wrong value first, record the message and where it appears,
   then correct it and continue.
5. **Record as you go.** For each screen: step, field, expected, actual, and a
   screenshot when anything looks wrong. Capture console errors and failed
   network calls.
6. **Two widths.** Do the whole filing at 1440×900. At the Summary and one
   section screen, switch to 390×844 and check the same content; record any
   overflow, covered control or split tab.
7. **Finish.** Reach **Your tax** and **Your file**. Record the form the app
   chose, the regime, the totals it shows, every warning, and whether the file
   downloads. Save the downloaded answers/return.
8. **Stop on a real block.** If the app cannot continue, record the exact
   sentence, the screen and the values that led there, then stop. A refusal the
   product documents is a valid result, not a failure to test.
9. **Write** `status/audit-e2e/<profile-id>/report.md` from the template.
   Screenshots in `shots/`. One report per profile.
10. **Report** to the orchestrator through the API with the verdict and the
    issue count. Do not edit product code, do not commit, do not fix.

**Verdicts:** `filed` (reached Your file), `refused` (the app stopped with its
own sentence, as documented), `blocked` (a defect stopped the run).

---

## 4. What counts as an issue

| Code | Category | Examples |
|---|---|---|
| F | Function | Wrong form, crash, lost answer, wrong total, a rule not enforced, a file that will not download |
| V | Validation | Message appears only at the end, wrong field focused, no message, message does not name the row or the two amounts |
| U | UI | Overflow, covered button, broken tab row, unreadable contrast, focus lost, wrong tap target |
| X | UX / copy | Confusing question, unexplained refusal, an extra step, a promise the screen does not keep |
| E | Edge | Boundary value, empty section, "both" facts, cap boundary, zero/negative amount |

Severity: **blocker** (cannot file), **major** (files but wrong or misleading),
**minor** (cosmetic or wording). Every issue gets: id, profile, step, expected,
actual, evidence path, and the file/function if the worker can see it. No
guesses presented as facts.

---

## 5. Orchestration and memory limit

- **Two workers live at most.** Each worker runs one agent terminal and one
  browser. Start the next profile only after one of the two reports is complete.
- **Model:** `opencode-go/beam-free` for each new worker, set at launch. If it
  returns a free-usage 429, stop and report; do not retry in a loop.
- **One profile per worker.** After the report is accepted, close that worker's
  terminal and session. Do not reuse it for another profile.
- **The orchestrator** writes the worker brief (plan + card + template), starts
  the worker through the API, checks the report exists and has a verdict, and
  appends the issues to the consolidated file. It does not test, fix or commit.
- **The planner** reviews each wave, not each step.

### Waves

| Wave | Profiles |
|---|---|
| 1 | P1.1 + P1.2 |
| 2 | P1.3 + P1.4 |
| 3 | P2.1 + P2.2 |
| 4 | P2.3 + P2.4 |
| 5 | P3.1 + P3.2 |
| 6 | P3.3 + P3.4 |
| 7 | P4.1 + P4.2 |
| 8 | P4.3 + P4.4 |
| 9 | E1 + E2 |
| 10 | E3 + E4 |

Expected time: 30–45 minutes per profile, so about 1.5 hours per wave and
4–6 hours for the 16 main profiles. The edge probes are a second phase.

---

## 6. Consolidated output

`status/audit-e2e/consolidated.md` is the only list the founder reads. It holds:

1. A one-line result per profile: form, regime, verdict, issue count.
2. Every issue, deduplicated, with the five categories and three severities.
3. A "needs a decision" section: a refusal that looks wrong, a form mismatch,
   or a product gap (for example E1) where the right behaviour is not obvious.
4. The evidence index: report and shot paths.

The audit ends when all 16 reports exist and the consolidated list is reviewed.
Fixes are a separate plan, ordered by severity, one item per commit.

---

## 7. Start gate

This plan does not start itself. The founder says **start wave 1** and the
orchestrator launches P1.1 and P1.2. Every later wave needs the previous wave's
reports checked and the founder's go, unless the founder says "run all waves".

No code is changed in this plan. `AGENTS.md` and `opencode.json` stay out of
every commit. No push.
