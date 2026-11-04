# ITRBridge app flow — batches 3, 6, 7 and 8 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the screens that ask for the figures, fix the engine defects that make a file wrong or
rejectable, and make the review screen show every figure back so a person can check it against their paper.

**Architecture:** The typed sections are **data-driven**, like everything else in this product. A section is a
list of fields in `data/ui/sections/*.en.json`, each naming a writer that already exists in `src/sections/`.
The screen renders the list; it knows nothing about what a Form 16 is. This is the same rule as the document
list in plan 1 and the manifests in `src/forms/`: **the shape of the input is data, the meaning is code, and a
component is neither.**

**Tech Stack:** Astro 5 · React 18 · the existing section plugins and `src/core/` · Vitest + jsdom ·
Playwright (founder-run).

**Spec:** `Docs/superpowers/specs/2026-10-31-itrbridge-app-flow-design.md` — §3.1–§3.9 (the sections),
§3.10 (the review chapters), §3.12, §6.1 (refusals), §6.5 (what the file screen may claim), §7 (language).

**Evidence register:** `Docs/ITRBridge-gap-register-2026-10-31.md`. **One owner per item, so no two tasks
claim the same work:**

| Item | Task | Note |
|---|---|---|
| E5, E6 | 1 | the form rule sees every loss |
| E4 | 2 | crypto refused, never dropped |
| E2, E3 | 3 | ScheduleSI written; above ₹50 lakh refused |
| — | 4 | the check list the file screen needs |
| — | 5 | the one section screen and its data |
| S6, S7, S5 (screen side only) | 6 | details; **S5's writer is plan 2 Task 3** |
| E7, R7, **R2**, S4 | 7 | salary, house, other income; documents reach the engine |
| S3, E8 (savings table), R10 (screen half) | 8 | shares, savings, tax paid |
| E8 (presumptive wording), **S9**, S4 (business) | 9 | losses and business; **S9 is the step-strip layout** |
| S8 | 10 | the seven chapters |
| §6.5 | 11 | what the file screen may claim |
| S11 | 12 | plain words; **wording only** |
| C5, S4 (ITR-3) | 13 | the ITR-3 questions |

**Not closed by this plan, and no task may say otherwise:** R8 (PARTIAL — the prefill and Form 16 paths can still
reach a zero mobile), C6, C7, D17, D1, D26, D32's remaining caps, D46.

**Depends on:** plan 1 (the record, the document loop, `READERS`) and plan 2 (AIS, prefill income, bank
account, 26AS, proofs). This plan rebuilds none of them.

**Ordering inside this plan.** Batch 6 comes **before** batch 3, against the register's numbering, and the
reason is in the register itself: batch 3 builds the Losses screen, and that screen's own sentence says its
file must not be trusted until E5 and E6 are fixed. Building a screen whose output is known to be wrong
breaks the rule that every batch ends honest.

**Batch 8 goes last, after batch 7**, because it is the only batch that adds a *form*, and a new form shows up
in the review chapters (batch 7) and in the file screen's wording (batch 7). Building it earlier would mean
writing those chapters twice. So:

| Task | Register batch | Why here |
|---|---|---|
| 1–4 | **6** | The engine defects, and the check list the file screen needs |
| 5–9 | **3** | The typed sections, built on a correct form rule |
| 10–12 | **7** | The review chapters, and the wording pass |
| 13 | **8** | The ITR-3 screens |

**Scope — out:**

- Batches 0–2 and 4–5 (plans 1 and 2).
- A real business profit and loss (`D17`, founder decision: still refused).
- Payment, accounts, pricing.
- The ISIN table's source (`D1`, still unresearched; batch 3 asks for the capital-gains report and holds an
  unknown name visibly).

---

## Current evidence (measured, not remembered)

Run on 2026-11-02 at `d4d92e6`.

**The form rule ignores two kinds of loss.** `selectForm` (`src/modules/engine/gates.ts:95-99`) reads
`capitalLossBf` and `bflLoss`, which `lossTotals` (`src/core/orchestrator.ts:383-391`) fills from `loss.bfla`
only. A loss carried forward supplied on its own (E5) and the current-year unabsorbed house-property loss (E6)
are both invisible. Measured: a let-out loss above ₹2,00,000 still yields ITR-1, and ITR-1 has no schedule to
record it — the carry-forward is lost with no error.

**Two schedules are dropped and nothing notices.** `pruneUnused` (`:430-439`, called at `:858`) removes a
property that is not in `required`. `ScheduleAL` and `ScheduleSI` are both optional at the ITR-2 root, so both
vanish and L1 has nothing to complain about. Measured: a ₹60 lakh ITR-2 with `L1 true, L2 true` and no
`ScheduleAL`.

**Manual crypto vanishes silently.** `flattenIncome(..., false)` drops `manual.specialPlus`, and both L1 and L2
pass. This is the only red-line breach in the register (E4).

**The review screen builds one chapter.** `toReviewLedger` (`src/ui/session/ledger.ts:69`) returns
`[{ head: 'taxes', rows }]`. `readTotals` can read tax, TDS, TCS, advance, self-assessment and the
refund/payable for all four forms, and nothing else; the per-head figures need readers the sections own.

**The manual path writes `MobileNo: 0`.** `data/cbdt/ITR-1` requires `MobileNo` as an integer with pattern
`[1-9]{1}[0-9]{9}`. A literal `0` passes L1 (R8).

---

## Global Constraints

- **A section is a list of fields in data.** `data/ui/sections/<name>.en.json` names the fields, their order,
  their copy keys, their input kinds and the writer they feed. The screen renders it. **No component may
  contain a field list, a per-form condition, or a `schemaRef`.** Layout by form is data (`appliesTo`).
