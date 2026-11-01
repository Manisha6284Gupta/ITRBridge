# ITRBridge app flow — batches 0 and 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the app open on the saved filing instead of the start screen (batch 0), then replace the one-page
form with a document-driven entry flow that reads one document at a time and says which return it is filing
(batch 1).

**Architecture:** The session record becomes the only state that matters. It gains four fields —
`screen`, `facts`, `documents`, `confirmed` — and every screen reads from it and writes back to it. The runner
stops owning the current scene in `useState` and starts reading it from the record, which is what makes resume
possible at all. The document loop is one scene that walks a filtered list of document kinds, each parsed into
its own slot and its bytes discarded.

**Tech Stack:** Astro 5 · React 18 · `framer-motion` · IndexedDB through the existing `createSessionDb` ·
Vitest + jsdom (`fake-indexeddb`) · Playwright.

**Spec:** `Docs/superpowers/specs/2026-10-31-itrbridge-app-flow-design.md` — §2 (entry flow), §4 (document
loop), §5.2 (the stored shape), §5.5 (resume). Batch 0 is §5.5; batch 1 is §2, §4, §5.2.

**Evidence register:** `Docs/ITRBridge-gap-register-2026-10-31.md` — closes S1, S2, S10, R5, R9. It does
**not** close R10 or R11; those need the ISIN table (D1) and the capital-gains report, and they stay open
after this plan.

**Scope — in:** resume and its screen; the start screen's two doors; the facts screen; the document loop for
the three documents that have a reader today; the broker statement reader call; the sentence naming the form;
the stored shape those need.

**Scope — out, and staying where they are:**

- The twelve section screens (§3.1–§3.9). Batches 3, 4, 5 and 8. This plan adds **no** section screen; the
  existing one-page `questions` scene stays as the only way to type figures, and it stays reachable.
- The 26AS and 80C/80D readers (batches 4, 5) and the AIS connection (batch 2). Their document rows appear
  only when their readers exist — §2.3's rule, implemented rather than assumed.
- The review chapters (batch 7), the engine defects E2–E6 (batch 6), the ISIN table (D1), payment (wedge §5).
- Any change to `src/{modules,forms,core}`. **This plan touches `src/ui/`, `data/ui/`, `test/`, and docs.**
  The one exception is the broker reader call, which is a `.ts` file in `src/core/` and is named in Task 7
  with its own test.

---

## Current evidence (measured, not remembered)

Run on 2026-11-01 against `57d7d2a`, the commit this plan was written at. Every number below came from a probe that was deleted afterwards, not
from a document.

**Resume.** `loadSession()` is defined at `src/ui/session/store.ts:63` and called from exactly one place in
the repository: `test/ui/session/db.test.ts`. The runner keeps the scene in `useState` (`_runner.tsx:72`) and
its mount effect (`_runner.tsx:81-88`) treats every mount as a fresh start. The record has no `screen` field
(`store.ts:9-18`). So a reload loses the screen, and even a restored answer set is never read back.

**The broker statement reader.** `brokerRowsFromWorkbook` (`src/core/orchestrator.ts:372-381`) calls
`tableFromWorkbook` then `normalizeBroker` and never looks at `profile.shape`. Measured on the four real
fixtures:

| File | Through the app today | Through `normalizeBrokerStatement` |
|---|---|---|
| `zerodha_pnl.xlsx` | 12 rows, **0 ISIN, 0 dates** | not a statement profile — unchanged |
| `groww_pnl.xlsx` | 10 rows, **0 ISIN, 0 dates** | not a statement profile — unchanged |
| `upstox_pnl.xlsx` | **throws** *"Profile upstox has no symbol column in this file."* | 10 trades, 8 charges, **10 ISIN, 10 dates** |
| `angel_pnl.xlsx` | **throws** *"Profile angel has no symbol column in this file."* | 11 trades, **11 ISIN, 5 dates** |

Angel One's five missing dates are real: five rows are `EQ_INTRADAY` (no buy or sell date by nature) and
`ITC` has no purchase date in the file.

**And calling the reader is not enough — this is the finding the spec does not have.** Feeding each
fixture's rows to `compilePipeline` with a complete identity:

| File | Result after the reader call |
|---|---|
| `zerodha_pnl.xlsx` | refuses: *"INFY: buy and sell dates are required to decide 111A vs 112A"* |
| `groww_pnl.xlsx` | refuses: *"DMART: buy and sell dates are required…"* |
| `upstox_pnl.xlsx` | refuses: *"HINDUNILVR: a current-year capital loss is not supported by the v1 contract"* |
| `angel_pnl.xlsx` | refuses: *"TATAMOTORS: a current-year capital loss is not supported by the v1 contract"* |
| one clean profit row with dates | **compiles: ITR-2, L1 pass, L2 pass** |

So the reader fix is necessary and **not sufficient**. A broker file with any loss-making sale cannot become
a return at all today, because `capitalGainsFromRows` throws on a negative net. That is a product decision,
not a bug to patch quietly: Task 7 records it and stops rather than inventing behaviour.

---

## Global Constraints

- **Money is integer paise; rates are basis points.** No float touches money in `src/`. A typed amount is
  converted once, when stored (`src/ui/scenes/questions/index.tsx` already does this and is the model).
- **The uploaded file is never stored.** Bytes are read, parsed, and dropped. Only the parsed result goes in
  the record. This is the "nothing leaves this device" claim, and `test/e2e-ui/journey.spec.ts` already has a
  test that no request leaves the origin.
- **A document never overwrites a typed answer.** If a figure is typed and a document arrives with a figure,
  both are kept and the screen asks. This plan adds no screen that silently prefers one — the facts and the
  document loop only ever *add*.
- **No silent empty.** A document the person skipped is recorded as skipped, not inferred. §6.3's two states
  are already implemented in the review screen and are copied, not reinvented.
- **Copy never lives in code.** Every new string is a key in `data/ui/copy.en.json`; run
  `npm run copy:types` after editing it. `test/ui/copy/gate.test.ts` rejects bare text in
  `src/ui/{scenes,components}` and a stale generated types file.

- **Screen content that is a list lives in data, not in the component.** The document flow is the
  strict case (below). The same rule applies where a screen renders a fixed set of rows: the facts
  screen's four questions and its seven refusal boxes are `data/ui/facts.en.json`, not four `if`s and
  seven literals inside a component, for the same reason the landing page is a list of blocks.
  Task 6 reads them from that file.

- **Which documents exist is data, and code only reads it.** The house rule is that a manifest is
  composition data with zero logic (`src/forms/itr1.manifest.ts` is the model: a bare array of ids).
  The document flow follows it exactly. `data/ui/documents.en.json` holds the list, the order, the
  accepted file extensions and the copy keys for each document. Code supplies one reader per
  document kind, keyed by name, and nothing else. **No `if (kind === 'broker')` in a screen, no
  document list in `src/`, no per-document title or help map in `src/`.** Adding the 26AS in batch 4
  is then one JSON entry plus one reader — not an edit to a screen.
- **Every rendered class is styled.** `test/ui/theme/app-css.test.ts` fails on an unstyled class, and on a
  `className={...}` that is not a template literal. Every new class arrives with its rule in `app.css`.
- **Tests mirror `src/` 1:1.** A new `src/ui/scenes/<name>/index.tsx` gets `test/ui/scenes/<name>/index.test.tsx`.
- **No new dependency.** Everything here uses React, the existing store, and the existing parsers.
- **Every commit is green**, in this order, one command per line (PowerShell 5.1 — `&&` is a parse error):
  `npm run copy:types`, `npx vitest run`, `npx tsc --noEmit`.
- **Playwright is not run by the agent.** The founder validates in a browser. A task that needs a browser
  check says so and leaves it as a founder step, marked, rather than claiming it passed.

  **But this plan breaks four browser checks and three image baselines, so the founder must run them once at
  the end of Task 5 and again at Task 8.** Task 5 changes what `/app` shows first, which invalidates
  `app-drop.png` (`test/e2e-ui/visual.spec.ts:6-17`, which screenshots `.drop-hero__zone` on a fresh
  `/app`) and the three specs that click "I don't have them" and expect `.questions` immediately
  (`visual.spec.ts:19-29`, `:31-49`, and `journey.spec.ts:35-79`), because a facts screen now comes between
  them. The three baselines to regenerate are `app-drop.png`, `app-questions.png` and
  `app-questions-mobile-dark.png`. Regenerating a baseline is not making a test pass: check the new picture
  is the intended screen before committing it, and say in the commit message which pictures changed and why.

## Review Focus

1. **A resume that restores a screen the person cannot see the way out of.** Restoring `downloadGuide` with
   no result behind it strands the person. Task 2 restores only screens whose preconditions still hold, and
   falls back to the last section rather than trusting the stored name.
2. **A document loop that loses the bytes but keeps a claim.** The receipt says "we read 14 figures"; after a
   reload the file is gone, so re-showing that receipt is a lie. Task 4 restores to the document **list**,
   never to a receipt, which is §5.5's rule and the reason the loop stores counts rather than text.
3. **Skipping a document that is then indistinguishable from not reaching it.** §1 principle 2. Task 4 writes
   `confirmed.skipped` for a skip and nothing for an unopened document, and Task 8's test proves the two
   differ in the record.
4. **The broker fix appearing to work while every real file still refuses.** The evidence table above. Task 7
   is written to *report* the refusal, not to hide it, and the plan does not promise a return for a file with
   a loss in it.
5. **The start screen losing the door it already records.** `saveSession({ door })` is read by the manifest to
   decide which scenes exist. A start screen that forgets to write it changes the whole journey line. Task 3
   pins the existing behaviour before changing the screen.

---

### Task 1: The screen is written down

**Files:**
- Modify: `src/ui/session/store.ts` (one field on `SessionState`, one on `emptySession`)
- Modify: `src/ui/scenes/_contract.ts` (the scene id type gains the new scenes it will need in Task 3 and 4)
- Test: `test/ui/session/db.test.ts` (add cases; the seven existing ones stay untouched)

**Interfaces:**
- Produces: `SessionState.screen: SceneId | null`, defaulting to `null`.
- Produces: `SceneId` gains `'resume' | 'facts' | 'documents'`.
- Why `SceneId` and not `string`: an unknown stored value must be impossible to type, and the restore in
  Task 2 then has one exhaustive check instead of a lookup that can miss. **Batch 3 will reopen this**: twelve
  section screens need `{ kind: 'section'; id: string }`, which a union of literals cannot express. That is a
  change for that batch, not a reason to weaken the type now.

- [ ] **Step 1: Write the failing test**

Add to `test/ui/session/db.test.ts`, inside the existing `describe('session store')`:

```ts
it('keeps the screen the person was on', async () => {
  await saveSession({ screen: 'documents', answers: { pan: 'ABCPE1234F' } });
  const reloaded = await loadSession();
  expect(reloaded.screen).toBe('documents');
  expect(reloaded.answers).toEqual({ pan: 'ABCPE1234F' });
});

it('starts with no screen recorded', () => {
  expect(emptySession().screen).toBeNull();
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/session/db.test.ts`
Expected: FAIL — `emptySession().screen` is `undefined`, and `reloaded.screen` is `undefined`.

- [ ] **Step 3: Add the field, and pay the two costs of widening `SceneId`**

**Cost one — `STOP_KEYS` is exhaustive.** `src/ui/scenes/_runner.tsx:29-38` declares
`const STOP_KEYS: Record<SceneId, CopyKey>` with all eight ids listed. Adding a ninth id fails the compile
with *"Type … is missing the following properties from type 'Record<SceneId, CopyKey>': documents, facts,
resume"*. Task 1 therefore also adds three entries and three copy keys. Every later task that adds a scene id
repeats this, so it is stated once here:

> **Adding a scene costs four edits, every time:** the id in `SceneId`, its entry in `STOP_KEYS`, its
> `scene.<id>` copy key, and the manifest. Miss any one and the suite or `tsc` stops the commit.

