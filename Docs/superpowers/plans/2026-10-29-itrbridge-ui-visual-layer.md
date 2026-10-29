# UI Visual Layer Implementation Plan (The Ledger, phase A)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `/app` render the approved Ledger design, mount the three components that were built but never wired, and add the visual gate the 2026-10-28 plan lacked.

**Architecture:** One global `src/ui/theme/app.css` fills the class hooks the scenes and components already carry. No JSX rewrite: the only markup changes are a fixed-height track for the regime bars and the runner header that mounts the Dynamic Island and theme toggle. Ledger rows gain the existing `side.explain` refs so the why-receipt renders on the rows it can explain honestly. Playwright baseline screenshots and a class-coverage unit test make "unstyled" a red build.

**Tech Stack:** Astro 5 · React 18 · existing `ledger.css` tokens · Vitest + jsdom · Playwright (already installed) · no new dependency.

**Spec:** `Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md` (§2 pillars, §3 art direction, §4 motion, §5 IA and chrome, §8 why contract, §10 accessibility, §11 testing). This plan implements the visual layer that spec §3 and §5 require; it does not change the product design.

**Scope:** Phase A is the **static visual layer of `/app`**: layout, colour, typography, cards, forms, states, the persistent chrome, the why-receipt, and the visual gate. Out of scope, each named in Task 0:

- The landing cinematic trailer (six pinned scroll scenes, §5) — a separate plan; it is scroll choreography, not CSS.
- The §4 motion charter on `/app` (island breathing, figure write-in, seal press, odometer, causal pulses) — phase B; phase A only respects reduced motion and uses colour/opacity transitions.
- The ledger's salary/deductions chapters — they need per-form path readers, not styling.

"Phase A" is therefore honest: the app will look designed and be usable, but it is not yet the fully alive product the spec describes.

---

## Current evidence (why this plan exists)

Measured on `HEAD 86916a8`:

- 153 distinct class names are used in `src/ui/**/*.tsx`; 124 have no CSS rule.
- The 29 styled classes are all `landing__*`; `ledger.css` adds only `.ledger-figure` for the app.
- `DynamicIsland`, `ThemeToggle`, `WhyReceipt` and `WhyDrawer` are built and unit-tested, but not mounted anywhere in the product (no `.dynamic-island`, `.theme-toggle`, `.why-receipt` in the live `/app` DOM).
- `regime__bar` carries `data-height` but no CSS turns it into a height.
- The old gates are green: 1030 Vitest cases, `tsc` clean, `astro build` clean, Playwright 5 passed + 1 skip. None of them asserts a computed style or a screenshot.

## Global Constraints

- **Tokens only.** Colours come from `ledger.css` (`--ledger-bg`, `--ledger-card`, `--ledger-ink`, `--ledger-ink-2`, `--ledger-hairline`, `--ledger-seal`, `--ledger-seal-ink`, `--ledger-gold`). No new palette, no hard-coded hex in `app.css` except `transparent` and `color-mix()` over a token. Dark theme works by the existing `[data-theme='dark']` block.
- **No new dependency.** Tailwind stays unused; using it would rewrite every `className`, which this plan forbids.
- **Folder law.** CSS only in `src/ui/theme/`; tests mirror `src/` under `test/`. The pages stay thin shells.
- **Copy never lives in code.** CSS carries no user-facing text. Task 2 adds one copy key (`island.ay`) because the spec's persistent chrome names the assessment year; Task 5 edits the `tdsCredit` why-prose because the current sentence claims an employer deducted the whole credit.
- **Money stays integer paise.** No formatter or VM money change.
- **Motion law.** Transform/opacity transitions only, and `prefers-reduced-motion` (plus the existing `data-motion='reduced'`) disables them. No blurred glass, no gradient glow, no 3D. The §4 charter's ambient/responsive/causal layer is phase B, not claimed here.
- **No silent hiding.** `display:none` / `clip` is allowed only for the native file input; warnings, reasons, errors and sources are always visible. A visually hidden input stays focusable and keeps its label.
- **No core change.** This plan reads the existing `RegimeSide.explain?: ExplanationRef[]`; it does not touch `src/modules|sections|forms|core`. The only why-data edits are in `data/ui/why/core.en.json`.
- **Every commit lands green.** Run, in order, one command per line: `npm run copy:types`, `npx vitest run`, `npx tsc --noEmit`, `npx astro build`. This shell is PowerShell 5.1: `&&` is a parse error, so never chain them.
- **`/` under 400 KB.** Import `app.css` from `src/pages/app.astro`, never from the shared `_layout.astro`, so the landing does not ship it. The four layout tokens added to `ledger.css` add a few hundred bytes to `/`; the budget stays under the 400 KB cap.
- **Accessibility.** Every input is inside its `<label>`; `:focus-visible` is global; the file input keeps a `:focus-within` ring on its dropzone; contrast is AA in both themes.

## Review Focus

1. **A class that renders with no rule** — the original failure. Task 1 ships the scanner; Task 6 asserts zero missing classes across every scene and component.
2. **The questions form on a 390 px phone** — labels and inputs must stack, remain readable, and the build button stays reachable. Task 4 sets the grid; Task 6 screenshots mobile.
3. **Dark theme with a hard-coded colour** — any literal hex in `app.css` breaks the theme. Task 1 tokens + Task 6 dark screenshot.
4. **A why-receipt that lies** — two real cases. (a) `taxes.taxAndInterest` includes 234-I/fees, but `explainSide` has no interest ref, so Task 5 gives that row the `fee234i_unaudited` **flag line only**, no fake why. (b) `taxes.tds` is the aggregate `salaryTds + otherTds` (`src/core/summaries.ts:441-473`), so the current "Your employer deducted" write-up is false for bank/other TDS; Task 5 makes the prose source-neutral and records the aggregate-source precision as a core follow-up.
5. **Chrome disappearing on the error or reload path** — the header must render the theme toggle on every view, and the island whenever a result exists. Task 2 tests the no-result and stored-result cases.