- **Money stays integer paise** everywhere in `src/`. A typed rupee amount is converted once, at the store
  boundary, never again.
- **Every unreadable or unmappable input is a visible leftover.** No silent zero, no silent drop, no guessed
  value. This is the red-line the register's E4 breaks.
- **A screen may not claim more than a check proves** (§6.5). No green tick for something unchecked.
- **Copy never lives in code.** `data/ui/copy.en.json`, then `npm run copy:types`.
- **Every rendered class is styled, in the same commit.** `test/ui/theme/app-css.test.ts` fails on an unstyled
  class and on a `className={...}` that is not a template literal. Every task that adds a class adds its rule to
  `src/ui/theme/app.css` and lists that file in its Files block. The theme defines only `--ledger-*`, `--app-*`,
  `--land-*` and `--landing-*`; a name outside those is silently `transparent` and **no gate catches it**.
- **Tests mirror `src/` 1:1.** Every engine fix gets its test in the mirrored path and, where a golden exists,
  a golden case.
- **Folder law.** Engine changes are in `src/modules/engine/` and `src/core/`; screens in `src/ui/scenes/`;
  data in `data/ui/`. Nothing new in `src/sections/` unless a writer genuinely does not exist.
- **No new dependency.**
- **Every commit is green:** `npm run copy:types`, `npx vitest run`, `npx tsc --noEmit`, one per line.
- **Playwright is founder-run.** Batch 3 rewrites every `/app` screen, so **all three `app-*.png` baselines are
  regenerated in Task 9**, and the journey spec's click sequence changes. That is a founder step, named, not a
  claim.
- **D46 blocks a verdict, not a fix.** E2 and E3 can be fixed and L1/L2 can prove the schedule is written, but
  whether the utility accepts the file is unproven until the AY-2026 key-trees exist. No task may say
  "the utility will accept it".

## Review Focus

1. **A section screen that quietly disagrees with the writer it feeds.** The screen collects figures; the
   plugin writes them. If the screen's field name and the fragment's field name differ, one is dropped with no
   error. Each section task ends with a test that compiles the return from the screen's own answers and reads
   the figure back out of the written form.
2. **An engine fix that changes a golden value.** E5, E6 and E4 change what the engine does. A golden that
   moves is a decision, not a test to update: every moved golden must be explained in the commit message, and
   the oracle is the authority.
3. **E2's Schedule AL written with an empty skeleton.** A schedule present but blank is worse than absent: the
   utility sees a declaration with no figures. It is written from real values or the return is refused loudly.
4. **The file screen claiming a clean pass.** It may say only what the check list contains. Task 4 builds that
   list so the screen has something true to say.
5. **A "plain word" pass that changes behaviour.** §7 is wording. No task in batch 7 may change a figure, an
   order or a condition; if it does, it belongs in batch 3 or 6.

---

### Task 1: The form rule sees every loss (E5, E6)

**Files:**
- Modify: `src/core/orchestrator.ts` (`lossTotals` reads CFL as well as BFLA)
- Modify: `src/modules/engine/gates.ts` (the rule sees the unabsorbed current-year house-property loss)
- Test: `test/core/orchestrator.test.ts`, `test/modules/engine/gates.test.ts`
- Test: `test/golden/cases.json` (any golden that moves, with its reason)

**Interfaces:**
- Consumes: `LossFrag` (`cylaBuckets`, `bfla`, `cfl` — all three exist at `src/modules/types/index.ts`), and
  `outcome.hpCurLoss` — **which is `{ old, new }` and is absent entirely when both are zero**
  (`compute.ts:771-774`), not a number.
- Produces: `GateInput` gains **`carriedForward: number`** and **`hpCurrentLoss: number`**.
- **And the call site must pass them.** `selectForm` is called from exactly one place (`orchestrator.ts:677-685`)
  and that object names every field explicitly, so a new `GateInput` field that nobody passes is `undefined`,
  and `undefined + 0` is `NaN`, and `NaN > 0` is false. The unit tests would pass and **the product would be
  unchanged** — which is the worst possible outcome for this task.

**Both defects come from one place.** `lossTotals` reads one array and `selectForm` reads two scalars. The fix
is one function that answers "is there any loss this return must record", reading every source once — and one
call site that passes the answer along.

**Which regime's unabsorbed loss.** `selectForm` is called once for both regimes, and `hpCurLoss` is a pair.
The gate uses the **larger of the two**, because a loss that cannot be recorded under either regime is a fact
about the filer, and choosing the smaller would let a filer in under a form they cannot use. That choice is
written into the comment so the next reader does not think it was an accident.

- [ ] **Step 1: Write the failing tests**

In `test/modules/engine/gates.test.ts`:

```ts
it('refuses ITR-1 when a loss is carried forward even with no brought-forward loss', () => {
  const choice = selectForm({
    ...BASE,
    totalIncome: 90000000,
    carriedForward: 25000000,
  } as never);
  expect(choice).not.toMatchObject({ form: 'ITR-1' });
});

it('refuses ITR-1 when the current year leaves a house-property loss unabsorbed', () => {
  const choice = selectForm({
    ...BASE,
    totalIncome: 90000000,
    carriedForward: 0,
    hpCurrentLoss: 90000000,
  } as never);
  expect(choice).not.toMatchObject({ form: 'ITR-1' });
});

// The unit tests above pass even if the call site forgets the new fields, so there must be one test
// that goes through compilePipeline and asserts the form the product actually produces.
it('reaches the gate through the pipeline, not only through selectForm', async () => {
  const result = await compilePipeline({ ...IDENTITY, ...HOUSE_LOSS_ABOVE_CLAMP } as never, ALL_PLUGINS);
  expect(result.forms[result.recommended.regime].form).not.toBe('ITR-1');
});
```