**Cost two — every scene folder must be accounted for.** `test/ui/scenes/manifest.test.ts:84` asserts
`sceneFolders()` equals `builtScenes()`, so a new folder under `src/ui/scenes` fails it until the test knows
about it. The obvious fix — add the scene to `story.en.json` — fails a second test: `:51-56` requires every
manifest scene to name at least one door, and `:43` pins the manifest to the eight current ids.

This plan adds five scenes: `start`, `resume`, `facts`, `documents`, `verdict`. None of them is a journey stop —
they sit before a door is chosen or beside a result — so none belongs in `story.en.json`. The test therefore
gains one list of the screens that are not stops, and `builtScenes()` adds it:

```ts
/** Screens the runner renders but never shows as a stop: before a door, or beside a result. */
const NOT_A_STOP: SceneId[] = ['start', 'resume', 'facts', 'documents', 'verdict'];

function builtScenes(): string[] {
  return story.scenes
    .map((scene) => scene.id)
    .filter((id) => existsSync(join(SCENES_DIR, id, 'index.tsx')))
    .concat(NOT_A_STOP)
    .sort();
}
```

The test keeps its meaning — no folder is unaccounted for — without inventing five journey stops that would
appear in the progress line where they do not belong. Each scene task adds its own id to `NOT_A_STOP` as part
of its commit; the list is written complete here so an implementer can see the shape once.

**In `src/ui/session/store.ts`**, add to `SessionState`, above `answers`:

```ts
  /** The screen the person was on, so a reload returns there. Null means "never started". */
  screen: SceneId | null;
```

and to `emptySession()`:

```ts
    screen: null,
```

Import the type at the top of the file:

```ts
import type { SceneId } from '../scenes/_contract';
```

In `src/ui/scenes/_contract.ts`, extend `SceneId`:

```ts
export type SceneId =
  | 'resume'
  | 'dropHero'
  | 'facts'
  | 'documents'
  | 'docGuides'
  | 'extraction'
  | 'review'
  | 'questions'
  | 'regimeCompare'
  | 'downloadGuide'
  | 'manualReview';
```

Three scenes are added now and rendered in Tasks 3, 4 and 5. In the same step, add them to `STOP_KEYS` and
add three copy keys, or the commit does not compile:

```tsx
// src/ui/scenes/_runner.tsx — STOP_KEYS gains the three ids. They are not journey stops, so the label
// is only used if one ever becomes one; the key must exist because the record is exhaustive.
const STOP_KEYS: Record<SceneId, CopyKey> = {
  resume: 'scene.resume',
  dropHero: 'scene.dropHero',
  facts: 'scene.facts',
  documents: 'scene.documents',
  // … the eight that are already here, unchanged
};
```

and in `data/ui/copy.en.json`:

```json
  "scene.resume": "Saved work",
  "scene.facts": "A few facts",
  "scene.documents": "Your documents"
```

Run `npm run copy:types` after adding them.

**And the manifest test needs one line.** `test/ui/scenes/manifest.test.ts:83-85` asserts that every scene
folder is a built scene. Five folders with no manifest entry would fail it. Rather than invent five false
journey stops, teach the test which folders are not stops:

```ts
/** Scenes rendered by the runner but never shown as a stop: before a door, or beside a result. */
const NOT_A_STOP: SceneId[] = ['start', 'resume', 'facts', 'documents', 'verdict'];

function builtScenes(): string[] {
  return story.scenes
    .map((scene) => scene.id)
    .filter((id) => existsSync(join(SCENES_DIR, id, 'index.tsx')))
    .concat(NOT_A_STOP)
    .sort();
}
```

The test then keeps its meaning — no folder is unaccounted for — while allowing a screen that is not a stop.
Every scene task in this plan adds its id to that list as part of its own commit.

- [ ] **Step 4: Run the tests again**

Run: `npx vitest run test/ui/session/db.test.ts`
Expected: PASS, 11 tests (9 existing, 2 new).

- [ ] **Step 5: Commit**

```
git add src/ui/session/store.ts src/ui/scenes/_contract.ts test/ui/session/db.test.ts
git commit -m "feat(session): the screen is part of the saved record"
```

---

### Task 2: A reload returns to where the person was

**Files:**
- Modify: `src/ui/scenes/_runner.tsx` (the scene comes from the record; the mount effect loads instead of resetting)
- Test: `test/ui/scenes/runner.test.tsx` (add cases; the existing twenty stay untouched)

**Interfaces:**
- Consumes: `SceneId`, `loadSession()`.
- Produces: `export function openOn(session: SessionState): SceneId` — pure, and the only place the restore
  rules live. Returns the screen to open on.
- Produces: `export function nextAfterRestore(screen: SceneId, session: SessionState): SceneId` — the screen to
  actually open, after Task 3 puts the resume choice in front. Task 2 does not need it; Task 3 adds it.

**The restore rules, and why they are a function.** §5.5 says a document screen restores to the list, and a
result screen restores only if a result exists. Written inline inside an effect, that logic is untestable;
as a pure function it is four assertions.

- [ ] **Step 1: Write the failing test**

Add to `test/ui/scenes/runner.test.tsx`, in `describe('runner — the spine')`:

```tsx
// data-view is set from the scene state, so it would read 'facts' even with no screen rendered.
// This asserts the screen itself, which is what the task is for.
it('opens on the screen the record says, not on the start screen', async () => {
  await saveSession({ door: 'empty', screen: 'questions' });
  const { container } = render(<Runner run={vi.fn()} />);

  await waitFor(() =>
    expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('questions'),
  );
  expect(container.querySelector('.questions')).toBeTruthy();
  expect(screen.queryByText(/started again from the beginning/i)).toBeNull();
});

it('falls back to the start screen when no screen was saved', async () => {
  await saveSession({ door: 'papers' });
  const { container } = render(<Runner run={vi.fn()} />);

  await waitFor(() =>
    expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('dropHero'),
  );
});

// The document-screen restore is asserted in Task 7, where the screen exists. Asserting it here would
// pass on an empty stage: data-view comes from the scene state, not from what was drawn.
```

Add a new `describe` at the end of the file:

```tsx
describe('runner — which screen opens', () => {
  it('uses the saved screen when it is safe to show', () => {
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'questions' })).toBe('questions');
  });

  it('sends a result screen back to the sections when there is no result', () => {
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'downloadGuide' })).toBe('questions');
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'regimeCompare' })).toBe('questions');
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'review' })).toBe('questions');
  });

  it('shows a result screen when a result is stored', () => {
    expect(openOn({ ...emptySession(), door: 'empty', screen: 'downloadGuide', result: real })).toBe(
      'downloadGuide',
    );
  });

  it('starts at the beginning when nothing was saved', () => {
    expect(openOn(emptySession())).toBe('dropHero');
  });
});
```

The imports the file needs:

```tsx
import { Runner, openOn } from '../../../src/ui/scenes/_runner';
import { clearSession, emptySession, saveSession } from '../../../src/ui/session/store';
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/scenes/runner.test.tsx`
Expected: FAIL — `openOn` is not exported.

- [ ] **Step 3: Implement `openOn` and read the screen from the record**

In `_runner.tsx`, above `Runner`:

```tsx
/** Screens that mean nothing without a compiled return behind them. */
const NEEDS_RESULT: readonly SceneId[] = ['review', 'regimeCompare', 'downloadGuide'];

/**
 * Which screen a fresh mount opens on. A screen that needs a result falls back to the sections when
 * there is none, and a document screen opens on its list: the file is gone, so a receipt would be a
 * claim about bytes that no longer exist (§5.5).
 */
export function openOn(session: SessionState): SceneId {
  const saved = session.screen;
  if (saved === null) return 'dropHero';
  if (NEEDS_RESULT.includes(saved) && session.result === null) return 'questions';
  return saved;
}
```

Replace the mount effect with one that loads the record first:

```tsx
  // The record is read once, before the first paint of a scene. Without this call a reload always
  // starts at the beginning, which is the defect §5.5 exists to close.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void loadSession().then((loaded) => {
      setScene(openOn(loaded));
      setLost(loaded.result !== null && loaded.fragments === null && loaded.screen === null);
    });
  }, []);
```

`setLost` keeps the existing meaning — a stored result with nothing behind it — but now also requires that no
screen was saved, so a normal resume never shows the warning.

Add `loadSession` to the store import.

Every place that changes the scene must also write it down. Add one helper and use it:

```tsx
  function go(next: SceneId): void {
    setScene(next);
    void saveSession({ screen: next });
  }
```

Replace **every** `setScene(...)` call in the file with `go(...)` — there are nine — except the one in the
mount effect (`:85`) and the one in `restart()` (`:150`), which reset the record and must not write a screen:

```tsx
  async function restart() {
    await clearSession();
    setLost(false);
    setReasons([]);
    setScene('dropHero');
  }

/** One note on `apply()`: it stores the result and then moves. Written as `go('review')` the two writes
queue in order, which is what `saveSession` guarantees — the screen is published before the write finishes,
and the writes are serialised. Do not reorder them. */
```

- [ ] **Step 4: Run the tests again**

Run: `npx vitest run test/ui/scenes/runner.test.tsx`
Expected: PASS, 22 tests (15 existing, 7 new).

- [ ] **Step 5: Run the whole suite, because the runner is used everywhere**

Run: `npx vitest run`
Expected: PASS. If any existing test asserted the old "always starts at the beginning", it is asserting the
defect; change the test and say so in the commit message rather than deleting it.

- [ ] **Step 6: Commit**

```
git add src/ui/scenes/_runner.tsx test/ui/scenes/runner.test.tsx
git commit -m "feat(app): a reload opens on the screen the person left"
```

---

### Task 3: "Pick up where you left off"

**Files:**
- Create: `src/ui/scenes/resume/index.tsx`
- Create: `src/ui/scenes/resume/contract.ts`
- Create: `test/ui/scenes/resume/index.test.tsx`
- Modify: `src/ui/scenes/_runner.tsx` (render it, open on it, and `STOP_KEYS` gains `resume`)
- Modify: `data/ui/copy.en.json` (seven `resume.*` keys and `scene.resume`)
- Modify: `src/ui/theme/app.css` (one block)
- Modify: `test/ui/scenes/manifest.test.ts` (add `'resume'` to `NOT_A_STOP`)

**Interfaces:**
- Produces: `export interface ResumeProps { saved: SessionSummary; onContinue: () => void; onStartNew: () => void }`
- Produces: `export interface SessionSummary { answered: number; screen: SceneId }`
- Produces: `summarise(session: SessionState): SessionSummary | null` — `null` when there is nothing to resume.

**This task counts answers only.** Task 4 adds the `documents` field to the record, and `summarise` gains a
document count there, in the task that creates the field. Writing it here would read a field that does not
exist yet, and `tsc` would say so.

**When this screen appears.** `openOn` returns `'resume'` instead of the saved screen when the record has any
content. So the runner asks the record, not the router. Task 2's `openOn` gains one branch, and its four
existing tests are unchanged because an empty record still returns `'dropHero'`.

- [ ] **Step 1: Write the failing test**