---

### Task 0: Commit the plan and record the gap in the law

**Files:**
- Create: `Docs/superpowers/plans/2026-10-29-itrbridge-ui-visual-layer.md` (this file)
- Modify: `Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md` (§11 and §12)
- Modify: `Docs/ITRBridge-deferred.md` (the "open and not a D-number" block)
- Modify: `AGENTS.md` (Current status)

**Interfaces:**
- Produces: the approved law the later tasks execute against; no code.

- [ ] **Step 1: Amend the spec.** In §12 "recorded amendments", add:

  > 13. The visual layer (`src/ui/theme/app.css`) is part of §3 and was omitted from the 2026-10-28 implementation plan. The 2026-10-29 plan implements the static layer for `/app`. The landing trailer (six pinned scroll scenes, §5) and the §4 motion charter on `/app` remain a separate phase B build. The ledger's salary/deductions chapters need per-form readers, not styling, and are not part of either phase.

  In §11 "Testing strategy", append:

  > The visual layer is gated by a class-coverage unit test (every class used in `src/ui/scenes|components` has a selector in `src/ui/theme/*.css`) and Playwright baseline screenshots for `/app` (drop, questions at 390 px, dark). A passing suite without these is not evidence that the UI is styled.

- [ ] **Step 2: Record the open gap.** In `Docs/ITRBridge-deferred.md`, under the "open and not a D-number" block, add: "`/app` has no visual layer: 124 used classes have no rule, and the island, theme toggle and why-receipt are unmounted. 2026-10-29 plan in progress." Also record these as still open, not silently closed by the visual plan: the landing trailer, the §4 app motion charter, the final "CBDT SCHEMA · VALID · AY 2026-27" validation stamp (§3.3), the salary/deductions ledger chapters, the tax-and-interest why (needs a core interest-inclusive ref), the why-drawer escalation (no attached ref has more than four inputs), and the aggregate-TDS source precision. Task 6 updates the first line to landed and leaves the rest open.

- [ ] **Step 3: Correct the status.** In `AGENTS.md` Current status, state that the UI is a functional scaffold whose static visual layer is being implemented by the 2026-10-29 plan, that `/app` is unstyled until it lands, and that motion + the landing trailer are phase B.

- [ ] **Step 4: Commit.**

```bash
git add Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md Docs/ITRBridge-deferred.md AGENTS.md Docs/superpowers/plans/2026-10-29-itrbridge-ui-visual-layer.md
git commit -m "docs(ui): record the missing visual layer and its plan"
```

### Task 1: `app.css` foundation, shell, chrome, and the class-coverage gate

**Files:**
- Create: `src/ui/theme/app.css`
- Modify: `src/ui/theme/ledger.css` (layout tokens only)
- Modify: `src/pages/app.astro` (import `app.css`; the shared layout keeps only `ledger.css`)
- Modify: `src/ui/scenes/_landing.tsx` (remove the unused `landing__price-rule` class)
- Create: `test/ui/theme/css-scan.ts` (pure scanners)
- Test: `test/ui/theme/app-css.test.ts`

**Interfaces:**
- Produces:
  - `classesIn(text: string): string[]` — literal `className="a b"` tokens plus the static part of ``className={`a b`}``; deduped, in source order.
  - `selectorsIn(css: string): Set<string>` — `.class` names in real selector positions; strips comments, quoted strings and `url(...)` first so `.woff2` and `.org` are never counted.
  - `usedClasses(files: string[]): string[]` — reads the files and calls `classesIn`.
  - `styledClasses(): Set<string>` — the union of `ledger.css`, `app.css` and `landing.css`.
  - `missingClasses(files: string[]): string[]` — used minus styled, sorted.
  - `walk(dir: string, extension = '.tsx'): string[]` — recursive file list.
- CSS tokens added to `ledger.css`:
  - `--ledger-max: 72rem`
  - `--ledger-gutter: clamp(1rem, 4vw, 3rem)`
  - `--ledger-radius: 2px`
  - `--ledger-shadow-paper: 0 1px 0 var(--ledger-hairline), 0 24px 48px -36px var(--ledger-ink)`