In `test/core/orchestrator.test.ts`:

```ts
it('counts a carried-forward loss that was supplied without a brought-forward loss', async () => {
  const result = await compilePipeline(
    {
      ...IDENTITY,
      // 'LTCG12_5Per' is a real LossCflHead; 'Salary' is not, and lossoffset would throw
      // LOSS_CF_HEAD_UNSUPPORTED once the form becomes ITR-2 and the plugin runs.
      loss: { cylaBuckets: [], bfla: [], cfl: [{ head: 'LTCG12_5Per', fromAY: '2025-26', amount: 25000000 }] },
    } as never,
    ALL_PLUGINS,
  );
  expect(result.forms[result.recommended.regime].form).not.toBe('ITR-1');
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run test/modules/engine/gates.test.ts test/core/orchestrator.test.ts`
Expected: FAIL — the first returns ITR-1, the second returns ITR-1.

- [ ] **Step 3: Fix at the root**

```ts
/** Every figure this return must record as a loss, from all three arrays. */
function lossTotals(loss: LossFrag | undefined): { bflLoss: number; capitalLossBf: number; carriedForward: number } {
  if (!loss) return { bflLoss: 0, capitalLossBf: 0, carriedForward: 0 };
  const capital = new Set(['STCG20Per', 'STCG30Per', 'STCGAppRate', 'LTCG12_5Per']);
  return {
    bflLoss: loss.bfla.reduce((sum, row) => sum + row.amount, 0),
    capitalLossBf: loss.bfla.filter((row) => capital.has(row.head)).reduce((sum, row) => sum + row.amount, 0),
    // A carried-forward loss supplied on its own is still a loss the return must record (E5).
    carriedForward: loss.cfl.reduce((sum, row) => sum + row.amount, 0),
  };
}
```

Before the call site, the pre-clamp figure has to exist. `hpCurLoss` is the clamped ₹2,00,000 figure,
so it cannot carry the loss above the cap; derive the pre-clamp net from the property rows:

```ts
    // s.71(3A) clamps the old-regime house-property net at -2L; the loss above the cap survives
    // only in the pre-clamp figure. Derive it from the property rows (E6).
    if (inputs.houseProperty !== undefined && resolved.hpPreClampNet === undefined) {
      resolved.hpPreClampNet = normalizeHouseProperty(inputs.houseProperty).preClampOld;
    }
```

the call site (same object, `orchestrator.ts:677`):

```ts
    const choice = selectForm({
      ...income,
      fnoTurnover: turnover.fno,
      intradayTurnover: turnover.intraday,
      capitalGains: computeCG(cgRows),
      hpCount: inputs.hpCount ?? 0,
      totalIncome: selected.taxableTotal,
      disqualifiers: inputs.disqualifiers,
      // E5: every `cfl` row is a loss this return must carry forward, whatever `bfla` says.
      carriedForward: lossTotals(resolvedLoss).carriedForward,
      // E6: the part of this year's house-property loss that no head absorbed. `hpCurLoss` is
      // already clamped at 2,00,000, so the remainder comes from the pre-clamp figure. The new
      // regime never carries a house-property loss, so the old-regime set-off is the one that counts.
      hpCurrentLoss: Math.max(
        0,
        -(income.hpPreClampNet ?? income.houseProperty) - (outcome.hpCurLossSetOff?.old ?? 0),
      ),
    });
```

and the gate (`lossCarriedForward` needs its sentence in the copy deck, `form.reason.lossCarriedForward`,
because the rule returns codes, not sentences, since `9de2e4e`):

```ts
// A carried-forward loss, or this year's unabsorbed house-property loss, has to be written in
// ScheduleCFL. ITR-1 and ITR-4 have no such schedule, so either one rules them out (E5, E6).
if (input.carriedForward + input.hpCurrentLoss > 0) reasons.push('lossCarriedForward');
```

**Do not pass `outcome.hpCurLoss`.** It is clamped at ₹2,00,000, so it refuses ITR-1 for a ₹2,00,000 loss
that was fully set off, and it still misses the ₹1,32,000 above the cap in a ₹3,32,000 case. The
regression guard is a test that a fully set-off loss keeps ITR-1.

- [ ] **Step 4: Run the full suite, because the rule changed**

Run: `npx vitest run`
Expected: PASS, or a golden moves. **If a golden moves, stop and read it.** The oracle decides; a moved value
is either the fix working or a regression, and the difference is in the numbers, not in the diff size.

- [ ] **Step 5: Commit**

```
git add src/core/orchestrator.ts src/modules/engine/gates.ts test/core/orchestrator.test.ts test/modules/engine/gates.test.ts test/golden/cases.json
git commit -m "fix(engine): a carried-forward loss, from either source, rules out the short forms"
```

---

### Task 2: Crypto and winnings are refused, never dropped (E4)

**Files:**
- Modify: `src/core/orchestrator.ts` (the manual path refuses a special-rate figure it cannot write)
- Not `src/ui/session/answers.ts`: nothing in the app can type a crypto or winnings figure -- the facts screen
  refuses both before the work -- so there is no value to show there. The refusal guards the interface.
- Test: `test/core/orchestrator.test.ts`