`test/ui/scenes/resume/index.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Resume, summarise } from '../../../../src/ui/scenes/resume';
import { emptySession, type SessionState } from '../../../../src/ui/session/store';

afterEach(cleanup);

const withAnswers = (): SessionState => ({
  ...emptySession(),
  door: 'empty',
  screen: 'questions',
  answers: { pan: 'ABCPE1234F', firstName: 'Ravi' },
});

describe('summarise', () => {
  it('reports nothing to resume when the record is empty', () => {
    expect(summarise(emptySession())).toBeNull();
  });

  it('reports nothing to resume when only the door was chosen', () => {
    expect(summarise({ ...emptySession(), door: 'papers' })).toBeNull();
  });

  it('counts the answers and the screen worth resuming', () => {
    expect(summarise(withAnswers())).toMatchObject({ answered: 2, screen: 'questions' });
  });
});

describe('resume — the two choices', () => {
  it('offers both choices and picks neither', () => {
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: /continue/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /start a new return/i })).toBeTruthy();
  });

  it('continues without asking anything', () => {
    const onContinue = vi.fn();
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={onContinue} onStartNew={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('asks once before deleting, and does nothing until it is confirmed', () => {
    const onStartNew = vi.fn();
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={onStartNew} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /start a new return/i }));
    expect(onStartNew).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot be undone/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /yes, delete/i }));
    expect(onStartNew).toHaveBeenCalledTimes(1);
  });

  it('lets the person back out of the deletion', () => {
    const onStartNew = vi.fn();
    render(
      <Resume saved={summarise(withAnswers())!} onContinue={vi.fn()} onStartNew={onStartNew} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /start a new return/i }));
    fireEvent.click(screen.getByRole('button', { name: /keep my work/i }));

    expect(onStartNew).not.toHaveBeenCalled();
    expect(screen.queryByText(/cannot be undone/i)).toBeNull();
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/scenes/resume/index.test.tsx`
Expected: FAIL — `Cannot find module '../../../../src/ui/scenes/resume'`.

- [ ] **Step 3: Add the copy**

In `data/ui/copy.en.json`, eight keys. The count is a placeholder because the number is the record's, not the
copy's:

```json
  "resume.title": "Pick up where you left off",
  "resume.body": "{count} questions are answered and saved on this device.",
  "resume.continue": "Continue",
  "resume.new": "Start a new return",
  "resume.confirm": "This deletes everything saved on this device. It cannot be undone.",
  "resume.confirmYes": "Yes, delete everything",
  "resume.confirmNo": "Keep my work"
```

Run: `npm run copy:types`
Expected: `copy:types — N keys → src/ui/session/copy.types.ts`, and `tsc` now knows the keys.

- [ ] **Step 4: Implement the scene**

`src/ui/scenes/resume/contract.ts`:

```ts
import type { SceneId } from '../_contract';

export interface SessionSummary {
  /** How many answers are stored. */
  answered: number;
  /** The screen the person was on. */
  screen: SceneId;
}

export interface ResumeProps {
  saved: SessionSummary;
  onContinue: () => void;
  onStartNew: () => void;
}
```

`src/ui/scenes/resume/index.tsx` — two choices and one confirmation. The confirmation replaces the buttons in
place rather than opening a dialog, so there is no focus trap to get wrong:

```tsx
import { useState } from 'react';
import { copy } from '../../session/copy';
import type { SessionState } from '../../session/store';
import type { ResumeProps, SessionSummary } from './contract';

/**
 * What is worth resuming, or null when nothing is. A door on its own is not work: it is a screen
 * someone opened and closed, and offering to resume it would be a false promise.
 */
export function summarise(session: SessionState): SessionSummary | null {
  const answered = Object.keys(session.answers ?? {}).length;
  if (answered === 0) return null;
  return { answered, screen: session.screen ?? 'dropHero' };
}

export function Resume({ saved, onContinue, onStartNew }: ResumeProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <section className="resume">
      <h1 className="resume__title">{copy('resume.title')}</h1>
      <p className="resume__body">{copy('resume.body', { count: saved.answered })}</p>

      {confirming ? (
        <div className="resume__confirm">
          <p className="resume__warning">{copy('resume.confirm')}</p>
          <button type="button" className="resume__danger" onClick={onStartNew}>
            {copy('resume.confirmYes')}
          </button>
          <button
            type="button"
            className="resume__quiet"
            onClick={() => setConfirming(false)}
          >
            {copy('resume.confirmNo')}
          </button>
        </div>
      ) : (
        <div className="resume__choices">
          <button type="button" className="resume__continue" onClick={onContinue}>
            {copy('resume.continue')}
          </button>
          <button
            type="button"
            className="resume__quiet"
            onClick={() => setConfirming(true)}
          >
            {copy('resume.new')}
          </button>
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 5: Render it and open on it**

In `_runner.tsx`, `openOn` gains one branch **before** the saved-screen branch:

```tsx
  const saved = session.screen;
  const summary = summarise(session);
  if (summary !== null && saved !== null) return 'resume';
  if (saved === null) return 'dropHero';
```

and `Runner` renders it:

```tsx
          {view === 'resume' ? (
            <Resume
              saved={summarise(session)!}
              onContinue={() => go(session.screen ?? 'dropHero')}
              onStartNew={() => void restart()}
            />
          ) : null}
```

`restart()` already calls `clearSession()`, which clears the record and the stored entry. It does **not**
clear the theme — only `deleteAllMyData()` does that — and §5.5 does not ask for the theme to be cleared, so
`restart()` is the right call and the theme survives a new return.

Two tests must pass before this is claimed to work (§5.5):

| Test | How it runs |
|---|---|
| Type a PAN, reload, the PAN is there | Task 4's `db.test.ts` round-trip, and this Founder check |
| Leave on "Your house", reload, open on it | **Changed by this task, and the change is deliberate.** The resume screen now stands in front of the saved screen, so the §5.5 wording becomes "reload → Pick up where you left off → Continue → Your house". The saved screen is still restored; it is one press later. Record this in the commit message rather than letting the spec and the app disagree |

Add the CSS block to `src/ui/theme/app.css`. **Use the tokens the theme actually defines** — every name below
is in `src/ui/theme/ledger.css`, and none of `--accent`, `--line`, `--ink-muted`, `--danger`, `--on-accent`,
`--paper` or `--ink` exists anywhere in `src/`. An undefined variable is silent: `background: var(--accent)`
computes to `transparent` and no test fails. The class-coverage gate only asks that a class has *a* rule, so a
block full of invented tokens passes every check and renders as unstyled text.

```css
.resume { display: grid; gap: 24px; max-width: 34rem; margin: 12vh auto 0;
  padding-inline: var(--ledger-gutter); font-family: var(--ledger-font-body); }