- [ ] **Step 1: Write the failing test.** `test/ui/theme/app-css.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classesIn, missingClasses, selectorsIn } from './css-scan';

const ROOT = process.cwd();
const file = (path: string) => join(ROOT, path);

describe('class-coverage scanner', () => {
  it('reads every class in a className literal', () => {
    expect(classesIn('<div className="a b" /><p className="c" />')).toEqual(['a', 'b', 'c']);
  });

  it('reads the static part of a template literal and ignores expressions', () => {
    expect(classesIn('<div className={`a ${x} b`} />')).toEqual(['a', 'b']);
  });

  it('reads selectors, including state variants, but not font URLs', () => {
    const css =
      "@font-face { src: url('/fonts/x.woff2') } .a { color: red } .b[data-x='1'] { color: blue }";
    expect([...selectorsIn(css)]).toEqual(['a', 'b']);
  });
});

describe('the app stylesheet covers what the app renders', () => {
  it('is imported by the app page, not the shared layout', () => {
    const app = readFileSync(file('src/pages/app.astro'), 'utf8');
    const layout = readFileSync(file('src/pages/_layout.astro'), 'utf8');
    expect(app).toContain("import '../ui/theme/app.css';");
    expect(layout).not.toContain('app.css');
  });

  it('styles the shell and the chrome', () => {
    const files = [
      'src/ui/scenes/_runner.tsx',
      'src/ui/components/JourneyLine/index.tsx',
      'src/ui/components/DynamicIsland/index.tsx',
      'src/ui/components/ThemeToggle/index.tsx',
    ].map(file);
    expect(missingClasses(files)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and watch it fail.**

Run: `npx vitest run test/ui/theme/app-css.test.ts`
Expected: FAIL at import resolution — the `css-scan` module and `app.css` do not exist yet.

- [ ] **Step 3: Implement.** Write the scanner exactly as the Interfaces block names it; `styledClasses` skips a stylesheet that does not exist so the test fails on a missing class rather than a missing file. Add the four tokens to `ledger.css`. Create `app.css` with:
  - `.spine` — `min-height: 100vh; display: flex; flex-direction: column; max-width: var(--ledger-max); margin-inline: auto; padding: 1rem var(--ledger-gutter) 4rem; position: relative;`
  - `.spine::before` — the paper grain, `content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 0; opacity: .04; background-image: url("data:image/svg+xml,...")` using the same noise SVG as `landing.css:42`; `.spine > * { position: relative; z-index: 1; }` so the grain never sits over content.
  - `.spine__chrome` — sticky top bar, `background: var(--ledger-bg); border-bottom: 1px solid var(--ledger-hairline); z-index: 10;`
  - `.spine__scene` — `flex: 1; padding-block: clamp(1.5rem, 4vh, 3rem);`
  - `.spine__forward` — top hairline, `display: flex; justify-content: flex-end; padding-block: 1.5rem 0;`
  - `.spine__continue` — seal-green text button (`background: var(--ledger-seal); color: var(--ledger-seal-ink); padding: .7rem 1.2rem; border: 0; border-radius: var(--ledger-radius); font: inherit; cursor: pointer;`).
  - `.spine__lost` — gold-dashed notice (`border: 1px dashed var(--ledger-gold); padding: .8rem 1rem; margin-block: 1rem;`).
  - `.journey-line` — `list-style: none; display: flex; gap: 0; overflow-x: auto; padding: 0 0 .6rem; margin: 0;` with `.journey-line__stop` as a nowrap mono `xs` stop carrying a dot via `::before` and a connector via `::after`; `[data-state='done']` and `[data-state='current']` use `var(--ledger-seal)`, `[data-state='todo']` uses `var(--ledger-ink-2)`, and `current` gets a seal underline.
  - `.theme-toggle` — small bordered text button, mono `xs`, uppercase, `background: transparent`, `color: var(--ledger-ink-2)`; hover ink.
  - `.dynamic-island` — centered card (`background: var(--ledger-card); border: 1px solid var(--ledger-hairline); border-radius: 999px; padding: .45rem .9rem; display: flex; align-items: baseline; gap: .6rem; box-shadow: var(--ledger-shadow-paper);`), figure in mono, badge gold, note `xs` secondary.
  - Import `app.css` in `app.astro` (the page already imports `Base`; add the CSS import after it, not in `_layout.astro`), and remove `className="landing__price-rule"` from `_landing.tsx` (the `<li>` keeps its key only).
  - A guard test in this task: a dynamic `className={...}` form (no static literal) is allowed only in `src/ui/components/MoneyFig/index.tsx`; template literals are allowed because `classesIn` reads their static parts. This keeps a future dynamic class from bypassing the gate silently.

- [ ] **Step 4: Run the test and the gate.** Run one command per line:

```
npx vitest run test/ui/theme/app-css.test.ts
npx tsc --noEmit
npx astro build
```

Expected: PASS; build clean.

- [ ] **Step 5: Commit.**

```bash
git add src/ui/theme/app.css src/ui/theme/ledger.css src/pages/app.astro src/ui/scenes/_landing.tsx test/ui/theme/css-scan.ts test/ui/theme/app-css.test.ts
git commit -m "feat(ui): app stylesheet foundation, shell and chrome"
```

### Task 2: Mount the Dynamic Island and the theme toggle

**Files:**
- Modify: `src/ui/scenes/_runner.tsx`
- Modify: `src/ui/theme/app.css` (`.spine__topbar`, `.spine__name`)
- Modify: `src/ui/components/{DynamicIsland/index.tsx,JourneyLine/index.tsx,SealButton/index.tsx}` (AY label; journey text equivalent; seal ARIA)
- Modify: `data/ui/copy.en.json` (one new key, `island.ay`)
- Modify: `test/ui/theme/app-css.test.ts` (the shell case now also sees `.spine__topbar`/`.spine__name`)
- Test: `test/ui/scenes/runner.test.tsx`, `test/ui/components/chrome.test.tsx`

**Interfaces:**
- Consumes: `toIslandVM(result, regime)` (`src/ui/session/vm.ts`), `DynamicIsland({ regime, taxPaise })`, `ThemeToggle()`, `copy('island.ay')`.
- Produces: the runner header:
  - `.spine__topbar` — `display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 1rem; padding-block: .75rem;`
  - `.spine__name` — Fraunces `1.15rem`, left; the island is the middle cell; the toggle is `justify-self: end`.
- Produces: `DynamicIsland` renders the assessment year from `copy('island.ay')` as a small label; `JourneyLine` gets `aria-label={`${copy('runner.journey')} — ${currentIndex + 1} / ${stops.length}`}`; `SealButton` gets `aria-pressed={sealed}`.

- [ ] **Step 1: Write the failing tests.** In `test/ui/scenes/runner.test.tsx`, add `formatRupees` to the imports and these cases; also extend the existing `afterEach` so the theme does not leak between tests:

```ts
afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.removeAttribute('data-theme');
  window.localStorage.clear();
  await clearSession();
});