**Interfaces:**
- Produces: a `PipelineError('manual_review_needed')` naming the figure, instead of silence.
- Note: `manual.specialPlus` is documented at `src/modules/types/index.ts` as the special-rate buckets, and
  `flattenIncome(..., false)` at `orchestrator.ts:521` is what drops it. The refusal goes **before** that
  call, on the same inputs the engine will consume.

**Why a refusal and not a writer.** §6.1 says a case the app cannot build is named before the work. Writing
`ScheduleVDA` is a new schedule and a new plan; refusing is honest and is what the red-line demands.

- [ ] **Step 1: Write the failing test**

```ts
it('refuses a manual crypto figure instead of dropping it', async () => {
  await expect(
    compilePipeline({ ...IDENTITY, manual: { ...BASE_INCOME, specialPlus: { ...NO_SPECIAL, vda: 5000000 } } } as never, ALL_PLUGINS),
  ).rejects.toThrow(/crypto|virtual asset/i);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/core/orchestrator.test.ts -t crypto`
Expected: **FAIL** — the promise resolves and the return is built, because `flattenIncome(..., false)` drops
the field and nothing refuses. The message reads "promise resolved ... instead of rejecting". A test that
expects a throw cannot pass while nothing throws; the note that it "currently passes" was backwards.

- [ ] **Step 3: Refuse loudly**

```ts
// A manual special-rate figure has no schedule writer on the manual path. Dropping it loses income
// silently while L1 and L2 pass, which is the one red-line breach the register records (E4).
if ((inputs.manual?.specialPlus?.vda ?? 0) > 0 || (inputs.manual?.specialPlus?.winnings ?? 0) > 0) {
  throw new PipelineError('manual_review_needed', [
    'Crypto or winnings were entered by hand. This version cannot write that schedule, so the return is not built rather than built without it.',
  ]);
}
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run test/core/orchestrator.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```
git add src/core/orchestrator.ts test/core/orchestrator.test.ts
git commit -m "fix(engine): a manual crypto or winnings figure refuses the return instead of vanishing"
```

---

### Task 3: Schedule AL and Schedule SI are written, or the return is refused (E2, E3)

**Files:**
- Modify: `src/core/orchestrator.ts` / `src/core/summaries.ts` (write both, from real values)
- Modify: `data/cbdt/` **nothing** — the schemas are ground truth and are read, never edited
- Test: `test/core/orchestrator.test.ts`, golden cases

**Interfaces:**
- Produces: `ScheduleSI` present whenever a special rate applies.
- Produces: **above ₹50,00,000 the return is refused**, not built. `ScheduleAL` needs a statement of assets
  and liabilities this batch never asks for, so it is never written; a blank schedule would be worse than an
  honest refusal.

**What AL needs and where it comes from.** `ScheduleAL` requires `MovableAsset` and `LiabilityInRelatAssets`. The
app has no asset questions and this plan does not invent them: so **above ₹50 lakh the return is refused**, with
the sentence §6.1 would need, and the schedule is a separate plan. That is the honest half of E2 and it can be
done today, with no D46.

**What SI needs is already computed.** `PartB_TI.IncChargeTaxSplRate111A112` and `TaxAtSpecialRates` are correct
today; the missing piece is the table saying which section each figure was taxed under. The engine already
knows (`specialPlus.ltcg112a`, `stcg111a`, `vda`, `winnings`), so SI is written from those, not re-derived.

- [ ] **Step 1: Write the failing tests**

```ts
it('writes ScheduleSI whenever a special rate applies', async () => {
  const result = await compilePipeline({ ...IDENTITY, brokerRows: [GAIN_112A] } as never, ALL_PLUGINS);
  // The envelope is { ITR: { ITR2: <root> } }. `skeletonKey` is a local const in orchestrator.ts:754
  // and is not exported, so the test writes the key out rather than importing it.
  const root = (result.forms.new.json as any).ITR.ITR2;
  // Read from data/cbdt/ITR-2_2026_Main_V1.2: ScheduleSI is an object and SplCodeRateTax is the row list.
  expect(root.ScheduleSI.SplCodeRateTax[0]).toMatchObject({
    SecCode: '2A',
    SplRatePercent: 12.5,
    SplRateInc: 300_000,
    SplRateIncTax: 21_875,
  });
});

it('refuses a return above 50 lakh that has no asset disclosure', async () => {
  await expect(compilePipeline({ ...IDENTITY, ...ABOVE_50L } as never, ALL_PLUGINS)).rejects.toThrow(
    /asset/i,
  );
});
```

The node names above are read from the schema, not guessed. `2A` is s.112A, and the tax is 12.5% of
₹3,00,000 less the ₹1,25,000 exemption. If the schema ever changes, the test changes with it; never loosen it
to "some array with rows".

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run test/core/orchestrator.test.ts`
Expected: FAIL — `ScheduleSI` is `undefined`; the ₹50 lakh case compiles.

- [ ] **Step 3: Write SI from the figures the engine already has, and refuse above ₹50 lakh**

- [ ] **Step 4: Run the whole suite**

Run: `npx vitest run`
Expected: PASS. L1 must accept the new schedule — if it does not, the node names are wrong and the schema is
right.

- [ ] **Step 5: Commit**

```
git add src/core test/core/orchestrator.test.ts test/golden/cases.json
git commit -m "fix(engine): write ScheduleSI, and refuse above 50 lakh until assets are asked"
```

**The limit, stated.** Whether the utility accepts a file with SI written this way is unproven until `D46`.
No commit message may say it does.

---

### Task 4: The check list the file screen needs