.resume__title { font-size: var(--ledger-text-lg); line-height: 1.15; color: var(--ledger-ink); }
.resume__body { color: var(--ledger-ink-2); }
.resume__choices, .resume__confirm { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.resume__continue, .resume__danger { padding: 12px 20px; border-radius: var(--ledger-radius); border: 0;
  background: var(--ledger-seal); color: var(--ledger-seal-ink); cursor: pointer;
  font: inherit; }
.resume__danger { background: var(--ledger-ink); color: var(--ledger-bg); }
.resume__quiet { padding: 12px 20px; border-radius: var(--ledger-radius);
  border: 1px solid var(--ledger-hairline); background: transparent; color: inherit;
  cursor: pointer; font: inherit; }
.resume__warning { flex-basis: 100%; color: var(--ledger-ink-2); }
```

The destructive button uses the ink colour rather than inventing a red, because the theme has no danger token
and the stylesheet gate forbids a literal colour.

- [ ] **Step 6: Run the tests**

Run: `npx vitest run test/ui/scenes/resume/index.test.tsx test/ui/scenes/runner.test.tsx test/ui/theme/app-css.test.ts test/ui/copy/gate.test.ts`
Expected: PASS. The CSS gate is the one that fails if a class is missing its rule.

- [ ] **Step 7: Commit**

```
git add src/ui/scenes/resume src/ui/scenes/_runner.tsx test/ui/scenes/resume test/ui/scenes/manifest.test.ts data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/theme/app.css
git commit -m "feat(app): pick up where you left off, and a new return that asks first"
```

**Founder check before moving on:** reload `/app` after typing a PAN. The screen must offer to continue, and
Continue must open the form with the PAN still filled in. This is the first of §5.5's two tests.

---

### Task 4: The record holds what the flow needs

**Files:**
- Create: `data/ui/documents.en.json` (the list, the order, the file filters, the copy keys)
- Create: `src/ui/session/record.ts`
- Create: `test/ui/session/record.test.ts`
- Modify: `src/ui/session/store.ts` (three fields)
- Modify: `test/ui/session/db.test.ts` (add cases)

**Interfaces:**
- Produces: `export type DocumentKind = 'form16' | 'prefill' | 'broker'` — the kinds that have a reader today.
  Batch 4 adds `'26as'` and batch 5 adds `'deductions'`; the union grows with the registry, never with the data
  file, so data cannot name a reader that does not exist
- Produces: `export interface DocumentSpec { id: DocumentKind; titleKey: CopyKey; helpKey: CopyKey; accept: string[] }`
- Produces: `export interface FilingFacts { business: boolean | 'unsure'; house: number; shares: boolean | 'unsure'; carriedLoss: boolean | 'unsure'; stops: string[] }`
- Produces: `export interface DocumentSlots { form16?: Form16Slot[]; prefill?: PrefillSlot; broker?: BrokerSlot[] }`
  — **a document that can arrive more than once is an array** (several employers, several brokers, several AIS
  files); `prefill` is the one exception, because a person has exactly one portal export per year and a second
  file replaces the first. Batches 2 to 5 add `ais?: AisSlot[]`, `statement26as?: Statement26asSlot[]` and
  `deductions?: ProofSlot[]` **here and nowhere else**, because `DocumentRead`'s slot type is keyed off this map.
- Produces: `export const DOCUMENTS: readonly DocumentSpec[]` — read from `data/ui/documents.en.json`, filtered
  to the kinds that have a reader. Schema-checked at load, so a bad data file is a build error, not a blank
  screen
- Produces: `markSkipped(state, kind)` and `isSkipped(state, kind)` — §1 principle 2's two states
- Consumes: `SessionState`.

**Why `house` is a number and not a boolean.** The spec's §2.2 correction. `selectForm` reads `hpCount > 2`;
a yes/no answer cannot tell one property from three.

- [ ] **Step 1: Write the failing test**

`test/ui/session/record.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { DOCUMENTS, isSkipped, markSkipped } from '../../src/ui/session/record';
import { emptySession } from '../../src/ui/session/store';

describe('the document list', () => {
  it('is read from the data file, in the order the data gives', () => {
    expect(DOCUMENTS.map((doc) => doc.id)).toEqual(['form16', 'prefill', 'broker']);
  });

  it('carries its own labels, so no screen needs a title map', () => {
    for (const doc of DOCUMENTS) {
      expect(doc.titleKey).toMatch(/^documents\./);
      expect(doc.helpKey).toMatch(/^documents\./);
      expect(doc.accept.length).toBeGreaterThan(0);
    }
  });

  it('offers only a document that has a reader', () => {
    // Batch 4 adds 26as to the data file, and it must not appear until then.
    for (const doc of DOCUMENTS) expect(READERS[doc.id]).toBeTypeOf('function');
    expect(DOCUMENTS.map((doc) => doc.id)).not.toContain('26as');
  });

  it('refuses a data file whose ids and readers disagree', () => {
    expect(() => parseDocuments([{ id: 'nope', titleKey: 'a.b', helpKey: 'a.b', accept: ['.pdf'] }])).toThrow(
      /no reader/i,
    );
  });
});

describe('skipped is not the same as unopened', () => {
  it('records a skip', () => {
    const next = markSkipped(emptySession(), 'broker');
    expect(isSkipped(next, 'broker')).toBe(true);
  });

  it('leaves an unopened document alone', () => {
    expect(isSkipped(emptySession(), 'broker')).toBe(false);
  });

  it('does not record a skip twice', () => {
    const once = markSkipped(emptySession(), 'broker');
    const twice = markSkipped(once, 'broker');
    expect(twice.confirmed.documentsSkipped).toEqual(['broker']);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/session/record.test.ts`
Expected: FAIL — cannot find `src/ui/session/record`.

- [ ] **Step 3: Add the data file**

`data/ui/documents.en.json` — the whole of the flow's document knowledge, in the order §2.3 gives:

```json
[
  {
    "id": "form16",
    "titleKey": "documents.form16.title",
    "helpKey": "documents.form16.help",
    "accept": [".pdf"]
  },
  {
    "id": "prefill",
    "titleKey": "documents.prefill.title",
    "helpKey": "documents.prefill.help",
    "accept": [".json"]
  },
  {
    "id": "broker",
    "titleKey": "documents.broker.title",
    "helpKey": "documents.broker.help",
    "accept": [".xls", ".xlsx"]
  }
]
```

The three `helpKey` values already exist as guides (`data/ui/guides/form16.en.json` and friends), so the help
panel is built from `guideFor()` and the key only names which guide to show. When batch 2 adds AIS, this file
gains one entry and `READERS` gains one function; nothing in `src/ui/scenes/` changes.

- [ ] **Step 4: Add the fields**

In `store.ts`, `SessionState` gains three fields and `emptySession()` their defaults:

```ts
  /** The four facts no document contains, and the two that decide the form. */
  facts: FilingFacts | null;
  /** One slot per document kind; a slot holds parsed results, never bytes. */
  documents: DocumentSlots;
  /** What the person has told the app, including what they said is empty. */
  confirmed: ConfirmedState;
```

```ts
    facts: null,
    documents: {},
    confirmed: { skipped: [], documentsSkipped: [], documentsDeferred: [] },
```

with, at the top of the file:

```ts
import type { ConfirmedState, DocumentSlots, FilingFacts } from './record';
```

and the three types in `record.ts`:

```ts
/** A parsed Form 16, kept as the reader returned it, minus the PDF. */
export interface Form16Slot {
  /** The file it came from, for the receipt. */
  name: string;
  /** How many figures were read, for the receipt. */
  figures: number;
  summary: unknown;
}

export interface PrefillSlot {
  name: string;
  /** Raw JSON: the engine maps it itself, so the mapped copy is for display only. */
  raw: unknown;
  mapped: unknown;
  /** The fragments the mapper produced, kept so the screens do not re-derive them. */
  fragments: unknown;
  warnings: string[];
}

export interface BrokerSlot {
  name: string;
  /** One row per trade, before the engine sees them. */
  rows: unknown[];
  /** The period charges the statement declared. Kept, never dropped. */
  charges: { kind: 'charge'; label: string; amount: string }[];
  warnings: string[];
}

export interface FilingFacts {
  business: boolean | 'unsure';
  /** How many homes. A count, not a yes: the form rule reads more than two. */
  house: number;
  shares: boolean | 'unsure';
  carriedLoss: boolean | 'unsure';
  /**
   * The ids of the refusal boxes that were ticked, from §2.2's one checkbox line: `residence`,
   * `crypto`, `lottery`, `farm`, `huf`, `foreign`, `debtFund`. Kept as a list because the
   * person may tick none, one, or all seven, and each one is an independent fact.
   */
  stops: string[];
}

export interface ConfirmedState {
  /**
   * Section keys the person said are empty (§5.2). Batch 3 fills this; nothing in this plan does,
   * because there are no section screens yet. It is declared here so batch 3 does not have to
   * reopen the record a second time.
   */
  skipped: string[];
  /**
   * Document kinds the person said they do not have. A separate list from `skipped` on purpose:
   * a section and a document are different kinds of "empty", and §5.2 already gives `skipped`
   * to the sections.
   */
  documentsSkipped: DocumentKind[];
  /** Document kinds the person said "not now" to, for this pass only. */
  documentsDeferred: DocumentKind[];
  /** True once prefill income has been shown back and agreed to. */
  prefillIncome?: boolean;
  regime?: 'old' | 'new';
}
```

- [ ] **Step 5: Implement the list and the helpers**

```ts
/**
 * The order and the words live in `data/ui/documents.en.json`; this file only reads them and checks
 * them. A document appears when the data names it **and** a reader exists for it — §2.3's rule, enforced
 * in one place rather than remembered in a screen.
 *
 * The data file today names exactly the three kinds with readers. AIS is named in the spec and absent
 * here on purpose: batch 2 adds it, and adding it is a data edit plus a reader, not a screen edit.
 */
import documentsJson from '../../../data/ui/documents.en.json';

export function parseDocuments(input: unknown): DocumentSpec[] {
  if (!Array.isArray(input)) throw new Error('documents.en.json must be a list.');
  return input.map((raw, index) => {
    const entry = raw as Partial<DocumentSpec>;
    if (typeof entry.id !== 'string' || !(entry.id in READERS)) {
      throw new Error('documents.en.json entry ' + index + ': no reader for ' + String(entry.id));
    }
    if (typeof entry.titleKey !== 'string' || typeof entry.helpKey !== 'string') {
      throw new Error('documents.en.json entry ' + index + ': titleKey and helpKey are required');
    }
    if (!Array.isArray(entry.accept) || entry.accept.length === 0) {
      throw new Error('documents.en.json entry ' + index + ': accept is required');
    }
    return entry as DocumentSpec;
  });
}

export const DOCUMENTS: readonly DocumentSpec[] = parseDocuments(documentsJson);

export function isSkipped(state: SessionState, kind: DocumentKind): boolean {
  return state.confirmed.documentsSkipped.includes(kind);
}

export function markSkipped(state: SessionState, kind: DocumentKind): SessionState {
  if (isSkipped(state, kind)) return state;
  return {
    ...state,
    confirmed: {
      ...state.confirmed,
      documentsSkipped: [...state.confirmed.documentsSkipped, kind],
    },
  };
}

/**
 * A document the person put off until later. Kept apart from a skip so the two are still
 * distinguishable on a return visit: "I do not have this" is an answer, "not now" is not.
 */
export function markDeferred(state: SessionState, kind: DocumentKind): SessionState {
  if (state.confirmed.documentsDeferred.includes(kind)) return state;
  return {
    ...state,
    confirmed: {
      ...state.confirmed,
      documentsDeferred: [...state.confirmed.documentsDeferred, kind],
    },
  };
}
```

- [ ] **Step 6: Teach the resume summary about documents**

Task 3 counted answers only, because this field did not exist. Now that it does, `summarise` counts both, and
the resume screen says which:

```ts
// src/ui/scenes/resume/index.tsx — replace summarise
export function summarise(session: SessionState): SessionSummary | null {
  const answered = Object.keys(session.answers ?? {}).length;
  const documents = Object.values(session.documents ?? {}).reduce<number>(
    (total, slot) => total + (Array.isArray(slot) ? slot.length : slot == null ? 0 : 1),
    0,
  );
  if (answered === 0 && documents === 0) return null;
  return { answered, documents, screen: session.screen ?? 'dropHero' };
}
```

`SessionSummary` gains `documents: number`, and the copy deck gains `resume.bodyDocuments`:

```json
  "resume.bodyDocuments": "{count} documents are read and saved on this device."
```

Add to `test/ui/scenes/resume/index.test.tsx`:

```tsx
it('counts a stored document as work worth resuming', () => {
  const saved = { ...emptySession(), screen: 'documents', documents: { form16: [{}] } };
  expect(summarise(saved)?.documents).toBe(1);
});
```

**The payload survives structured cloning.** IndexedDB stores the record with the structured clone algorithm, so
`Form16Summary` objects and parsed JSON round-trip. A class instance would not. Nothing here stores one, and
`db.test.ts` is run in this step precisely because it round-trips the whole record.

- [ ] **Step 7: Run the tests**

Run: `npx vitest run test/ui/session/record.test.ts test/ui/session/db.test.ts test/ui/scenes/resume test/ui/copy/gate.test.ts`
Expected: PASS. `db.test.ts` needs no change, but it is run because the record shape changed and it round-trips
the whole state through IndexedDB — if a field breaks structured cloning, this is where it shows.

- [ ] **Step 8: Commit**

```
git add data/ui/documents.en.json src/ui/session/record.ts src/ui/session/store.ts test/ui/session/record.test.ts src/ui/scenes/resume data/ui/copy.en.json src/ui/session/copy.types.ts
git commit -m "feat(session): the record holds the facts, the documents and what was skipped"
```

---

### Task 5: The start screen asks one question

**Files:**
- Create: `src/ui/scenes/start/index.tsx`
- Create: `src/ui/scenes/start/contract.ts`
- Create: `test/ui/scenes/start/index.test.tsx`
- Modify: `src/ui/scenes/_runner.tsx` (render `start` instead of `dropHero` for a new filing, and
  `STOP_KEYS` gains `start`)
- Modify: `src/ui/scenes/_contract.ts` (add `'start'` to `SceneId`)
- Modify: `data/ui/copy.en.json` (`start.question`, `start.hint`, `scene.start`)
- Modify: `src/ui/theme/app.css`
- Modify: `test/ui/scenes/manifest.test.ts` (add `'start'` to `NOT_A_STOP`)
- Modify: `test/ui/scenes/runner.test.tsx` (the "kept nothing" case now opens on `start`)

**Interfaces:**
- Produces: `export interface StartProps { onPapers: () => void; onEmpty: () => void }`
- Consumes: nothing. The runner writes the door.

**This closes S1.** Today both doors and the dropzone are on screen at once, and clicking "I have my papers"
changes nothing visible. `dropHero` keeps its dropzone and its `run` injection — it becomes the papers branch,
not the first screen — so `test/ui/scenes/dropHero/index.test.tsx` keeps passing unchanged.

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Start } from '../../../../src/ui/scenes/start';

afterEach(cleanup);

describe('start — one question, two answers', () => {
  it('asks the question and offers both answers', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByText(/what do you have for this year/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /i have documents i can upload/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /i don't have them/i })).toBeTruthy();
  });

  it('shows no dropzone before a choice is made', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('takes each answer to its own branch', () => {
    const onPapers = vi.fn();
    const onEmpty = vi.fn();
    render(<Start onPapers={onPapers} onEmpty={onEmpty} />);

    fireEvent.click(screen.getByRole('button', { name: /i have documents/i }));
    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));

    expect(onPapers).toHaveBeenCalledTimes(1);
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/scenes/start/index.test.tsx`
Expected: FAIL — cannot find the module.

- [ ] **Step 3: Add the copy and the scene**

Copy keys — the two answer labels already exist as `door.papers` and `door.empty`; only the question is new:

```json
  "start.question": "What do you have for this year?",
  "start.hint": "Form 16 from your employer, the portal's prefill file, or a broker's statement — whatever you already have."
```

Then check what `door.papers` and `door.empty` actually say, and if they do not read as these two answers, add
`start.papers` and `start.empty` beside the question rather than rewording the existing keys, because those two
are read by `test/ui/scenes/dropHero/index.test.tsx` and by the runner's door logic.

```tsx
import { copy } from '../../session/copy';
import type { StartProps } from './contract';

/** The first screen: one question and two answers. Nothing else, so no answer can be ignored (S1). */
export function Start({ onPapers, onEmpty }: StartProps) {
  return (
    <section className="start">
      <h1 className="start__question">{copy('start.question')}</h1>
      <p className="start__hint">{copy('start.hint')}</p>
      <div className="start__answers">
        <button type="button" className="start__answer" data-door="papers" onClick={onPapers}>
          {copy('door.papers')}
        </button>
        <button type="button" className="start__answer" data-door="empty" onClick={onEmpty}>
          {copy('door.empty')}
        </button>
      </div>
    </section>
  );
}
```

CSS:

```css
.start { display: grid; gap: 20px; max-width: 36rem; margin: 14vh auto 0;
  padding-inline: var(--ledger-gutter); font-family: var(--ledger-font-body); }
.start__question { font-size: var(--ledger-text-xl); line-height: 1.1; color: var(--ledger-ink); }
.start__hint { color: var(--ledger-ink-2); max-width: 46ch; }
.start__answers { display: grid; gap: 12px; }
.start__answer { padding: 16px 20px; text-align: left; border-radius: var(--ledger-radius);
  border: 1px solid var(--ledger-hairline); background: var(--ledger-card); color: inherit;
  cursor: pointer; font: inherit; }
.start__answer:hover { border-color: var(--ledger-seal); }
```

- [ ] **Step 4: Wire it into the runner**

`SceneId` gains `'start'`. `openOn` returns `'start'` when there is no record at all, and `'dropHero'` is no
longer reachable as a first screen — it is only reached after the papers answer:

```tsx
  // A person who has never chosen a door has no record and no screen. Anyone else keeps what they had:
  // the three task-3 branches below this line already decide it.
  if (saved === null) return 'start';
```

That is the whole change to `openOn`, and it must be `saved`, not `summary`. `summary` is null for someone
who picked a door and has not typed a figure yet, so branching on it would throw that person back to the start
screen on every reload — and `runner.test.tsx:97-103` ("starts from the papers each time the device kept
nothing") would fail for exactly that reason.

Task 5 therefore also changes that one existing test, and lists it:

> The test keeps its name and its meaning — nothing was kept, so the papers start — but the assertion becomes
> `'start'` for the case where no door was ever chosen, and `'dropHero'` for the case where the door was. Add
> both cases rather than rewriting it to fit.

Render:

```tsx
          {view === 'start' ? (
            <Start
              onPapers={() => {
                void saveSession({ door: 'papers' }).then(() => go('facts'));
              }}
              onEmpty={() => {
                void saveSession({ door: 'empty' }).then(() => go('facts'));
              }}
            />
          ) : null}
```

The door is written **before** the scene changes, because the journey line is built from it and would
otherwise be empty for one frame.

**Both answers lead to the facts screen, and that is the point.** The facts are needed on both paths: a person
with a Form 16 still has to say whether they have business income and how many homes, because those decide the
form. Sending the papers answer straight to `dropHero` would put the four questions after the upload instead of
before it, and — because Task 6's `onNext` reads `session.door` — would give the document loop no way in at
all. With this wiring the loop is reached, which is what batch 1 exists for.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run test/ui/scenes/start test/ui/scenes/runner.test.tsx test/ui/scenes/manifest.test.ts`
Expected: PASS. `manifest.test.ts` is the one that would notice a scene added to `SceneId` but not to
`story.en.json`; it must still pass, because `start` is not a journey stop — it is before the door is chosen.

- [ ] **Step 6: Commit**

```
git add src/ui/scenes/start src/ui/scenes/_runner.tsx src/ui/scenes/_contract.ts data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/theme/app.css test/ui/scenes/start
git commit -m "feat(app): the first screen asks which papers you have, and both answers do something"
```

---

### Task 6: The facts screen

**Files:**
- Create: `data/ui/facts.en.json` (the four questions, the seven refusal boxes, the house choices)
- Create: `src/ui/scenes/facts/index.tsx`
- Create: `src/ui/scenes/facts/contract.ts`
- Create: `test/ui/scenes/facts/index.test.tsx`
- Modify: `src/ui/scenes/_runner.tsx` (render it, and `STOP_KEYS` gains `facts`)
- Modify: `data/ui/copy.en.json` (`scene.facts` plus the nineteen `facts.*` keys the data file names)
- Modify: `src/ui/theme/app.css`
- Modify: `test/ui/scenes/manifest.test.ts` (add `'facts'` to `NOT_A_STOP`)

**Interfaces:**
- Produces: `export interface FactsProps { facts: FilingFacts | null; onChange: (facts: FilingFacts) => void; onNext: () => void }`
- Produces: `export const QUESTIONS: readonly FactQuestion[]` and `export const STOPS: readonly FactStop[]`,
  both read from `data/ui/facts.en.json` and schema-checked at load. A question with no label key, or a stop
  whose id is not one of the seven §2.2 names, is a build error
- Produces: `export function formHints(facts: FilingFacts): CopyKey[]` — the refusals decided so far, in the
  order §6.1 lists them, as copy keys.

**Why a separate screen and not fields on the existing form.** These four facts decide which form is even
available, and the spec puts them before the work for exactly that reason: a refusal must arrive before the
person fills twelve sections, not after (§1 principle 6).

**The house count is a count.** `formHints` reads it as a number and returns the ITR-1/ITR-4 exclusion when
it is above two.

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Facts, formHints } from '../../../../src/ui/scenes/facts';

afterEach(cleanup);

const empty = { business: false, house: 0, shares: false, carriedLoss: false } as const;

describe('facts — what is asked', () => {
  it('asks all four facts and offers not sure', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByLabelText(/business, freelance or professional/i)).toBeTruthy();
    expect(screen.getByLabelText(/how many houses or flats/i)).toBeTruthy();
    expect(screen.getByLabelText(/sell any shares or mutual funds/i)).toBeTruthy();
    expect(screen.getByLabelText(/loss carried forward/i)).toBeTruthy();
    expect(screen.getAllByRole('option', { name: /not sure/i }).length).toBeGreaterThan(0);
  });

  it('asks the refusals that no document carries, on this screen', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByLabelText(/resident of india/i)).toBeTruthy();
    expect(screen.getByLabelText(/crypto or virtual assets/i)).toBeTruthy();
    expect(screen.getByLabelText(/lottery or game show/i)).toBeTruthy();
    expect(screen.getByLabelText(/farm income above/i)).toBeTruthy();
  });

  it('passes the count through as a number, never a boolean', () => {
    const onChange = vi.fn();
    render(<Facts facts={null} onChange={onChange} onNext={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/how many houses or flats/i), {
      target: { value: 'more' },
    });

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ house: 3 }));
  });
});

describe('formHints', () => {
  it('says nothing when nothing is decided', () => {
    expect(formHints(empty)).toEqual([]);
  });

  it('rules out the short forms above two homes', () => {
    expect(formHints({ ...empty, house: 3 })).toContain('facts.limit.houses');
  });

  it('treats not sure as a reason to explain, not a refusal', () => {
    expect(formHints({ ...empty, carriedLoss: 'unsure' })).toEqual([]);
  });

  it('rules out the short forms when a loss is carried forward', () => {
    expect(formHints({ ...empty, carriedLoss: true })).toContain('facts.limit.loss');
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/scenes/facts/index.test.tsx`
Expected: FAIL — cannot find the module.

- [ ] **Step 3: Add the data file and the copy**

`data/ui/facts.en.json` — the screen's content, so the component holds no question and no refusal of its own:

```json
{
  "questions": [
    { "field": "business", "kind": "yesNo", "labelKey": "facts.business" },
    { "field": "house", "kind": "count", "labelKey": "facts.house" },
    { "field": "shares", "kind": "yesNo", "labelKey": "facts.shares" },
    { "field": "carriedLoss", "kind": "yesNo", "labelKey": "facts.loss" }
  ],
  "houseChoices": [
    { "value": "0", "count": 0, "labelKey": "facts.house.none" },
    { "value": "1", "count": 1, "labelKey": "facts.house.one" },
    { "value": "2", "count": 2, "labelKey": "facts.house.two" },
    { "value": "more", "count": 3, "labelKey": "facts.house.more" }
  ],
  "stops": [
    { "id": "residence", "labelKey": "facts.residence" },
    { "id": "crypto", "labelKey": "facts.crypto" },
    { "id": "lottery", "labelKey": "facts.lottery" },
    { "id": "farm", "labelKey": "facts.farm" },
    { "id": "huf", "labelKey": "facts.huf" },
    { "id": "foreign", "labelKey": "facts.foreign" },
    { "id": "debtFund", "labelKey": "facts.debtFund" },
    { "id": "notSure", "labelKey": "facts.notSure" }
  ]
}
```

Adding an eighth refusal in a later batch is then one JSON entry and one `facts.*` key, not a new `<label>`
in a component — and the spec's own list of seven stays in one place instead of two.

Nineteen copy keys. The refusal sentences are the ones already in §6.1 of the spec, so they are copied from
there word for word rather than rewritten:

```json
  "facts.title": "A few facts no document has",
  "facts.business": "Do you have business, freelance or professional income?",
  "facts.house": "How many houses or flats do you own?",
  "facts.shares": "Did you sell any shares or mutual funds this year?",
  "facts.loss": "Do you have a loss carried forward from an earlier year?",
  "facts.residence": "I was not a resident of India for this year",
  "facts.crypto": "I have income from crypto or virtual assets",
  "facts.lottery": "I won money in a lottery or game show",
  "facts.farm": "I have farm income above ₹5,000",
  "facts.unsure": "Not sure",
  "facts.limit.houses": "More than two homes means the short forms cannot record them, so this return has to be ITR-2 or later.",
  "facts.limit.loss": "A loss carried forward means the short forms cannot record it, so this return has to be ITR-2 or later.",
  "facts.house.none": "None",
  "facts.house.one": "One",
  "facts.house.two": "Two",
  "facts.house.more": "More than two",
  "facts.huf": "I file as a Hindu undivided family, not as an individual",
  "facts.foreign": "I hold foreign shares, or had foreign income",
  "facts.debtFund": "I sold a debt fund or anything else taxed at my slab rate",
  "facts.notSure": "I am not sure — show me what these mean",
  "facts.yes": "Yes",
  "facts.no": "No",
  "facts.stops": "Is any of this true for you? Tick anything that applies."
```

All nineteen are added here, including the three the JSX below reads (`facts.yes`, `facts.no`, `facts.stops`).
Adding them later, in a note under the code, would leave an implementer following step order with
`unknown copy key: facts.stops` at render time.

Run: `npm run copy:types`

- [ ] **Step 4: Implement**

`contract.ts`:

```ts
import type { CopyKey } from '../../session/copy.types';
import type { FilingFacts } from '../../session/record';

export interface FactsProps {
  facts: FilingFacts | null;
  onChange: (facts: FilingFacts) => void;
  onNext: () => void;
}

/**
 * The limits the facts already decide. These are shown on the screen so the person learns the
 * consequence before the work, not after it. An `unsure` answer is deliberately silent: a guess
 * dressed as a refusal would be worse than the question it replaces.
 */
export function formHints(facts: FilingFacts): CopyKey[] {
  const hints: CopyKey[] = [];
  if (facts.house > 2) hints.push('facts.limit.houses');
  if (facts.carriedLoss === true) hints.push('facts.limit.loss');
  return hints;
}
```

`index.tsx` — four selects and a checkbox list. A `<select>` with an explicit `more` option is what makes the
count a number without a free-text field:

```tsx
import { copy } from '../../session/copy';
import type { FilingFacts } from '../../session/record';
import { formHints, type FactsProps } from './contract';

/** The screen's content lives in data; this file only renders it. */
export const HOUSE = FACTS.houseChoices;
export const QUESTIONS = FACTS.questions;
export const STOPS = FACTS.stops;

const BASE: FilingFacts = { business: false, house: 0, shares: false, carriedLoss: false, stops: [] };

function truth(value: string): boolean | 'unsure' {
  if (value === 'unsure') return 'unsure';
  return value === 'yes';
}

export function Facts({ facts, onChange, onNext }: FactsProps) {
  const current = facts ?? BASE;
  const hints = formHints(current);

  const set = (patch: Partial<FilingFacts>): void => onChange({ ...current, ...patch });

  return (
    <section className="facts">
      <h1 className="facts__title">{copy('facts.title')}</h1>

      {QUESTIONS.filter((question) => question.kind === 'yesNo').map((question) => (
        <label className="facts__row" key={question.field}>
          <span className="facts__label">{copy(question.labelKey)}</span>
          <select
            className="facts__select"
            aria-label={copy(question.labelKey)}
            value={
              current[question.field] === 'unsure' ? 'unsure' : current[question.field] ? 'yes' : 'no'
            }
            onChange={(event) =>
              set({ [question.field]: truth(event.target.value) } as Partial<FilingFacts>)
            }
          >
            <option value="yes">{copy('facts.yes')}</option>
            <option value="no">{copy('facts.no')}</option>
            <option value="unsure">{copy('facts.unsure')}</option>
          </select>
        </label>
      ))}

      {QUESTIONS.filter((question) => question.kind === 'count').map((question) => (
        <label className="facts__row" key={question.field}>
          <span className="facts__label">{copy(question.labelKey)}</span>
          <select
            className="facts__select"
            aria-label={copy(question.labelKey)}
            value={HOUSE.find((row) => row.count === current.house)?.value ?? 'more'}
            onChange={(event) => {
              const chosen = HOUSE.find((row) => row.value === event.target.value);
              set({ house: chosen?.count ?? 0 });
            }}
          >
            {HOUSE.map((row) => (
              <option key={row.value} value={row.value}>
                {copy(row.labelKey)}
              </option>
            ))}
          </select>
        </label>
      ))}

      <fieldset className="facts__stops">
        <legend className="facts__label">{copy('facts.stops')}</legend>
        {STOPS.map((stop) => (
          <label className="facts__stop" key={stop.id}>
            <input
              type="checkbox"
              id={`fact-${stop.id}`}
              checked={current.stops.includes(stop.id)}
              onChange={(event) => {
                const next = event.target.checked
                  ? [...current.stops, stop.id]
                  : current.stops.filter((id) => id !== stop.id);
                set({ stops: next });
              }}
            />
            <span>{copy(stop.labelKey)}</span>
          </label>
        ))}
      </fieldset>

      {hints.map((hint) => (
        <p className="facts__hint" data-hint={hint} key={hint}>
          {copy(hint)}
        </p>
      ))}

      <button type="button" className="facts__next" onClick={onNext}>
        {copy('action.continue')}
      </button>
    </section>
  );
}
```

CSS — a two-column row that collapses on a phone:

```css
.facts { display: grid; gap: 18px; max-width: 40rem; margin: 8vh auto 0;
  padding-inline: var(--ledger-gutter); font-family: var(--ledger-font-body); }
.facts__title { font-size: var(--ledger-text-lg); line-height: 1.15; color: var(--ledger-ink); }
.facts__row { display: grid; grid-template-columns: 1fr auto; gap: 16px; align-items: center;
  padding-block: 12px; border-bottom: 1px solid var(--ledger-hairline); }
.facts__label { color: var(--ledger-ink); }
.facts__select { min-width: 9rem; padding: 8px 10px; border-radius: var(--ledger-radius);
  border: 1px solid var(--ledger-hairline); background: var(--ledger-card); color: inherit;
  font: inherit; }
.facts__stops { display: grid; gap: 10px; border: 1px solid var(--ledger-hairline);
  border-radius: var(--ledger-radius); padding: 16px; }
.facts__stop { display: flex; gap: 10px; align-items: flex-start; }
.facts__hint { color: var(--ledger-ink-2); border-left: 2px solid var(--ledger-seal); padding-left: 12px; }
.facts__next { justify-self: start; padding: 12px 22px; border-radius: var(--ledger-radius); border: 0;
  background: var(--ledger-seal); color: var(--ledger-seal-ink); cursor: pointer; font: inherit; }
@media (max-width: 34rem) { .facts__row { grid-template-columns: 1fr; } }
```

- [ ] **Step 5: Wire it into the runner**

```tsx
          {view === 'facts' ? (
            <Facts
              facts={session.facts}
              onChange={(next) => void saveSession({ facts: next })}
              onNext={() => go(session.door === 'papers' ? 'documents' : 'questions')}
            />
          ) : null}
```

The facts screen does **not** compile anything. On the empty-handed path it hands over to the existing
`questions` scene, which already compiles when the required facts are in; on the papers path it goes to the
document loop.

**The home count must reach the engine, or it is decoration.** `src/ui/session/answers.ts:179` sets
`inputs.hpCount = answers.houseProperties`, and `houseProperties` is the 22-field form's own field. So the
count asked here would be a second, unused answer, and the two could disagree. When handing over to
`questions`, write the count into the answers so there is one number and one source:

```tsx
              onNext={() => {
                // One number, one source: the facts answer is the count the engine reads (§5.4).
                void saveSession({ answers: { ...session.answers, houseProperties: (session.facts ?? BASE).house } })
                  .then(() => go(session.door === 'papers' ? 'documents' : 'questions'));
              }}
```

**What the facts do not reach, and this batch does not fix.** `business`, `shares` and `carriedLoss` are
collected, stored and shown, but no engine input reads them: the business fact is what would send someone to
the business section (batch 3, §3.9), and the loss fact is what would let the form rule see a carried-forward
loss (E5, batch 6). Until then they are recorded answers that nothing consumes, and the commit message must not
claim the four facts decide the form. Two of them do — the home count reaches `hpCount`, and the ticked stops
reach nothing yet — and that is the honest state.

- [ ] **Step 6: Run the tests**

Run: `npx vitest run test/ui/scenes/facts test/ui/copy/gate.test.ts test/ui/theme/app-css.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```
git add src/ui/scenes/facts src/ui/scenes/_runner.tsx data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/theme/app.css test/ui/scenes/facts
git commit -m "feat(app): the four facts that decide the form, asked before the work"
```

---

### Task 7: One document at a time, and the broker reader it needs

**Files:**
- Create: `src/ui/session/documents.ts`
- Create: `test/ui/session/documents.test.ts`
- Modify: `src/core/orchestrator.ts` (`brokerRowsFromWorkbook` dispatches on the profile's shape, and a new
  `brokerReadFromWorkbook` keeps the charges)
- Create: `test/core/orchestrator.test.ts` (the mirrored test — folder law says a change in `src/core/` is
  tested in `test/core/`, and this function has never had one)
- Modify: `test/modules/parsers/broker.test.ts` (add only the two parser-level cases; the seventeen existing
  ones stay untouched)
- Create: `src/ui/scenes/documents/index.tsx`
- Create: `src/ui/scenes/documents/contract.ts`
- Create: `test/ui/scenes/documents/index.test.tsx`
- Modify: `src/ui/scenes/_runner.tsx`
- Modify: `data/ui/copy.en.json`
- Modify: `src/ui/theme/app.css`
- Modify: `test/ui/scenes/manifest.test.ts` (add `'documents'` to `NOT_A_STOP`)

**Interfaces:**
- Produces: `export const READERS: Record<DocumentKind, (file: FilingFile) => Promise<DocumentRead>>` — one
  reader per document, keyed by name. This is the only place a document kind becomes code
- Produces: `export async function readDocument(kind: DocumentKind, file: FilingFile): Promise<DocumentRead>`
  — a three-line lookup in `READERS`, with the same refusal shape for every kind
- Produces: `export type DocumentRead = { ok: true; slot: DocumentSlots[keyof DocumentSlots]; warnings: string[] } | { ok: false; code: string; reasons: string[] }`
  — **the slot is keyed off the record, not a hand-written union.** Batches 2 to 5 add `ais`, `26as` and
  `deductions`; a union listing three types would need editing three times and would fail to compile the first
  time somebody forgot. `DocumentSlots[keyof DocumentSlots]` picks up every new slot from the one place the
  record declares them.
- Produces: `export function nextDocument(state: SessionState): DocumentKind | null` — the first kind that is
  neither filled nor skipped, in `DOCUMENTS` order.
- Consumes: `DOCUMENTS`, `isSkipped`, `markSkipped`, `markDeferred`, `getSession`, the store.

**The broker fix is in `src/core/`, and this is the one file outside `src/ui/` this plan touches.** It is a
dispatch on the profile shape, which is four lines, and it is the whole of R9.

**And the honest limit.** After the reader call, all four real fixtures still refuse at the pipeline: two have
no dates, and two contain a loss-making sale that the v1 contract does not accept. This task therefore
**builds the reader and reports the refusal**; it does not promise a return for those files. Adding loss
support is a new plan, not a line in this one.

- [ ] **Step 1: Write the failing test for the broker fix**

Add to `test/core/orchestrator.test.ts`, a new file that mirrors the source it tests:

```ts
describe('the app reads a statement-shaped workbook through the statement reader', () => {
  it('reads the Upstox workbook end to end, with dates and ISIN', () => {
    const rows = brokerRowsFromWorkbook(fixtureWorkbook('upstox_pnl.xlsx'));
    expect(rows).toHaveLength(10);
    expect(rows.every((row) => row.isin !== undefined)).toBe(true);
    expect(rows.every((row) => row.buyDate !== undefined && row.sellDate !== undefined)).toBe(true);
  });

  it('reads the Angel One workbook, including the intraday rows that have no dates', () => {
    const rows = brokerRowsFromWorkbook(fixtureWorkbook('angel_pnl.xlsx'));
    expect(rows).toHaveLength(11);
    expect(rows.every((row) => row.isin !== undefined)).toBe(true);
    expect(rows.filter((row) => row.buyDate !== undefined)).toHaveLength(5);
  });

  it('still reads the flat profiles exactly as before', () => {
    expect(brokerRowsFromWorkbook(fixtureWorkbook('zerodha_pnl.xlsx'))).toHaveLength(12);
    expect(brokerRowsFromWorkbook(fixtureWorkbook('groww_pnl.xlsx'))).toHaveLength(10);
  });
});
```

with the import:

```ts
import { brokerRowsFromWorkbook } from '../../../src/core/orchestrator';
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/modules/parsers/broker.test.ts`
Expected: FAIL — `Profile upstox has no symbol column in this file.`

- [ ] **Step 3: Fix the dispatch**

In `src/core/orchestrator.ts`, replace `brokerRowsFromWorkbook`:

```ts
export function brokerRowsFromWorkbook(workbook: WorkBook): BrokerRow[] {
  const tables = tableFromWorkbook(workbook);
  const detected = detectFormat(tables.table);
  if (detected.bridge !== 'broker') {
    throw new PipelineError('manual_review_needed', [
      'broker workbook: the profile was not recognized - confirm the file format or enter the rows manually.',
    ]);
  }
  const profile = loadProfile(detected.profile_id);
  // A statement profile declares its columns per block, and its trades do not start at row one.
  // Reading it with the flat reader finds whatever block sits at the top and fails on the symbol
  // column; the statement reader walks the blocks the profile declares (R9).
  if (profile.shape === 'broker_statement') {
    return normalizeBrokerStatement({ tables: tables.tables }, profile).filter(
      (row): row is BrokerRow => 'symbol' in row,
    );
  }
  return normalizeBroker(tables.table, profile);
}

/**
 * The same read, keeping the period charges. `brokerRowsFromWorkbook` returns trades only because
 * `capitalGainsFromRows` would classify a charge row as a trade and refuse; this variant is for the
 * document loop, which stores the charges beside the rows instead of dropping them.
 */
export function brokerReadFromWorkbook(workbook: WorkBook): {
  rows: BrokerRow[];
  charges: StatementChargeRow[];
} {
  const tables = tableFromWorkbook(workbook);
  const detected = detectFormat(tables.table);
  if (detected.bridge !== 'broker') {
    throw new PipelineError('manual_review_needed', [
      'broker workbook: the profile was not recognized - confirm the file format or enter the rows manually.',
    ]);
  }
  const profile = loadProfile(detected.profile_id);
  if (profile.shape === 'broker_statement') {
    const all = normalizeBrokerStatement({ tables: tables.tables }, profile);
    return {
      rows: all.filter((row): row is BrokerRow => 'symbol' in row),
      charges: all.filter(
        (row): row is StatementChargeRow => 'kind' in row && row.kind === 'charge',
      ),
    };
  }
  return { rows: normalizeBroker(tables.table, profile), charges: [] };
}
```

with the imports:

```ts
import { normalizeBrokerStatement } from '../modules/parsers/brokerStatement';
import type { StatementChargeRow } from '../modules/parsers/brokerStatement';
```

**Why the charges are kept, and not dropped.** `brokerStatement.ts:6` says the charges block "books once
(period charges)", and `:244-250` refuses a missing charges block with *"dropping the period's charges would
lose money"*. For Upstox that is 8 lines and ₹179.57. A `filter` into a void would undo the reader's own safety
rule from the caller's side. The loop keeps them in the broker slot, and the receipt names them as a period
total, which is what they are.

- [ ] **Step 4: Run it and see the reader pass**

Run: `npx vitest run test/modules/parsers/broker.test.ts`
Expected: PASS, 20 tests.

- [ ] **Step 5: Write the failing test for the document loop**

`test/ui/session/documents.test.ts`:

```ts
// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { nextDocument, readDocument } from '../../../src/ui/session/documents';
import { markSkipped } from '../../../src/ui/session/record';
import { clearSession, emptySession } from '../../../src/ui/session/store';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../fixtures/broker');

const bytesOf = (path: string): ArrayBuffer => {
  const file = readFileSync(path);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};

afterEach(clearSession);

describe('nextDocument', () => {
  it('offers the first document when nothing is done', () => {
    expect(nextDocument(emptySession())).toBe('form16');
  });

  it('skips past a document that is filled', () => {
    const state = { ...emptySession(), documents: { form16: [{ name: 'a.pdf', figures: 3, summary: {} }] } };
    expect(nextDocument(state)).toBe('prefill');
  });

  it('skips past a document the person said they do not have', () => {
    expect(nextDocument(markSkipped(emptySession(), 'form16'))).toBe('prefill');
  });

  it('returns nothing when every document is done or skipped', () => {
    let state = emptySession();
    for (const kind of ['form16', 'prefill', 'broker'] as const) state = markSkipped(state, kind);
    expect(nextDocument(state)).toBeNull();
  });

  it('passes over a deferred document now, and offers it again next time', () => {
    const state = markDeferred(emptySession(), 'form16');
    expect(nextDocument(state)).toBe('prefill');
    expect(nextDocument(state, true)).toBe('form16');
  });
});

describe('readDocument', () => {
  it('reads a broker statement into rows, and reports what it read', async () => {
    const read = await readDocument('broker', {
      name: 'upstox_pnl.xlsx',
      bytes: bytesOf(join(FIXTURES, 'upstox_pnl.xlsx')),
    });

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect((read.slot as { rows: unknown[] }).rows).toHaveLength(10);
  });

  it('refuses a workbook it cannot place, with a sentence and not a throw', async () => {
    const read = await readDocument('broker', {
      name: 'notes.xlsx',
      bytes: new TextEncoder().encode('not a workbook').buffer as ArrayBuffer,
    });

    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.reasons[0]).toContain('notes.xlsx');
  });

  it('refuses a JSON file that is not valid JSON', async () => {
    const read = await readDocument('prefill', {
      name: 'prefill.json',
      bytes: new TextEncoder().encode('{oops').buffer as ArrayBuffer,
    });

    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.reasons[0]).toContain('prefill.json');
  });
});
```

- [ ] **Step 6: Run it and watch it fail**

Run: `npx vitest run test/ui/session/documents.test.ts`
Expected: FAIL — cannot find `documents.ts`.

- [ ] **Step 7: Implement `readDocument`**

`src/ui/session/documents.ts` — one function per kind, all returning the same result shape, so the screen has
one branch and one refusal path:

```ts
import { DOCUMENTS, isSkipped } from './record';
import type { BrokerSlot, DocumentKind, DocumentSlots, PrefillSlot } from './record';
import type { FilingFile } from './runFiling';
import type { SessionState } from './store';

export type DocumentRead =
  | { ok: true; slot: DocumentSlots[keyof DocumentSlots]; warnings: string[] }
  | { ok: false; code: string; reasons: string[] };

/**
 * The first document that still needs an answer, in the order the spec gives. Filled and skipped
 * documents are done; a deferred one is passed over for this pass and offered again next time, which
 * is what makes "not now" different from "I do not have this".
 */
export function nextDocument(state: SessionState, includeDeferred = false): DocumentKind | null {
  for (const kind of DOCUMENTS) {
    if (isSkipped(state, kind)) continue;
    if (!includeDeferred && state.confirmed.documentsDeferred.includes(kind)) continue;
    const slot = state.documents[kind as keyof DocumentSlots];
    if (slot !== undefined && (Array.isArray(slot) ? slot.length > 0 : true)) continue;
    return kind;
  }
  return null;
}

/**
 * One reader per document, keyed by the same ids the data file uses. Each is loaded lazily: xlsx and
 * pdf.js are the reason runFiling is already behind a dynamic import, and a static import here would
 * drag them back into the first paint of /app (D47).
 *
 * Batch 2 adds `ais`, batch 4 adds `26as`, batch 5 adds `deductions` — one entry each, and the
 * screen, the record and the data file need no change.
 */
export const READERS: Record<DocumentKind, (file: FilingFile) => Promise<DocumentRead>> = {
  form16: async (file) => {
    const { parseForm16 } = await import('../../modules/parsers/form16');
    const summary = await parseForm16(file.bytes);
    // Count the fields the certificate actually carries, not the shape's own keys: a blank PDF
    // would otherwise report the same number as a complete one (§6.2's "read 14 figures").
    const present = Object.values(summary).filter((v) => v !== undefined && v !== null);
    return { ok: true, slot: { name: file.name, figures: present.length, summary }, warnings: [] };
  },

  prefill: async (file) => {
    const raw = JSON.parse(new TextDecoder().decode(file.bytes));
    const { mapPrefill } = await import('../../modules/parsers/prefill');
    const mapped = mapPrefill(raw);
    return {
      ok: true,
      slot: {
        name: file.name,
        raw,
        mapped: mapped.mapped,
        fragments: mapped.fragments,
        warnings: mapped.errors,
      },
      warnings: mapped.errors,
    };
  },

  broker: async (file) => {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(new Uint8Array(file.bytes), { type: 'array' });
    const { brokerReadFromWorkbook } = await import('../../core/orchestrator');
    const read = brokerReadFromWorkbook(workbook);
    return {
      ok: true,
      slot: { name: file.name, rows: read.rows, charges: read.charges, warnings: [] },
      warnings: [],
    };
  },
};

/** The one place a refusal is shaped, so every document fails the same way (§6.2). */
export async function readDocument(kind: DocumentKind, file: FilingFile): Promise<DocumentRead> {
  try {
    return await READERS[kind](file);
  } catch (error) {
    return {
      ok: false,
      code: 'unreadable_document',
      reasons: [`${file.name}: ${(error as Error).message}`],
    };
  }
}
```

The dynamic imports keep `xlsx` and `pdf.js` out of the first paint, which is the reason `runFiling` is
already behind a lazy import. Check the real export names before writing this — `parseForm16` and `mapPrefill`
are the names the orchestrator imports, and a renamed export must be followed here rather than guessed.

- [ ] **Step 8: Run it**

Run: `npx vitest run test/ui/session/documents.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 9: Write the failing test for the document screen**

`test/ui/scenes/documents/index.test.tsx` — the screen offers one document, three actions, and a receipt:

```tsx
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Documents } from '../../../../src/ui/scenes/documents';

afterEach(cleanup);

describe('documents — one at a time', () => {
  it('shows one document and names it', () => {
    render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );
    expect(screen.getAllByRole('heading').length).toBe(1);
    expect(screen.getByLabelText(/choose file/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /i don't have this/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /skip/i })).toBeTruthy();
  });

  it('reports what was read and offers the next document', async () => {
    const read = vi.fn(async () => ({
      ok: true as const,
      slot: { name: 'form16.pdf', figures: 14, summary: {} },
      warnings: [],
    }));
    render(
      <Documents kind="form16" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'form16.pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByText(/14 figures/i)).toBeTruthy();
  });

  it('shows the refusal sentence and keeps the other two actions', async () => {
    const read = vi.fn(async () => ({
      ok: false as const,
      code: 'unreadable_document',
      reasons: ['form16.pdf: this is not a PDF we can read.'],
    }));
    render(
      <Documents kind="form16" read={read} onStored={vi.fn()} onSkip={vi.fn()} onDone={vi.fn()} />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'form16.pdf', { type: 'application/pdf' })] },
    });

    expect(await screen.findByText(/not a pdf we can read/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /skip/i })).toBeTruthy();
  });

  it('tells skip apart from "I don\'t have this"', () => {
    const onSkip = vi.fn();
    render(
      <Documents kind="form16" read={vi.fn()} onStored={vi.fn()} onSkip={onSkip} onDone={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /i don't have this/i }));
    expect(onSkip).toHaveBeenCalledWith('absent');

    fireEvent.click(screen.getByRole('button', { name: /^skip$/i }));
    expect(onSkip).toHaveBeenCalledWith('later');
  });
});
```

- [ ] **Step 10: Implement the screen**

`contract.ts`:

```ts
import type { DocumentKind } from '../../session/record';
import type { DocumentRead } from '../../session/documents';
import type { FilingFile } from '../../session/runFiling';

export interface DocumentsProps {
  kind: DocumentKind;
  /** Injected in tests; the scene imports the real reader lazily. */
  read: (kind: DocumentKind, file: FilingFile) => Promise<DocumentRead>;
  onStored: (slot: unknown) => void;
  onSkip: (how: 'absent' | 'later') => void;
  onDone: () => void;
}
```

`index.tsx` keeps a local `receipt` state and nothing else; the slot goes to the store through `onStored`:

```tsx
import { useState } from 'react';
import { copy } from '../../session/copy';
import type { DocumentRead } from '../../session/documents';
import { DOCUMENTS } from '../../session/record';
import type { FilingFile } from '../../session/runFiling';
import type { DocumentsProps } from './contract';

async function readFiles(file: File): Promise<FilingFile> {
  return { name: file.name, bytes: await file.arrayBuffer() };
}

export function Documents({ kind, read, onStored, onSkip, onDone }: DocumentsProps) {
  const [receipt, setReceipt] = useState<DocumentRead | null>(null);
  const [busy, setBusy] = useState(false);
  // The screen is told which document it is showing, and reads its words and its file filter from
  // the data entry. It knows nothing about what a Form 16 or a broker file is.
  const spec = DOCUMENTS.find((doc) => doc.id === kind);
  if (spec === undefined) throw new Error('no document spec for ' + kind);

  async function take(file: File): Promise<void> {
    setBusy(true);
    setReceipt(await read(kind, await readFiles(file)));
    setBusy(false);
  }

  const stored = receipt?.ok === true;

  return (
    <section className="document" data-document={kind}>
      <h1 className="document__title">{copy(spec.titleKey)}</h1>
      <p className="document__help">{copy(spec.helpKey)}</p>

      <label className="document__zone" data-busy={busy ? 'yes' : 'no'}>
        <span className="document__browse">{copy('action.chooseFile')}</span>
        <input
          type="file"
          className="document__input"
          accept={spec.accept.join(',')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void take(file);
          }}
        />
      </label>

      {receipt === null ? null : receipt.ok ? (
        <div className="document__receipt" data-receipt="yes">
          <p className="document__read">
            {copy('documents.read', { count: (receipt.slot as { figures?: number }).figures ?? 0 })}
          </p>
          <button
            type="button"
            className="document__forward"
            onClick={() => {
              onStored(receipt.slot);
              onDone();
            }}
          >
            {copy('action.continue')}
          </button>
        </div>
      ) : (
        <div className="document__refusal" data-receipt="no">
          {receipt.reasons.map((reason) => (
            <p key={reason} className="document__reason">
              {reason}
            </p>
          ))}
        </div>
      )}

      <div className="document__actions">
        <button type="button" className="document__quiet" onClick={() => onSkip('absent')}>
          {copy('documents.absent')}
        </button>
        <button type="button" className="document__quiet" onClick={() => onSkip('later')}>
          {copy('documents.skip')}
        </button>
      </div>

      {stored ? null : (
        <button type="button" className="document__quiet" onClick={onDone}>
          {copy('documents.next')}
        </button>
      )}
    </section>
  );
}
```

The refusal reasons come from the reader and are already sentences; they are shown verbatim, which is the
"no silent anything" rule and avoids a second copy of the same message.

New copy keys: `documents.form16.title`, `documents.form16.help`, `documents.prefill.title`,
`documents.prefill.help`, `documents.broker.title`, `documents.broker.help`, `documents.read`,
`documents.absent`, `documents.skip`, `documents.next`, `action.chooseFile`. Run `npm run copy:types`.

CSS: thirteen classes, all of which must have a rule or `app-css.test.ts` stops the commit —
`document`, `document__title`, `document__help`, `document__zone`, `document__browse`,
`document__input`, `document__receipt`, `document__read`, `document__forward`, `document__refusal`,
`document__reason`, `document__actions`, `document__quiet`. Three of them are a straight clone of an
existing block, renamed: `document__zone` from `.drop-hero__zone` (the dashed drop target),
`document__input` from `.drop-hero__input` (visually hidden, still focusable), and `document__browse` from
`.drop-hero__browse` (the visible label). Write those three by copying the declaration blocks, then add the
other ten using the theme tokens — `--ledger-ink`, `--ledger-ink-2`, `--ledger-hairline`,
`--ledger-card`, `--ledger-seal`, `--ledger-seal-ink`, `--ledger-gutter`, `--ledger-radius`,
`--ledger-font-body`. No literal colour: the gate reads this file for hex.

- [ ] **Step 11: Wire it into the runner**

```tsx
          {view === 'documents' ? (() => {
            const kind = nextDocument(session);
            if (kind === null) {
              // Nothing left to ask for: go and type the figures.
              return null;
            }
            return (
              <Documents
                kind={kind}
                read={(k, file) => readDocument(k, file)}
                onStored={(slot) => {
                  // Form 16 and broker files accumulate (several employers, several brokers). A
                  // prefill is one file, so it replaces rather than grows: an array there would be
                  // stored under a type that says it is a single object.
                  const documents =
                    kind === 'prefill'
                      ? { ...session.documents, prefill: slot }
                      : {
                          ...session.documents,
                          [kind]: [...((session.documents[kind] as unknown[]) ?? []), slot],
                        };
                  void saveSession({ documents });
                }}
                onSkip={(how) => {
                  // "I don't have this" is an answer and is remembered. "Not now" is not an
                  // answer, so it is remembered separately and only for this pass — otherwise the
                  // two are indistinguishable on a return visit.
                  const next =
                    how === 'absent' ? markSkipped(session, kind) : markDeferred(session, kind);
                  void saveSession({ confirmed: next.confirmed }).then(() => {
                    go(nextDocument(next) === null ? 'questions' : 'documents');
                  });
                }}
                onDone={() => go(nextDocument(getSession()) === null ? 'questions' : 'documents')}
              />
            );
          })() : null}
```

When every document is done, the loop hands over to `questions`. That is the honest join for this batch: the
twelve section screens are batch 3, and the existing form is the only way to type figures today.

- [ ] **Step 12: Prove the restore opens the list, not a receipt**

Add to `test/ui/scenes/runner.test.tsx`, now that the screen exists:

```tsx
it('restores a document screen to the list, never to a receipt', async () => {
  await saveSession({ door: 'papers', screen: 'documents' });
  const { container } = render(<Runner run={vi.fn()} />);

  await waitFor(() =>
    expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('documents'),
  );
  // The screen really is the document screen, and nothing claims to have read a file.
  expect(container.querySelector('.document')).toBeTruthy();
  expect(container.querySelector('[data-receipt]')).toBeNull();
});
```

- [ ] **Step 13: Run the tests**

Run: `npx vitest run test/ui/session/documents.test.ts test/ui/scenes/documents test/ui/scenes/runner.test.tsx test/modules/parsers/broker.test.ts test/ui/copy/gate.test.ts test/ui/theme/app-css.test.ts`
Expected: PASS.

- [ ] **Step 14: Commit**

```
git add src/core/orchestrator.ts src/ui/session/documents.ts src/ui/session/record.ts src/ui/scenes/documents src/ui/scenes/_runner.tsx data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/theme/app.css test/core/orchestrator.test.ts test/modules/parsers/broker.test.ts test/ui/session/documents.test.ts test/ui/scenes/documents test/ui/scenes/runner.test.tsx test/ui/scenes/manifest.test.ts
git commit -m "feat(app): one document at a time, and the statement reader the app never called"
```

**Founder check before moving on:** drop `upstox_pnl.xlsx` and `zerodha_pnl.xlsx` into `/app`. The first must
be read (ten trades) and the second must refuse with the missing-dates sentence. Both are correct behaviour;
neither is a return.

---

### Task 8: The sentence that names the form

**Files:**
- Create: `src/ui/scenes/verdict/index.tsx`
- Create: `src/ui/scenes/verdict/contract.ts`
- Create: `test/ui/scenes/verdict/index.test.tsx`
- Modify: `src/ui/scenes/review/index.tsx` (render the sentence above the chapters)
- Modify: `src/ui/scenes/review/contract.ts` (`reasons?: string[]`, optional)
- Modify: `test/ui/scenes/review/index.test.tsx` (one case for the sentence, or none if the prop is optional)
- Modify: `src/ui/scenes/_runner.tsx` (pass the form's own reasons)
- Modify: `data/ui/copy.en.json`
- Modify: `src/ui/theme/app.css`
- Modify: `test/ui/scenes/manifest.test.ts` (add `'verdict'` to `NOT_A_STOP`)

**Interfaces:**
- Produces: `export function verdictLine(form: FormKey): string` — the one sentence.
- Produces: `export function whyKeys(form: FormKey): CopyKey[]` — the reasons, as copy keys.
- Consumes: `PipelineResult` and the form the engine chose.

**Why this is here and not a screen of its own.** The spec's §2.4 correction: the form is only known after the
first compile, because `selectForm` reads the taxable total. So the sentence cannot live on the entry flow. It
belongs where the result first appears — the review screen — and it is repeated after every re-run because
that screen is re-rendered from the result.

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Verdict, verdictLine } from '../../../../src/ui/scenes/verdict';

afterEach(cleanup);

describe('verdictLine', () => {
  it('names the form the engine chose, in one sentence', () => {
    expect(verdictLine('ITR-1')).toMatch(/ITR-1/);
    expect(verdictLine('ITR-3')).toMatch(/ITR-3/);
  });
});

describe('verdict', () => {
  it('shows the sentence and offers the reasons', () => {
    render(<Verdict form="ITR-2" reasons={['salary above 50 lakh']} />);
    expect(screen.getByText(/ITR-2/)).toBeTruthy();
    expect(screen.getByText(/why this form/i)).toBeTruthy();
  });

  it('says nothing it cannot back with a reason', () => {
    render(<Verdict form="ITR-2" reasons={[]} />);
    expect(screen.queryByText(/why this form/i)).toBeNull();
  });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run test/ui/scenes/verdict/index.test.tsx`
Expected: FAIL — cannot find the module.

- [ ] **Step 3: Add the copy and implement**

```json
  "verdict.line": "You are filing {form}.",
  "verdict.why": "Why this form?",
  "verdict.whyNone": "The engine recorded no reasons for this form."
```

```tsx
import { useState } from 'react';
import { copy } from '../../session/copy';
import type { FormKey } from '../_contract';

export function verdictLine(form: FormKey): string {
  return copy('verdict.line', { form });
}

export interface VerdictProps {
  form: FormKey;
  /** The engine's own reasons, verbatim. An empty list means it recorded none. */
  reasons: string[];
}

export function Verdict({ form, reasons }: VerdictProps) {
  const [open, setOpen] = useState(false);
  return (
    <section className="verdict">
      <p className="verdict__line">{verdictLine(form)}</p>
      {reasons.length === 0 ? (
        <p className="verdict__none">{copy('verdict.whyNone')}</p>
      ) : (
        <>
          <button type="button" className="verdict__why" onClick={() => setOpen(!open)}>
            {copy('verdict.why')}
          </button>
          {open ? (
            <ul className="verdict__reasons">
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
```

The reasons are the engine's strings, shown as the engine wrote them. They are not copy keys, and that is
deliberate: rewriting them in the deck would let the screen and the engine disagree, which is the failure the
review screen exists to prevent.

- [ ] **Step 4: Render it on the review screen and run the tests**

In `review/index.tsx`, above the chapters:

```tsx
<Verdict form={form} reasons={reasons} />
```

`Review`'s props gain `reasons?: string[]`, **optional with a `[]` default**, so the nine existing tests that
render `<Review form chapters onEdit />` keep compiling. Make it optional; do not make it required and go and
edit nine tests to pass `reasons={[]}`.

The runner fills it from the **form side**, not from `recommended`:

```tsx
<Review
  form={form}
  reasons={session.result?.forms[regime].reasons ?? []}
  chapters={ledger.chapters}
  onEdit={() => go('questions')}
/>
```

`PipelineResult.recommended` carries `{ regime, reasonCode }` — a code for the *regime* choice, not for the
form. `RegimeSide.reasons` is a `string[]` of plain sentences recorded by `selectForm`: measured, an ITR-2 with
a 112A gain gives `['any 111A STCG']` and a plain salary gives `['no disqualifiers']`. That is exactly what
`Verdict` renders. `reasonKey()` is the wrong tool and this plan's earlier suggestion to use it was wrong:
it maps three regime codes and returns `CopyKey | null`.

Run: `npx vitest run test/ui/scenes/verdict test/ui/scenes/review`
Expected: PASS.

- [ ] **Step 5: Commit**

```
git add src/ui/scenes/verdict src/ui/scenes/review data/ui/copy.en.json src/ui/session/copy.types.ts src/ui/theme/app.css test/ui/scenes/verdict
git commit -m "feat(app): the person is told which return they are filing, once it is known"
```

---

## What this plan does not close

Recorded here so nothing reads as finished that is not.

| Item | Why it is still open |
|---|---|
| **R10** — Zerodha and Groww carry no ISIN and no purchase date | Their P&L sheets have neither column. The screen asks for the capital-gains report, which this plan does not add; that is §3.5, batch 3 |
| **R11 / D1** — ITR-2 needs an ISIN | The name-to-code table does not exist and its source is not researched. Never asked of the person |
| **A capital loss on any share sale** | `capitalGainsFromRows` refuses a negative net. Every real fixture except one has one. This needs its own plan and a founder decision, because supporting it changes what the file can claim |
| **Any broker file becoming a return** | Only a loss-free, fully-dated row set compiles today. The measured proof is in `Current evidence` |
| **The twelve section screens** | Batch 3. `questions` remains the only way to type figures, and it stays reachable |
| **The AIS, 26AS and 80C/80D documents** | Batches 2, 4, 5. `DOCUMENTS` lists three kinds and grows one batch at a time |
| **The review chapters** | Batch 7. The review screen still shows only the taxes chapter |
| **The file screen's honest sentence** | Batch 6, because it needs a list of checks that does not exist yet |
| **The business, shares and carried-loss facts** | Stored and shown, but no engine input reads them. Business needs the section screen (batch 3); a carried-forward loss needs the form-rule fix (E5, batch 6). Only the home count reaches `hpCount` in this batch |
| **The seven refusal boxes** | All seven are asked and stored; only the home count and the two hints act. Wiring a ticked box to a refusal needs the §6.1 sentences to become copy keys, which is a batch 3 job because that is where the refusals first have a screen to live on |
| **A broker file with any loss-making sale** | Refused by `capitalGainsFromRows`, and three of the four real fixtures contain one. Needs its own plan |
| **The period charges reaching the return** | Kept in the record and named on the receipt, but not yet deducted anywhere: `BrokerRow` has no charge field and `Fragments` has no broker-charges slot. Storing them is the honest interim; using them is a core change |
| **The document count on the resume screen** | Arrives in Task 4, once `documents` exists. Task 3 counts answers only, and says so |

## Before the first commit

Confirm the branch is clean and the suite is green, so a failure in any task is the task's own:

```
git status --short
npx vitest run
npx tsc --noEmit
```

Expected: `git status` shows only this plan file as untracked; 1120 passed; `tsc` silent.