it('mounts the island with the chosen side’s estimate once a return exists', async () => {
  await saveSession({ door: 'papers', result: real, chosenRegime: 'old' });
  const { container } = render(<Runner run={vi.fn()} />);

  const island = container.querySelector('.dynamic-island');
  expect(island?.getAttribute('data-regime')).toBe('old');
  expect(island?.textContent).toContain(formatRupees(real.forms.old.totals.total));
  expect(island?.textContent).toContain('AY 2026-27');
});

it('mounts the theme toggle on every view', async () => {
  const { container } = render(<Runner run={vi.fn()} />);
  const toggle = container.querySelector('.theme-toggle');

  expect(toggle).toBeTruthy();
  fireEvent.click(toggle as Element);
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
});
```

In `test/ui/components/chrome.test.tsx`, add:
- an island case asserting the AY label is present;
- a journey case asserting the `ol` has an `aria-label` containing "The journey" and the current position;
- a seal case asserting `aria-pressed` is `"false"` before sealing and `"true"` after.

- [ ] **Step 2: Run them and watch them fail.**

Run: `npx vitest run test/ui/scenes/runner.test.tsx test/ui/components/chrome.test.tsx`
Expected: FAIL — no `.dynamic-island`, no `.theme-toggle`, no AY label, no journey label, no `aria-pressed`.

- [ ] **Step 3: Implement.** Add `island.ay: "AY 2026-27"` to `data/ui/copy.en.json` and run `npm run copy:types`. In `_runner.tsx`, import `DynamicIsland`, `ThemeToggle` and `toIslandVM`. Replace the header body with:

```tsx
<header className="spine__chrome">
  <div className="spine__topbar">
    <span className="spine__name">{copy('app.name')}</span>
    {session.result ? (
      <DynamicIsland regime={regime} taxPaise={toIslandVM(session.result, regime).taxPaise} />
    ) : (
      <span />
    )}
    <ThemeToggle />
  </div>
  {stops.length === 0 ? null : <JourneyLine stops={stops} current={view} />}
</header>
```

Add the two layout rules to `app.css`, plus `.dynamic-island__ay` (mono `xs`, uppercase, secondary) for the AY label. The island stays an estimate (its own copy already says so); do not add a payable/refund figure. Add the AY label and the ARIA attributes named in Interfaces.

- [ ] **Step 4: Run the gate.** Run one command per line:

```
npx vitest run test/ui/scenes/runner.test.tsx test/ui/components/chrome.test.tsx test/ui/theme/app-css.test.ts
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add src/ui/scenes/_runner.tsx src/ui/theme/app.css src/ui/components/DynamicIsland/index.tsx src/ui/components/JourneyLine/index.tsx src/ui/components/SealButton/index.tsx data/ui/copy.en.json src/ui/session/copy.types.ts test/ui/scenes/runner.test.tsx test/ui/components/chrome.test.tsx test/ui/theme/app-css.test.ts
git commit -m "feat(ui): mount the dynamic island, theme toggle and chrome a11y"
```

### Task 3: Scene styles — drop, guides, receipt, stuck

**Files:**
- Modify: `src/ui/theme/app.css`
- Modify: `test/ui/theme/app-css.test.ts`
- Modify: `test/ui/theme/css-scan.ts` (add `walk` here if Task 1 did not)

**Interfaces:**
- Produces: rules for `.drop-hero*`, `.doc-guides*`, `.receipt*`, `.stuck*` as listed below.
- Every paper card (`.receipt__group`, `.stuck`) uses `box-shadow: var(--ledger-shadow-paper)` so the layered-paper material from §3.3 is real, not just a token.

- [ ] **Step 1: Write the failing assertions.** In `app-css.test.ts`, add:

```ts
it('styles the drop, guide, receipt and refusal scenes', () => {
  const dirs = ['dropHero', 'docGuides', 'extraction', 'manualReview'].map((name) =>
    join(ROOT, 'src/ui/scenes', name),
  );
  expect(missingClasses(dirs.flatMap((dir) => usedClasses(walk(dir))))).toEqual([]);
});
```

Import `usedClasses` and `walk` from `./css-scan` (add `walk` there if Task 1 did not: `walk(dir: string, extension = '.tsx'): string[]`, recursive).

- [ ] **Step 2: Run it and watch it fail.**

Run: `npx vitest run test/ui/theme/app-css.test.ts`
Expected: FAIL with the missing classes for those four scenes.

- [ ] **Step 3: Implement the rules.** Pin these decisions:
  - `.drop-hero` — `max-width: 60rem; margin-inline: auto; display: grid; gap: 2rem;`
  - `.drop-hero__doors` — two equal cards, `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem;` Each `.drop-hero__door` is a card button: `background: var(--ledger-card); border: 1px solid var(--ledger-hairline); border-radius: var(--ledger-radius); padding: 1.25rem; font: inherit; text-align: left; cursor: pointer;` and `:hover` / `:focus-visible` border seal.
  - `.drop-hero__zone` — the dropzone: centered grid, `padding: clamp(2rem, 6vw, 4rem) 1.5rem; border: 1px dashed var(--ledger-gold); background: var(--ledger-card); text-align: center; cursor: pointer;` `:focus-within` gets the gold outline; `[data-busy='yes']` dims to `opacity: .6`.
  - `.drop-hero__input` — visually hidden with the clip technique (`position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap;`), never `display: none`.
  - `.drop-hero__browse` — the visible control: seal-green pill/rectangle, `background: var(--ledger-seal); color: var(--ledger-seal-ink); padding: .6rem 1.2rem;`.
  - `.drop-hero__title` Fraunces `--ledger-text-lg`; `.drop-hero__hint` secondary `sm`; `.drop-hero__busy` gold; `.drop-hero__rows` a list with no bullets, each row a gold left rule (`border-left: 2px solid var(--ledger-gold); padding-left: .75rem;`), `sm`, secondary.
  - `.doc-guides` — `max-width: 65ch; margin-inline: auto; display: grid; gap: 1rem;` title Fraunces `xl`; intro secondary; `.doc-guides__steps` a numbered list with a mono seal counter in `::before`; `.doc-guides__back` a bordered secondary button.
  - `.receipt` — `max-width: 60rem; margin-inline: auto; display: grid; gap: 1.5rem;` `.receipt__clean` a seal left rule; `.receipt__group` a card (`background: var(--ledger-card); border: 1px solid var(--ledger-hairline); padding: 1.25rem; border-radius: var(--ledger-radius); box-shadow: var(--ledger-shadow-paper);`); `.receipt__group-title` mono `xs` uppercase secondary; `.receipt__row` a row with a hairline bottom; `.receipt__tag` an inline mono `xs` pill with a hairline border; `.receipt__tag-label` uppercase secondary; `.receipt__tag-value` ink.
  - `.stuck` — a centered card (`max-width: 60rem; margin-inline: auto; background: var(--ledger-card); border: 1px solid var(--ledger-hairline); padding: 2rem; box-shadow: var(--ledger-shadow-paper);`), title Fraunces `xl`, body secondary, `.stuck__reasons` a gold left rule, `.stuck__ways` a flex row with the back button primary and restart secondary.

- [ ] **Step 4: Run the gate.** Run one command per line:

```
npx vitest run test/ui/theme/app-css.test.ts
npx tsc --noEmit
npx astro build
```

Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add src/ui/theme/app.css test/ui/theme/app-css.test.ts test/ui/theme/css-scan.ts
git commit -m "feat(ui): style the drop, guides, receipt and refusal scenes"
```