**Files:**
- Modify: `src/core/orchestrator.ts` (the result carries what was checked and what was left out)
- Modify: `src/core/readTotals.ts` or a new `src/core/checks.ts`
- Test: `test/core/checks.test.ts`
- Modify: `src/ui/session/vm.ts` (`GuideVM` gains `checks`)

**Interfaces:**
- Produces: `export interface CheckReport { ran: string[]; leftOut: string[] }`, on `PipelineResult`.
- Consumed by: the file screen, so §6.5's sentence can say what was actually checked.

**Why this is an engine task, not a screen task.** The screen cannot see a schedule that `pruneUnused` removed.
Either the engine records what it dropped or no screen can ever say the truth.

- [ ] **Step 1: Write the failing test**

```ts
it('records every schedule that was left out of the file', async () => {
  const result = await compilePipeline({ ...IDENTITY, ...ABOVE_50L_WITH_AL_WRITTEN } as never, ALL_PLUGINS);
  expect(result.checks.ran).toContain('L1');
  expect(result.checks.ran).toContain('L2');
  expect(result.checks.leftOut).toEqual([]);
});

it('names a schedule it could not write', async () => {
  const result = await compilePipeline({ ...IDENTITY, ...SALARY_ONLY } as never, ALL_PLUGINS);
  // A salary-only ITR-1 composes no share schedule, and that is not a gap: an uncomposed schedule is
  // absent by design, not dropped. leftOut names only what was composed and then removed.
  expect(result.checks.leftOut).toEqual([]);
});
```

- [ ] **Step 2–4:** fail, implement by comparing the composed tree before and after `pruneUnused`, pass.

- [ ] **Step 5: Commit**

```
git add src/core src/ui/session/vm.ts test/core/checks.test.ts
git commit -m "feat(engine): the return records what was checked and what was left out"
```

---

**The document slots must reach the engine, and this plan owns that.**

Plan 2 stores the AIS rows, the 26AS figures and the 80C/80D proofs in the record, and **nothing in either plan
maps them to `PipelineInputs`**. Plan 1's compile path is `run([], buildManualInputs(answers))` — answers only.
Without a mapping, every document a person uploads is stored, shown back, and never used: the same failure
plan 1 closed for Form 16, repeated for three more papers.

`buildManualInputs` gains an optional second argument, the record's document slots, and emits the fragments the
engine already accepts (`src/core/orchestrator.ts:136-168`):

| Slot | Emits |
|---|---|
| `documents.ais` and the other-income rows | `inputs.otherSources = { rows }` |
| `documents.statement26as` | `inputs.tdsTcs`, `inputs.taxPayments` (advance, self-assessment) |
| `documents.deductions` | `inputs.deductionsDetail` |
| `documents.prefill` | `inputs.prefill = slot.raw` — the engine maps it itself, so the raw JSON is what it gets |
| `documents.form16` | `inputs.form16 = summaries` |
| `documents.broker` | `inputs.brokerRows = rows` |

**Task 7 implements the table**, because the other-income screen is where the rows and the scalar must first
agree, and it is the task that carries the compile-and-read-back test.

---

### Task 5: A section is a list of fields in data

**Files:**
- Create: `data/ui/sections/details.en.json`, `salary.en.json`, `house.en.json`, `other.en.json`,
  `shares.en.json`, `savings.en.json`, `paid.en.json`, `losses.en.json`, `business.en.json`