### Task 4: Scene styles — questions, regime, download, review

**Files:**
- Modify: `src/ui/theme/app.css`
- Modify: `src/ui/scenes/regimeCompare/index.tsx` (the fixed-height track)
- Modify: `test/ui/scenes/regimeCompare/index.test.tsx` (pin the inline height)
- Modify: `test/ui/theme/app-css.test.ts`

**Interfaces:**
- Produces: `.regime__track` — `height: 8rem; display: flex; align-items: flex-end; border-bottom: 1px solid var(--ledger-hairline);` `.regime__bar` keeps `data-height` and gains `style={{ height: '<n>%' }}` inside the track.
- Produces: rules for `.questions*`, `.review*`, `.ledger-row*`, `.seal-button*`, `.regime*`, `.guide*`.

- [ ] **Step 1: Write the failing tests.** In `test/ui/scenes/regimeCompare/index.test.tsx`, add:

```ts
it('gives each bar its own height inside a fixed track', async () => {
  await saveSession({ result: result(10000000, 4000000) });
  const { container } = render(<RegimeCompare onNext={vi.fn()} />);

  const bars = [...container.querySelectorAll('[data-bar]')] as HTMLElement[];
  expect(bars.map((bar) => bar.style.height)).toEqual(['100%', '40%']);
  expect(container.querySelectorAll('.regime__track')).toHaveLength(2);
});
```

In `app-css.test.ts`, add the same `missingClasses` assertion for the `questions`, `regimeCompare`, `downloadGuide` and `review` scene folders, plus `src/ui/components/{LedgerRow,SealButton}` (pass the component files through `walk`).

- [ ] **Step 2: Run them and watch them fail.**

Run: `npx vitest run test/ui/scenes/regimeCompare/index.test.tsx test/ui/theme/app-css.test.ts`
Expected: FAIL — no inline height, no track, missing classes.

- [ ] **Step 3: Implement.**
  - **Questions:** `.questions` is a two-column grid (`repeat(2, minmax(0, 1fr))`, `gap: 1rem 1.25rem`, `max-width: 60rem`, centered). `.questions__field` is a `display: grid; gap: .35rem;` with a `sm` secondary label; inputs and selects take the full width, `padding: .65rem .75rem`, a hairline border, card background, ink colour, `border-radius: var(--ledger-radius)`, and `font: inherit`. `.questions__error` spans both columns with a gold left rule. `.questions__declaration` spans both columns, is a card with a two-column field grid and a Fraunces legend. `.questions__missing` is a gold list. `.questions__build` spans both columns, is the seal-green button, and `:disabled` is muted with `cursor: not-allowed`.
  - **Review:** `.review` is a `60rem` grid with `2rem` gaps. `.review__chapter-title` is Fraunces `xl` with a hairline bottom. `.review__row` is a `1fr auto` grid, `align-items: start`, hairline bottom, `padding-block: 1rem`. `.ledger-row` is a `1fr auto` grid: label `sm` ink, value mono `md` right-aligned, source `xs` uppercase secondary under the label, dates `xs` secondary. `[data-state='ask']` on `.ledger-row` gets a gold dashed left rule and `padding-left: .75rem`. `.seal-button` is the signature stamp: `border: 2px solid var(--ledger-seal); color: var(--ledger-seal); background: transparent; padding: .45rem .8rem; border-radius: 2px; font-family: var(--ledger-font-mono); font-size: var(--ledger-text-xs); text-transform: uppercase; letter-spacing: .08em; box-shadow: inset 0 0 0 1px var(--ledger-card);` and `[data-sealed='yes']` flips to a filled seal with `cursor: default`. `.review__answer` is a secondary underlined text button.
  - **Regime:** `.regime` is a `60rem` grid; `.regime__cards` is not a wrapper (the cards map directly), so `.regime` itself gets `grid-template-columns: repeat(2, minmax(0, 1fr));` and the title/confirm span both columns. Each `.regime__card` is a card with `box-shadow: var(--ledger-shadow-paper)`; `[data-recommended='yes']` gets a seal border. `.regime__track` is the fixed 8rem flex track; `.regime__bar` is `width: 100%; background: var(--ledger-seal);` and the non-recommended card's bar uses `var(--ledger-gold)`. `.regime__pick` is a flex row; the radio uses `accent-color: var(--ledger-seal)`. `.regime__confirm` is the seal button.
  - **Download:** `.guide` is a `60rem` grid. `.guide__download` is a full-width seal block with the mono filename; `.guide__layers` is a three-column grid; `.guide__layer` is a card with `box-shadow: var(--ledger-shadow-paper)`; `[data-verdict='pass']` is seal, `[data-verdict='fail']` is gold; `.guide__pending` is gold. `.guide__warnings` is a card with a gold left rule. `.guide__utility-steps` is a numbered list. `.guide__delete` is a secondary text button.
  - **Regime track markup:** in `regimeCompare/index.tsx`, replace the bare `.regime__bar` div with:

```tsx
<div className="regime__track">
  <div
    className="regime__bar"
    data-bar={card.regime}
    data-height={barHeight(card.taxPaise, vm)}
    style={{ height: `${barHeight(card.taxPaise, vm)}%` }}
  />
</div>
```

  - **Responsive:** at `max-width: 48rem`, `.questions`, `.questions__declaration`, `.regime`, `.guide__layers` become one column; `.review__row` becomes one column with the action under the row; `.spine__topbar` lets the island wrap. The journey line scrolls horizontally.

- [ ] **Step 4: Run the gate.** Run one command per line:

```
npx vitest run test/ui/scenes/regimeCompare/index.test.tsx test/ui/theme/app-css.test.ts
npx tsc --noEmit
npx astro build
```

Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add src/ui/theme/app.css src/ui/scenes/regimeCompare/index.tsx test/ui/scenes/regimeCompare/index.test.tsx test/ui/theme/app-css.test.ts
git commit -m "feat(ui): style the questions, regime, download and review screens"
```

### Task 5: Wire the why-receipts (honestly) and style them

**Files:**
- Modify: `src/ui/session/vm.ts` (`WhyRef`/`WhySource` aliases, `ReviewRow.explanation?`, `ReviewRow.flags?`)
- Modify: `src/ui/session/ledger.ts` (attach the refs and the flag that exist)
- Modify: `src/ui/components/LedgerRow/index.tsx` (render `WhyReceipt` and the flag line)
- Modify: `src/ui/components/WhyReceipt/{index.tsx,why.tsx}`, `src/ui/components/WhyDrawer/index.tsx` (use the VM type, not a core type)
- Modify: `data/ui/why/core.en.json` (the TDS write-up must stop claiming the employer paid the whole credit)
- Modify: `src/ui/theme/app.css` (the `.why-*` rules)
- Test: `test/ui/session/ledger.test.ts`, `test/ui/components/chrome.test.tsx`, `test/ui/components/why.test.tsx`, `test/ui/theme/app-css.test.ts`

**Interfaces:**
- Produces in `src/ui/session/vm.ts`:

```ts
import type { ExplanationRef, ExplainSource } from '../../modules/types';

export type WhyRef = ExplanationRef;
export type WhySource = ExplainSource;

export interface ReviewRow {
  // ...existing fields
  explanation?: WhyRef;
  /** A caveat that must show even when no write-up exists for the figure. */
  flags?: string[];
}
```

  Type aliases, not a second literal union, so a core source addition cannot drift from the UI copy.
- The refs are read from the existing `side.explain` (`RegimeSide.explain?: ExplanationRef[]`); no core change.
- `ledger.ts` attaches `tdsCredit` to the `taxes.tds` row and `refundOrPayable` to the `taxes.refundOrPayable` row. It does **not** attach `totalTax` to the `taxes.taxAndInterest` row: that row includes 234-I/fees, and `explainSide` has no interest input. The tax row instead carries `flags: ['fee234i_unaudited']`, so the D1 caveat is visible on the figure that includes the fee. Add the shortcut comment: `shortcut: the tax-and-interest row has no why until core emits an interest-inclusive ref; the flag line covers the unaudited fee.`
- The `tdsCredit` ref is the **aggregate** TDS (`salaryTds + otherTds`, `src/core/summaries.ts:441-473`), while its input source is the salary certificate. Add the shortcut comment: `shortcut: the tds ref labels the aggregate with the salary source; split the source in core before claiming per-source credit.` The visible sentence must not claim the employer paid all of it.

- [ ] **Step 1: Write the failing tests.**
  - In `test/ui/session/ledger.test.ts`, extend the first case:

```ts
expect(row('tds')?.explanation?.ruleId).toBe('tdsCredit');
expect(row('refundOrPayable')?.explanation?.ruleId).toBe('refundOrPayable');
expect(row('refundOrPayable')?.explanation?.flags).toContain('fee234i_unaudited');
expect(row('refundOrPayable')?.flags).toBeUndefined();
expect(row('taxAndInterest')?.explanation).toBeUndefined();
expect(row('taxAndInterest')?.flags).toEqual(['fee234i_unaudited']);
```

  - In `test/ui/components/chrome.test.tsx`, inside the existing `describe('LedgerRow')` (the `row(...)` helper lives there):

```ts
it('renders the why-receipt only when the row carries a ref', () => {
  const withWhy: ReviewRow = {
    ...row('unsealed'),
    explanation: {
      ruleId: 'tdsCredit',
      inputs: [{ key: 'tds', valuePaise: 12345600, source: 'form16' }],
    },
  };
  const { container } = render(
    <>
      <LedgerRow row={withWhy} />
      <LedgerRow row={row('unsealed')} />
    </>,
  );

  expect(container.querySelectorAll('.why-receipt')).toHaveLength(1);
});