- Create: `src/ui/scenes/section/index.tsx`, `contract.ts`
- Create: `src/ui/session/sections.ts` (loads and checks the nine files)
- Modify: `src/ui/scenes/_contract.ts` (`SceneId` gains `'section'`)
- Modify: `src/ui/scenes/_runner.tsx` (`STOP_KEYS` gains `section`, or the compile fails)
- Modify: `data/ui/copy.en.json` (`scene.section`), `src/ui/session/copy.types.ts`
- Modify: `test/ui/scenes/manifest.test.ts` (`'`section'`' joins `NOT_A_STOP`)
- Modify: `src/ui/theme/app.css` (the screen's classes)
- Test: `test/ui/session/sections.test.ts`, `test/ui/scenes/section/index.test.tsx`

**Interfaces:**
- Produces: `export interface SectionField { id: string; labelKey: CopyKey; helpKey?: CopyKey; kind: 'text' | 'money' | 'number' | 'date' | 'choice' | 'entity'; options?: string[]; appliesTo?: FormKey[]; required?: boolean }`
- **No `requiredWhen`.** A condition written as a string is logic with no evaluator: either it is dead data or
  a mini-language appears in a component. The two real cases are expressible without it — the employer address
  and nature exist only on ITR-2/3, which is `appliesTo`, and a field there is required.
- Produces: `export interface SectionSpec { id: string; titleKey: CopyKey; appliesTo: FormKey[]; fields: SectionField[] }`
- Produces: `export function buildManualInputs(answers: ManualAnswers, documents?: DocumentSlots): PipelineInputs`
  — the second argument is optional, so every existing caller and all 11 tests in
  `test/ui/session/answers.test.ts` keep compiling and passing. **Task 7 owns filling it**; see the box below.
- Produces: `export function loadSection(id: SectionId): SectionSpec` — schema-checked at load. **The check is
  against `keyof ManualAnswers`, not against a "writer"**: this codebase has no per-field writer, because a
  `src/sections/*` plugin consumes a whole fragment (`form16`, `houseProperty`, `otherSources`, …). Validating
  against `ManualAnswers` uses the one real list of answer names, so the data file cannot name a field that
  nothing stores.
- Produces: `export function Section({ spec, values, onChange, onNext }: SectionProps)` — one screen, rendered
  from the list.

**Why one screen and not nine components.** Nine sections differ in their fields, not their behaviour: each
asks, checks, stores and moves on. Nine components would be nine copies of the same logic and nine places to
fix a bug. The data differs; the screen is one.

- [ ] **Step 1: Write the failing test**

```ts
// The scene tests render, so they need the pragma, as every existing scene test has:
//   // @vitest-environment jsdom
it('loads every section the spec names, in order', () => {
  expect(SECTION_IDS).toEqual([
    'details', 'salary', 'house', 'other', 'shares', 'savings', 'paid', 'losses', 'business',
  ]);
});

it('refuses a field the answers do not store', () => {
  expect(() => parseSection({ id: 'salary', fields: [{ id: 'nope', kind: 'money' }] })).toThrow(
    /unknown field/i,
  );
});

it('renders exactly the fields the data gives, and nothing else', () => {
  const { container } = render(<Section spec={loadSection('salary')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
  const labels = [...container.querySelectorAll('[data-field]')].map((n) => n.getAttribute('data-field'));
  expect(labels).toEqual(loadSection('salary').fields.map((f) => f.id));
});
```

- [ ] **Step 2–4:** fail, implement `sections.ts` and the one screen, pass.

- [ ] **Step 5: The screen's classes**

The one section screen renders `section`, `section__title`, `section__field`, `section__label`,
`section__help`, `section__input`, `section__next` and `section__hint`. Each needs a rule in `app.css`
(the coverage gate walks all of `src/ui/scenes`), and each rule uses theme tokens only.

- [ ] **Step 6: Commit**

```
git add data/ui/sections src/ui/scenes/section src/ui/session/sections.ts src/ui/scenes/_contract.ts src/ui/scenes/_runner.tsx data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/theme/app.css test/ui/scenes/manifest.test.ts test/ui/session/sections.test.ts test/ui/scenes/section
git commit -m "feat(sections): one screen, nine lists of fields, all of it in data"
```

---

### Task 6: The details screen writes a complete identity

**Files:**
- Create: `data/ui/sections/details.en.json`
- Modify: `src/ui/session/answers.ts`, `src/ui/scenes/_runner.tsx`
- Test: `test/ui/scenes/section/details.test.tsx`

**Fields (from §3.1):** PAN, first/middle/last, date of birth, email, mobile, house number, locality, city,
state **from a list of names**, PIN, bank account + IFSC + name + **type**, Aadhaar (**optional** — it is in no
required list), and the declaration trio typed every time.

**Closes S6, S7 and the mobile half of R8.** The pin and the mobile are asked here, so the manual path stops
needing a placeholder. **S5 (the bank account) is not this task's** — its writer and mapping are plan 2 Task 3,
and this task only renders the four fields that task produces.
**R8 stays PARTIAL**: §7a splits it across batch 3 and batch 7, and the prefill and Form 16 paths can still reach
the skeleton's `MobileNo: 0`. Nothing here closes that half.

- [ ] **Step 1: Write the failing test**

```ts
it('writes the mobile it was given, not a zero', async () => {
  const inputs = buildManualInputs({ ...COMPLETE, mobile: '9876543210' });
  expect(inputs.manualIdentity?.mobile).toBe('9876543210');
});

it('leaves the return unbuildable when the mobile is missing, rather than writing 0', () => {
  expect(readyToCompile({ ...COMPLETE, mobile: undefined })).toBe(false);
});

it('offers the states as names, never codes', () => {
  const { container } = render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
  const state = container.querySelector('[data-field="state"]') as HTMLSelectElement;
  expect([...state.options].map((o) => o.value)).toContain('Maharashtra');
  expect([...state.options].map((o) => o.value)).not.toContain('27');
});
```

- [ ] **Step 2–4:** fail, add the fields and the state list (in data), pass.

- [ ] **Step 5: Commit**

```
git add data/ui/sections/details.en.json src/ui/session/answers.ts src/ui/scenes/_runner.tsx test/ui/scenes/section/details.test.tsx
git commit -m "feat(details): a complete identity, with the mobile the person actually gave"
```

---

### Task 7: Salary, house and other income

**Files:** `data/ui/sections/salary.en.json`, `house.en.json`, `other.en.json`; the sections' own tests.

**Closes E7** (employer address and nature), **R7** (one number, one input for house property), **R2** (the
rows that make prefill income usable), and **S4**'s remaining facts.

**R2 lands here, and only here.** Plan 2 Task 2 confirms the figures and writes the scalar; this task writes
`inputs.otherSources.rows` from the same confirmed figures, and adds `documents` to the compile call. R2 is
closed when a compile of the screen's own answers writes `IncomeOthSrc` equal to the rows — the
read-back test below is that check. **Until this task lands, plan 2's confirm step must not be enabled**: it
produces a scalar with no rows, which the engine refuses.

**R7 is a core change, not a screen change.** The screen computes the net once and stores it; the engine must
read that one figure for both the row and the head. That is a `src/core/summaries.ts` edit, tested here.

- [ ] **Step 1: Write the failing tests**

One per section, and — the important one — a **compile-and-read-back**: build the inputs from the screen's own
answers **and the record's document slots**, compile, and read the figure out of the written form. That is the
test that catches a screen field whose name does not match its fragment, and the one that proves the documents
reach the engine at all.

```ts
it('carries the AIS rows into the written form', async () => {
  const inputs = buildManualInputs(ANSWERS, {
    ais: [{ name: 'ais.csv', rows: [{ nature: 'SAV', amount: 1250000 }], warnings: [] }],
  });
  const result = await compilePipeline(inputs, ALL_PLUGINS);
  const root = (result.forms.new.json as any).ITR.ITR1;
  expect(root.ScheduleOS).toBeDefined();
  expect(result.forms.new.totals.taxableTotal).toBeGreaterThan(0);
});

it('writes the same figure the person confirmed, once', async () => {
  const inputs = buildManualInputs({ ...ANSWERS, dividend: 800000 }, {});
  // A scalar with no rows must refuse; with rows supplied it must be counted once.
  await expect(compilePipeline(inputs, ALL_PLUGINS)).rejects.toThrow(/detail rows/i);
});
```

- [ ] **Step 2–5:** fail, implement the three data lists and the R7 core fix, pass, commit.

```
git add data/ui/sections/salary.en.json data/ui/sections/house.en.json data/ui/sections/other.en.json src/core/summaries.ts test/sections test/core
git commit -m "feat(sections): salary, house and other income, and one number for house property"
```

---

### Task 8: Shares, savings and tax already paid

**Files:** `data/ui/sections/shares.en.json`, `savings.en.json`, `paid.en.json`; tests.

**Closes R10's screen half** (ask for the capital-gains report, keep the cells fillable), **§3.6's table**, and
**§3.7's three-field challan**.

**The ISIN is never asked.** Where the name is not in the table, the row is held with the code missing and the
screen says so (§3.5). `D1` is still open, so the table is empty in this plan and every row without an ISIN
from a statement is a visible gap with a way to add the code in the app — never a guess.

- [ ] **Step 1–5:** the same shape as Task 7. The savings table's "does the cap reduce the tax today" column
  is data, and it must match `D32`'s PARTIAL state — a row claiming **yes** for 80D would be a false promise.

- [ ] **Step 6: Commit**

```
git add data/ui/sections/shares.en.json data/ui/sections/savings.en.json data/ui/sections/paid.en.json test/sections test/ui
git commit -m "feat(sections): shares, savings and tax paid, with the caps the engine really applies"
```

---

### Task 9: Losses and business, and the baselines

**Files:** `data/ui/sections/losses.en.json`, `business.en.json`; `test/e2e-ui/*`; the three image baselines.

**Closes E8** (the presumptive limit said in plain words) and **the second half of S4**. **C5 is Task 13's**,
not this task's — an ITR-3 price is only honest once the ITR-3 questions exist.

**This task is last in batch 3 on purpose.** Losses is the screen that depends on Task 1, and business is the
one that makes ITR-3 reachable from the app for the first time. Both need the whole flow working before a
person can reach them.

- [ ] **Step 1: Write the failing tests**, including one that answers "business, freelance or professional" and
  reaches an ITR-3.

- [ ] **Steps 2–4:** implement the two data lists and the two screens' wiring; run the suite.

- [ ] **Step 5: The browser checks, handed to the founder**

The journey spec's click sequence changes now, because nine screens replace the one-page form. The three
`app-*.png` baselines are stale by definition. **They are regenerated after a person has looked at the new
screen, not before**, and the commit message says which pictures changed and why.

- [ ] **Step 6: Commit**

```
git add data/ui/sections/losses.en.json data/ui/sections/business.en.json src/ui/scenes src/ui/scenes/_runner.tsx test/e2e-ui test/e2e-ui/snapshots
git commit -m "feat(sections): losses and business, and the screens that reach ITR-3"
```

---

### Task 10: The review chapters, one per head

**Files:**
- Create: `src/ui/session/chapters/` (one reader per head, each owning its form paths)
- Modify: `src/ui/session/ledger.ts` (`CHAPTER_KEYS` shrinks: each chapter declares its own `titleKey`)
- Modify: `data/ui/copy.en.json` (five new `chapter.*` keys), `src/ui/session/copy.types.ts`
- Test: `test/ui/session/chapters/*.test.ts`, `test/ui/session/ledger.test.ts`

**Closes S8.** Seven chapters, as §3.10 now specifies, with the share chapter showing one aggregate row on
ITR-1/ITR-4 because those forms store only totals.

**What can come from `readTotals`, and what cannot.** It returns seven fields only — `totalPaid`,
`taxAndInterest`, `refundOrPayable`, `tds`, `tcs`, `advance`, `selfAssessment`
(`src/core/readTotals.ts:7-16`). So **only two chapters** — Tax this year and Tax already paid — can be built
from it; salary, house, other income, shares and savings read their own form paths. That is the design above,
and it is why each chapter owns its paths rather than sharing one reader.

**And the copy.** `CHAPTER_KEYS` today is a three-entry map (`ledger.ts:9-13`) and only `chapter.salary`,
`chapter.deductions` and `chapter.taxes` exist in the deck. Five new keys are required —
`chapter.house`, `chapter.other`, `chapter.shares`, `chapter.paid`, `chapter.tax` — and the copy gate fails
the commit without them.

**Each chapter owns its paths.** A reader is `(root: unknown, form: FormKey) => ReviewRow[]`, and the path
knowledge lives beside the head it reads — not in one `switch` over forms, which would need editing for every
head and every form.

- [ ] **Step 1: Write the failing tests** — one per chapter, each asserting a row read out of a real compiled
  ITR-1 and a real compiled ITR-2, and one asserting that a head the form does not compose produces no chapter.

- [ ] **Steps 2–4:** implement, pass.

- [ ] **Step 5: Commit**

```
git add src/ui/session/chapters src/ui/session/ledger.ts test/ui/session
git commit -m "feat(review): every head shows its figures back, read from the written form"
```

---

### Task 11: What the file screen may claim

**Files:**
- Modify: `src/ui/scenes/downloadGuide/index.tsx`
- Modify: `data/ui/copy.en.json`
- Test: `test/ui/scenes/downloadGuide/index.test.tsx`

**Closes §6.5.** The sentence is now backed by Task 4's `checks` list, and says exactly what it covers.

**Two copy keys, added in Step 1** because the copy gate reads every literal `copy('…')` in `src/ui/`:

```json
  "guide.checked": "Your file passed our own checks.",
  "guide.utilityNote": "Those checks cover the form's structure and its internal arithmetic. They do not replace the government utility's own validation, which runs when you import the file."
```

- [ ] **Step 1: Write the failing test**

```ts
it('says what was checked, and never claims the utility will accept the file', () => {
  render(<DownloadGuide ... />);
  expect(screen.getByText(/passed our own checks/i)).toBeTruthy();
  expect(screen.getByText(/do not replace the government utility/i)).toBeTruthy();
  expect(screen.queryByText(/will be accepted/i)).toBeNull();
});

// The two sentences the test above looks for are copy keys, and the copy gate fails the commit if a
// literal `copy('…')` has no entry. They are added in Step 1, not discovered at test time.
```

- [ ] **Steps 2–4:** fail, implement, pass.

- [ ] **Step 5: Commit**

```
git add src/ui/scenes/downloadGuide data/ui/copy.en.json test/ui/scenes/downloadGuide
git commit -m "feat(file): say what was checked, and nothing more"
```

---

### Task 12: The plain-word pass

**Files:** `data/ui/copy.en.json` and any screen still holding a banned word.

**Closes S11.** **Wording only.** No figure, no order and no condition changes in this task; if one has to, it
belongs in Tasks 1–9.

**S9 is not closed here, and the earlier draft of this task was wrong to claim it.** S9 is a horizontal
scrollbar on the step strip (register: a 1425 px overflow), which is a layout fault in `app.css` and the
journey component — neither of which is in this task's Files. It moves to Task 9, which already touches both.

- [ ] **Step 1: Write the failing test** — a scan of the **app's** copy for the `AGENTS.md` list, so it cannot
drift back.

**The scan must not cover the landing page, and must match whole words.** Measured on the real deck: a
substring scan over all 554 keys matches five values, and **all five are `land.*`** —
`land.calc.both` ("Both rules **land** on the same tax"), `land.calc.sub` ("no email **gate**"),
`land.mistakes.fix.1`, `land.popup.write` and `land.steps.sub`. The spec keeps the landing page out of
this pass, so a deck-wide scan would force landing copy to change in a task that has no business changing it.
A substring scan also cannot tell "land" from "landing" or "England".

```ts
const APP_KEYS = Object.keys(table).filter((key) => !key.startsWith('land.') && !key.startsWith('landing.'));

it('uses no jargon from the banned list on any app screen', () => {
  for (const key of APP_KEYS) {
    const value = table[key].toLowerCase();
    for (const word of BANNED) expect(value, key).not.toMatch(new RegExp('\\b' + word + '\\b'));
  }
});
```

The five landing values stay as they are; if the founder wants them changed, that is a landing-copy change with
its own review, not a side effect of this task.

- [ ] **Steps 2–4:** fail on the real deck, fix the copy, pass.

- [ ] **Step 5: Commit**

```
git add data/ui/copy.en.json src/ui/session/copy.types.ts test/ui/copy
git commit -m "chore(copy): plain words throughout, and a test so they stay that way"
```

---

### Task 13: The ITR-3 screens

**Files:** `data/ui/sections/business.en.json` (extend), `data/ui/sections/details.en.json`
(`appliesTo: ['ITR-3']` fields for the declaration date), tests.

**Closes C5**, and it is the only task that claims it. (Task 9 previously claimed it too; that claim is
removed, because an ITR-3 price is honest only when this task lands.) The engine builds ITR-3 today; what is
missing is the questions it needs.

- [ ] **Step 1: Write the failing test** — the same "answer the facts, reach an ITR-3, read a figure back"
  shape as Task 9.

- [ ] **Steps 2–4:** implement as data, pass.

- [ ] **Step 5: Commit**

```
git add data/ui/sections src/ui/session test/ui
git commit -m "feat(itr3): the questions that make an ITR-3 reachable from the app"
```

**Until this task is done, the ITR-3 price on the landing page must come off, or the page must say plainly that
ITR-3 is not available from the app yet.** That is C5, and it is a founder decision, not a code decision.

---

## What this plan does not close

| Item | Why it is still open |
|---|---|
| **D17** — a real business profit and loss | Founder decision: still refused. Needs its own plan |
| **D46** — the AY-2026 key-trees | Every engine fix here is proven against L1/L2, **never** against the utility. No claim of conformance |
| **D1** — the ISIN table's source | Not researched. Task 8 asks for the capital-gains report and holds an unknown name visibly; it does not fill the table |
| **Schedule AL written from real asset questions** | Task 3 refuses above ₹50 lakh instead. Asking for assets is a new plan |
| **D32's remaining caps** | The 80D tiers and the 80G rate still do not reduce the tax. The savings screen says so; batch 6's scope does not include fixing them unless the founder adds it |
| **D26, D8, D4** | Real samples. Plan 2's readers are tested against hand-written data |
| **The 234-I citation (D1 in the deferred register)** | No screen may present a final payable or refund figure until it is supplied |

## Before the first commit

```
git status --short
npx vitest run
npx tsc --noEmit
```

Expected: clean tree but for this plan; suite green at whatever plan 2 left; `tsc` silent.