it('shows the D1 caveat on a row that carries only a flag', () => {
  const { container } = render(<LedgerRow row={{ ...row('unsealed'), flags: ['fee234i_unaudited'] }} />);

  expect(container.querySelectorAll('.why-flags__line')).toHaveLength(1);
  expect(container.textContent).toMatch(/234-I/);
});
```

  - In `test/ui/components/why.test.tsx`, add an assertion that the `tdsCredit` receipt text does **not** claim an employer deducted the whole credit (it must read as a neutral "tax already deducted" statement).
  - In `app-css.test.ts`, scan `src/ui/components/{WhyReceipt,WhyDrawer}` with `walk`.

- [ ] **Step 2: Run them and watch them fail.**

Run: `npx vitest run test/ui/session/ledger.test.ts test/ui/components/chrome.test.tsx test/ui/components/why.test.tsx test/ui/theme/app-css.test.ts`
Expected: FAIL — no `explanation`/`flags` fields, no `.why-receipt`/`.why-flags__line` render, the old employer sentence, missing CSS.

- [ ] **Step 3: Implement.** Add the VM fields, attach the two refs and the tax flag in `ledger.ts`, render `{row.explanation ? <WhyReceipt explanation={row.explanation} /> : null}` and `<FlagLine flags={row.flags} />` under the row in `LedgerRow`, and change the why components to import `WhyRef`/`WhySource` from `../../session/vm` (type-only). Edit the TDS write-up in `data/ui/why/core.en.json`: the input label becomes "Tax deducted at source", the step becomes "Tax already deducted comes to {tds} and is credited against what you owe." (no employer claim). Add the `.why-*` rules: a hairline-separated block under the row (`.why-receipt`, `__title` mono uppercase secondary, `__lines` secondary list, `__link` seal underline), a gold flag line (`.why-flags`, `__line`), a fixed scrim (`.why-scrim`), and a right-hand drawer (`.why-drawer` at `width: min(28rem, 100%)`, card background, hairline left border, scroll; `__head` flex baseline, `__title` Fraunces `lg`, `__close` text button, `__steps` secondary list, `__inputs` grid, `__input` a `dt`/`dd` row with a hairline bottom, `__source` mono `xs` secondary, `__curious` a hairline-top details block). Because `.ledger-row` is a two-column grid, give `.why-receipt` and `.why-flags` `grid-column: 1 / -1` so they sit under both columns. The D1 flag line must stay visible; never hide it behind the drawer.

- [ ] **Step 4: Run the gate.** Run one command per line:

```
npx vitest run test/ui/session/ledger.test.ts test/ui/components/chrome.test.tsx test/ui/components/why.test.tsx test/ui/theme/app-css.test.ts
npx tsc --noEmit
npx astro build
```

Expected: PASS.

- [ ] **Step 5: Commit.**

```bash
git add src/ui/session/vm.ts src/ui/session/ledger.ts src/ui/components/LedgerRow/index.tsx src/ui/components/WhyReceipt src/ui/components/WhyDrawer data/ui/why/core.en.json src/ui/theme/app.css test/ui/session/ledger.test.ts test/ui/components/chrome.test.tsx test/ui/components/why.test.tsx test/ui/theme/app-css.test.ts
git commit -m "feat(ui): why-receipts on the rows that can explain themselves"
```

### Task 6: The visual gate, responsive and dark checks, and close-out

**Files:**
- Create: `test/e2e-ui/visual.spec.ts`
- Create: baselines under `test/e2e-ui/visual.spec.ts-snapshots/` (generated; Playwright's default path carries the platform suffix, so the committed baseline is the Windows one and a different OS generates its own)
- Modify: `test/ui/theme/app-css.test.ts` (the whole-app assertion and the no-literal-hex check)
- Modify: `AGENTS.md`, `Docs/ITRBridge-deferred.md` (mark the layer landed; leave the other gaps open)

**Interfaces:**
- Produces: `missingClasses` over every scene and component returns `[]`; three committed screenshots; `app.css` contains no literal hex colour.
- The default Playwright snapshot path is kept: baselines are per-OS. Do not strip the platform suffix; a Linux run must generate its own baseline rather than compare against a Windows render.

- [ ] **Step 1: Write the failing spec.** `test/e2e-ui/visual.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('the app shell and drop screen are styled', async ({ page }) => {
  await page.goto('/app');
  await page.evaluate(() => document.fonts.ready);

  await expect(page.locator('.spine')).toBeVisible();
  const maxWidth = await page.locator('.spine').evaluate((el) => getComputedStyle(el).maxWidth);
  expect(maxWidth).not.toBe('none');
  await expect(page.locator('.drop-hero__zone')).toHaveCSS('border-top-style', 'dashed');
  await expect(page).toHaveScreenshot('app-drop.png', { animations: 'disabled', maxDiffPixelRatio: 0.02 });
});

test('the questions form is a form grid', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('button', { name: /i don't have them/i }).click();
  await expect(page.locator('.questions')).toBeVisible();

  await expect(page.locator('.questions')).toHaveCSS('display', 'grid');
  await expect(page).toHaveScreenshot('app-questions.png', { animations: 'disabled', maxDiffPixelRatio: 0.02 });
});

test('dark mode and a phone keep the questions usable', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await page.getByRole('button', { name: /i don't have them/i }).click();
  await expect(page.locator('.questions')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 16, 12)');
  const columns = await page.locator('.questions').evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(columns.trim().split(/\s+/)).toHaveLength(1);
  await expect(page).toHaveScreenshot('app-questions-mobile-dark.png', { animations: 'disabled', maxDiffPixelRatio: 0.02 });
});
```

- [ ] **Step 2: Run it and watch it fail.**

Run: `npx playwright test test/e2e-ui/visual.spec.ts`
Expected: FAIL — the first run writes the three baseline images and reports "snapshot doesn't exist". Inspect the images by eye; they must show the styled app, one-column questions on the phone, and a dark canvas.

- [ ] **Step 3: Re-run to pass, then add the whole-app coverage assertions.**

Run: `npx playwright test test/e2e-ui/visual.spec.ts`
Expected: PASS.

In `app-css.test.ts`, add:

```ts
it('leaves no rendered class unstyled anywhere in the app', () => {
  const files = ['src/ui/scenes', 'src/ui/components'].flatMap((dir) => walk(join(ROOT, dir)));
  expect(missingClasses(files)).toEqual([]);
});

it('app.css uses tokens, never a literal hex colour', () => {
  const css = readFileSync(file('src/ui/theme/app.css'), 'utf8');
  expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
});
```

Run: `npx vitest run test/ui/theme/app-css.test.ts`
Expected: PASS. If a class is missing, add its rule now; do not remove the assertion.

- [ ] **Step 4: Close the docs and run the whole gate.**

Update `AGENTS.md` and the deferred register: the static visual layer is landed. Leave all other open items unchanged, and keep this list visible: D1 (PARTIAL), D46 (AY-2026 templates), payments / `unlocked:false`, the founder-gated PDF-drop leg, D8 (browser PDF check), D47 (`/app` weight), D48 (mobile number), the landing trailer, the §4 app motion charter, the final validation stamp (§3.3), the salary/deductions ledger chapters, the tax-and-interest why (needs a core interest-inclusive ref), the why-drawer escalation (no attached ref has more than four inputs), and the aggregate-TDS source precision.

Run, one command per line:

```bash
npm run copy:types
npx vitest run
npx tsc --noEmit
npx astro build
npm run budget
npx playwright test
```

Expected: Vitest green, `tsc` clean, build clean, budget under 400 KB, Playwright 5 existing + 3 visual tests pass (1 founder-gated skip stays).

- [ ] **Step 5: Commit.**

```bash
git add test/e2e-ui/visual.spec.ts test/e2e-ui/visual.spec.ts-snapshots test/ui/theme/app-css.test.ts AGENTS.md Docs/ITRBridge-deferred.md
git commit -m "test(ui): visual baselines and class-coverage gate"
```

---

## Self-Review

**Spec coverage:** §2 pillars — the why-receipt lands in Task 5 (two honest rows plus a flag-only tax row); the ledger structure already exists. §3 art direction — tokens, paper cards with the shadow, grain, seal-stamp button, gold ask rows in Tasks 1–5. §4 motion — phase A only respects reduced motion and uses colour/opacity transitions; the ambient/responsive/causal charter and the landing trailer are phase B, recorded in Task 0. §5 persistent chrome — Tasks 1–2, including the AY label. §8 why contract — Task 5, with the two known limits named. §10 accessibility — file input, labels, focus, journey text equivalent, seal `aria-pressed`, responsive, dark in Tasks 2, 3, 4, 6. §11 testing — the class gate and visual baselines in Tasks 1 and 6.

**Gaps deliberately not covered:** the landing trailer (separate plan), the §4 app motion charter (phase B), the final "CBDT SCHEMA · VALID · AY 2026-27" validation stamp (§3.3), salary/deductions ledger chapters (need per-form readers), the tax-and-interest why (needs a core interest-inclusive ref), the why-drawer escalation (no attached ref has more than four inputs), the aggregate-TDS source precision (core explain split), D1, D46, payments, the PDF-drop leg, D8, D47 and D48.

**Type consistency:** `WhyRef`/`WhySource` are aliases of the core types exported from `vm.ts`; `ReviewRow.explanation` uses `WhyRef`; `ledger.ts` assigns existing `ExplanationRef` values structurally; `WhyReceipt` consumes `WhyRef`. One definition, no second literal union.

**Review Focus mapping:** 1 → Task 1 + Task 6; 2 → Task 4 + Task 6 (mobile questions); 3 → Task 1 + Task 6 (dark token assertion + no-hex test); 4 → Task 5 (tax flag, neutral TDS prose); 5 → Task 2 (no-result and stored-result chrome).

**Proportion:** the plan pins layout decisions and test assertions; the CSS itself is written by the implementer from the rules above, not transcribed here.
