# The Living Ledger (UI phase B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `/` an actual scroll trailer (six pinned scenes) and make `/app` move the way spec §4 requires — ambient life, choreographed interaction, causal rewrites — without breaking a single existing gate.

**Architecture:** The landing gains a sticky stage: one `useScroll` on the trailer track, each scene pinned inside its own 200svh wrapper and choreographed from its own slice of scroll progress. `/app` gets ambient motion in CSS (free, and no rAF noise in jsdom) and interactive motion through the existing `src/ui/motion/` variants. Reduced motion is not a lesser version of the page — it is the page as it exists today.

**Tech Stack:** Astro 5 · React 18 · `framer-motion` (already installed, already the landing's renderer) · plain CSS for ambient · Vitest + jsdom · Playwright.

**Spec:** `Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md` (§3.1 theme on every screen, §3.3 material and the seal, §4 motion charter, §5 trailer, §10 accessibility and budget, §11 testing, §12 amendments).

**Scope:** Phase B is motion only. Out of scope, and staying in `Docs/ITRBridge-deferred.md`:

- The §3.3 final validation stamp on the download screen — a design object, not motion.
- The salary/deductions ledger chapters — they need per-form path readers the sections own.
- The tax-and-interest why, why refs for TCS/advance/self-assessment, why-drawer escalation,
  per-source TDS precision, the download screen's 234-I wording.
- Any change to `src/{modules,sections,forms,core}`. This plan touches `src/ui/`, `data/ui/copy.en.json`,
  `test/`, and docs.

---

## Current evidence (why this plan exists)

Measured in the browser at `b99b76c`:

- All six `[data-trailer-scene]` sections are `position: static`. Six scenes × two lines of text is a document,
  not the §5 trailer. Nothing is pinned; scrolling does nothing but move the page.
- Scenes 2–5 render a kicker and one sentence. There is no paper, no receipt, no bar pair, no file.
- `/app` has exactly one `transition:` rule in `app.css` (a border colour). §4's ambient, responsive and causal
  layers are absent; `src/ui/motion/variants.ts` exports nine variants and only `headlineLines`/`headlineLine`
  are used.
- `/` has no theme toggle, though §3.1 says every screen.
- `MoneyFig` supports a `MotionValue` (`RollingFig`), and nothing ever passes one.

## Global Constraints

- **No new dependency.** `framer-motion` is already a dependency and already ships on `/`. `@tailwindcss/vite`
  stays unused.
- **Motion law (§4).** `transform` and `opacity` only. No `filter: blur()`: §5 of the spec mentions a blur
  cross-fade, §4's hard rule forbids animating anything outside transform/opacity, and the red-line wins.
  `test/ui/motion/motion.test.ts` keeps its `ALLOWED_KEYS` set unchanged, and Task 4 extends its scan to the
  CSS `@keyframes` blocks so a stylesheet cannot smuggle a forbidden property into an animation. The scan
  covers `@keyframes` only — the two older `transition:` rules in `landing.css` and `app.css` (border colour,
  box shadow) predate this plan and are not gated by it.
- **Reduced motion is the existing page.** With `prefers-reduced-motion: reduce`, `/` renders the six scenes
  stacked and static and `/app` renders exactly what it renders today — which is why the three Playwright
  baselines in `test/e2e-ui/visual.spec.ts` (all captured with `reducedMotion: 'reduce'`) must still pass
  **unchanged**. If a baseline fails, the reduced path changed, and that is a defect — not a snapshot to update.
- **No fabricated figures.** The trailer prints no rupee amount and no percentage. The existing test
  "shows no rupee figure outside the price card — the trailer invents nothing" stays as is; §5's illustrative
  "New saves ₹18,300" is therefore not rendered (amendment 14).
- **Copy never lives in code.** Every new user-facing string is a key in `data/ui/copy.en.json`; run
  `npm run copy:types`. Gate B rejects bare text in `src/ui/{scenes,components}`.
- **Every rendered class is styled.** `test/ui/theme/app-css.test.ts` fails on an unstyled class; every new
  class name in this plan lands with its rule in `landing.css` or `app.css`.
- **`/` stays under 400 KB brotli.** Currently 296 KB. Scroll wiring is a few hundred bytes of JS; no image,
  no video, no new font.
- **No new request leaves the origin**; storage and routing untouched.
- **Every commit lands green.** One command per line, in this order: `npm run copy:types`, `npx vitest run`,
  `npx tsc --noEmit`, `npx astro build`, `npm run budget`. This shell is PowerShell 5.1 — `&&` is a parse error.
- **Folder law.** `src/ui/scenes/_trailer.tsx` is a scene-root exception, added to §6 item 7 by Task 0.
  CSS only in `src/ui/theme/`. Tests mirror `src/` 1:1 (`_trailer.tsx` → `test/ui/scenes/trailer.test.tsx`).
- **jsdom has no `IntersectionObserver`.** `whileInView` throws there (verified). Scroll work uses `useScroll`
  + `useTransform` on a target ref (verified safe in jsdom); ambient motion is CSS, not rAF.

## Review Focus

1. **A pinned scene on a 390 px phone** — a 100svh sticky block whose text is taller than the viewport strands
   the CTA. Task 1 sets a minimum readable height and proves no horizontal overflow and no clipped scene at
   390 px.
2. **Reduced motion leaving the half-built layout behind** — `position: sticky` and the 200svh wrappers are the
   failure mode when only the JS is gated. Task 1 gates them in CSS off `[data-motion='reduced']` and proves
   the reduced landing is static in the browser; Task 6 screenshots it.
3. **A rupee figure invented in the trailer** — the fight scene is the obvious place to print one. Task 2 pins
   the existing no-figures test and adds a digits-free assertion for that scene.
4. **Motion on `/app` shifting the reduced baselines** — any spacing change in `.spine`, `.review` or the island
   invalidates three snapshots. Task 4 asserts the reduced DOM carries no inline motion style.
5. **An exit animation breaking the runner's synchronous assertions** — `AnimatePresence` keeps the old scene
   mounted, and `test/ui/scenes/runner.test.tsx` asserts the old view is gone immediately after a click.
   Task 4 animates the incoming stage in CSS only; nothing waits on an exit.

---

### Task 0: Record the law and the scope

**Files:**
- Create: `Docs/superpowers/plans/2026-10-29-itrbridge-motion-and-trailer.md` (this file)
- Modify: `Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md` (§12)
- Modify: `Docs/ITRBridge-deferred.md` (the "open and not a D-number" block)
- Modify: `AGENTS.md` (Current status)

**Interfaces:**
- Produces: the approved amendments every later task executes against. No code.

- [ ] **Step 1: Amend the spec.** In §12, after amendment 13, add:

  > **Amendments recorded 2026-10-29 (UI phase B plan):**
  >
  > 14. §5's illustrative "New saves ₹18,300" is not rendered. The trailer prints no rupee figure and no
  >     percentage: every figure in this product must come from a compiled return, and the trailer has none.
  >     The regime fight shows two unlabelled bars.
  > 15. §4's "cross-fade with blur" ships as a cross-fade with lateral drift. §4's own motion law
  >     (transform/opacity only) forbids animating `filter`; the law wins over the flourish.
  > 16. §6 item 7 gains `_trailer.tsx` to the scene-root exception list.
  > 17. §4 causal layer ships in the two beats that can be told truthfully from the UI's own data: the island
  >     figure rolls when the tax changes and a ledger figure that changed rewrites itself. A row-level colour
  >     glow is not built — colour is outside the motion law, and the diff store it would need does not exist.
  > 18. §5 scene 0 says "price card visible". The hero carries an anchor to the card instead of a second copy
  >     of the prices: the "no rupee figure outside the price card" invariant (already pinned by a test) wins
  >     over the duplication.
  > 19. §3.1's toggle on every screen exposed a latent defect: `/` is server-rendered (`client:load`) while
  >     `/app` is not (`client:only`), and `ThemeToggle` reads `document` during render. The component becomes
  >     SSR-safe with a mounted-flag, which is the same pattern `src/ui/motion/reduced.ts` already uses.
  > 20. §4's `/app` ambient layer ships as the island breathing and the journey-line gleam. The grain shimmer is
  >     **not** built on `/app`: the static grain overlay that exists there is a 4 %-opacity texture, and
  >     animating it is a repaint of a full-viewport layer with no perceptual payoff on a phone. The landing's
  >     grain keeps its existing CSS shimmer.

- [ ] **Step 2: Update the register.** In `Docs/ITRBridge-deferred.md`, under "What is open and not a D-number",
  replace the landing-trailer and app-motion clauses with a pointer to this plan and its commit range; keep
  every other open item verbatim.

- [ ] **Step 3: Update `AGENTS.md`.** In "Current status (2026-10-28)", add one bullet recording that the phase B
  motion plan exists, its path, and that the validation stamp and the ledger chapters remain absent.

- [ ] **Step 4: Commit**

```bash
git add Docs/superpowers/plans/2026-10-29-itrbridge-motion-and-trailer.md Docs/superpowers/specs/2026-10-27-itrbridge-ui-design.md Docs/ITRBridge-deferred.md AGENTS.md
git commit -m "docs(ui): record phase B motion scope and the amendments it relies on"
```

---

### Task 1: The pinned trailer stage

**Files:**
- Create: `src/ui/scenes/_trailer.tsx`
- Modify: `src/ui/scenes/_landing.tsx` (replace the whole `<main className="landing__trailer">…</main>` block
  with `<Trailer reduced={reduced} />`; `Trailer` owns that `<main>`, so there is exactly one)
- Modify: `src/ui/theme/landing.css` (hold, sticky scene, reduced fallback)
- Test: `test/ui/scenes/trailer.test.tsx` (new, mirrors the new module)
- Test: `test/ui/scenes/landing.test.tsx` (add cases only; the six existing ones stay untouched)

**Interfaces:**
- Consumes: the `reduced` flag `_landing.tsx` already computes from `useMotionPrefs()` and passes down — the
  trailer does not read the media query a second time. `CHAPTERS`, `Hero` and `DoorLink` move out of
  `_landing.tsx` into this module. Plus `copy()` and the `CopyKey` type.
- Produces:
  - `export const TRAILER_SCENES: readonly string[]` = `['hero','drop','assembly','fight','file','door']`.
  - `export function sceneDrift(index: number, total: number, px: number): { input: number[]; output: number[] }`
    — pure; the vertical drift each scene travels across its own slice of scroll.
  - `export interface TrailerProps { reduced: boolean }`
  - `export function Trailer({ reduced }: TrailerProps)` — renders
    `<main className="landing__trailer" data-pinned={reduced ? 'no' : 'yes'} ref={track}>` holding six
    `<div className="trailer__hold" data-hold={id}>` wrappers, each with one
    `<section className="trailer__scene" data-trailer-scene={id}>`.

**Why drift and not a cross-fade:** each scene is `position: sticky` inside its own hold. When a hold's slice
ends, that scene is pushed up by ordinary scrolling and the next one arrives from below — that motion *is* the
transition. A fade-out would blank the stage for the length of the fade, because the incoming scene is not yet
stuck. So each scene fades in once at the start of its slice and then stays at opacity 1 until scrolling removes
it.

- [ ] **Step 1: Write the failing test**

`test/ui/scenes/trailer.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TRAILER_SCENES, Trailer, sceneDrift } from '../../../src/ui/scenes/_trailer';

afterEach(cleanup);

describe('trailer stage', () => {
  it('pins six scenes in spec order', () => {
    const { container } = render(<Trailer reduced={false} />);
    expect(
      [...container.querySelectorAll('[data-trailer-scene]')].map((n) =>
        n.getAttribute('data-trailer-scene'),
      ),
    ).toEqual([...TRAILER_SCENES]);
    expect(container.querySelectorAll('[data-hold]')).toHaveLength(6);
  });

  it('marks the stage unpinned when the device asks for less motion', () => {
    const { container } = render(<Trailer reduced />);
    expect(container.querySelector('.landing__trailer')?.getAttribute('data-pinned')).toBe('no');
  });

  it('keeps every scene in the document with motion reduced', () => {
    const { container } = render(<Trailer reduced />);
    expect(container.querySelectorAll('[data-trailer-scene]')).toHaveLength(6);
  });

  it('binds no motion style at all when motion is reduced', () => {
    const { container } = render(<Trailer reduced />);
    for (const scene of container.querySelectorAll('[data-trailer-scene]')) {
      expect((scene as HTMLElement).hasAttribute('style')).toBe(false);
    }
  });
});

describe('scene drift', () => {
  it('gives every scene one monotonic slice of its own', () => {
    const { input } = sceneDrift(2, 6, 24);
    expect(input[0]).toBeCloseTo(2 / 6);
    expect(input.at(-1)).toBeCloseTo(3 / 6);
    expect(input).toEqual([...input].sort((a, b) => a - b));
  });

  it('drifts the full distance the caller asked for', () => {
    expect(sceneDrift(1, 6, 24).output).toEqual([24, -24]);
  });

  it('leaves the last scene on screen at the end of the page', () => {
    const last = sceneDrift(5, 6, 24);
    expect(last.input.at(-1)).toBe(1);
  });
});
```

Add to `test/ui/scenes/landing.test.tsx`, inside the existing "landing — the trailer" describe:

```tsx
it('keeps the trailer pinned for a device that allows motion', () => {
  const { container } = renders();
  expect(container.querySelector('.landing__trailer')?.getAttribute('data-pinned')).toBe('yes');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run test/ui/scenes/trailer.test.tsx`
Expected: FAIL — `Cannot find module '../../../src/ui/scenes/_trailer'`.

- [ ] **Step 3: Implement `src/ui/scenes/_trailer.tsx`**

Move `CHAPTERS`, `Hero` and `DoorLink` here from `_landing.tsx`, unchanged apart from the `Trailer` wrapper.
`sceneDrift` is the only arithmetic worth testing:

```tsx
export function sceneDrift(index: number, total: number, px: number): { input: number[]; output: number[] } {
  return { input: [index / total, (index + 1) / total], output: [px, -px] };
}
```

`Trailer` calls `useScroll({ target: track, offset: ['start start', 'end end'] })` once and passes
`scrollYProgress` down. Each scene is its own component, so its `useTransform` calls are unconditional:

```tsx
function Scene({ id, index, progress, reduced, children }: {
  id: string; index: number; progress: MotionValue<number>; reduced: boolean; children: ReactNode;
}) {
  const { input, output } = sceneDrift(index, TRAILER_SCENES.length, 24);
  const y = useTransform(progress, input, output);
  return (
    <div className="trailer__hold" data-hold={id}>
      <motion.section className="trailer__scene" data-trailer-scene={id} style={reduced ? undefined : { y }}>
        {children}
      </motion.section>
    </div>
  );
}
```

`motion.section`, not a plain `section`: `style={{ y }}` where `y` is a `MotionValue` fails `tsc` on a plain
element (TS2322), and `motion.section` emits no `style` attribute at all on the `reduced` path, which is what
the Step 1 test asserts.

Pin height comes from CSS, never from an inline style — an inline `height` would beat the reduced-motion rules.

- [ ] **Step 4: Add the CSS to `landing.css`**

```css
.trailer__hold { position: relative; }
.landing__trailer[data-pinned='yes'] .trailer__hold { height: 200svh; }
.trailer__hold + .trailer__hold { border-top: 1px solid var(--ledger-hairline); }
.trailer__scene { display: flex; flex-direction: column; justify-content: center;
  align-items: flex-start; gap: 1rem; min-height: min(88vh, 46rem);
  padding-block: clamp(2rem, 8vh, 5rem); border-bottom: 1px solid var(--ledger-hairline); }
.landing__trailer[data-pinned='yes'] .trailer__scene { position: sticky; top: 0; min-height: 100svh; }
.landing[data-motion='reduced'] .trailer__hold { height: auto; }
.landing[data-motion='reduced'] .trailer__scene { position: static; min-height: min(88vh, 46rem); }
@media (prefers-reduced-motion: reduce) {
  .trailer__hold { height: auto; }
  .trailer__scene { position: static; }
}
```

`data-pinned` lives on `<main className="landing__trailer">`, which is a *descendant* of `.landing` — so the
selectors must start at `.landing__trailer`, not `.landing`, or nothing matches and no scene is ever pinned.
Keep the scene's original `border-bottom`; the `+` sibling rule adds the seam between holds.

Delete the old `.landing__scene` rule (its declaration block moves to `.trailer__scene` verbatim). `sticky`
survives `.landing { overflow-x: clip }` — verified in the browser at `b99b76c`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run test/ui/scenes/trailer.test.tsx test/ui/scenes/landing.test.tsx test/ui/theme/app-css.test.ts`
Expected: PASS, with the six existing landing cases still green.

- [ ] **Step 6: Prove pinning in a real browser**

Add to `test/e2e-ui/journey.spec.ts`:

```ts
test('the trailer pins and the reduced landing does not', async ({ page }) => {
  await page.goto('/');
  const pinned = page.locator('[data-hold="drop"]');
  expect(await pinned.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(
    page.viewportSize()!.height * 1.5,
  );
  await expect(page.locator('[data-trailer-scene="drop"]')).toHaveCSS('position', 'sticky');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('[data-trailer-scene="drop"]')).toHaveCSS('position', 'static');
  expect(await pinned.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(
    page.viewportSize()!.height * 1.5,
  );
});
```

Run: `npx playwright test test/e2e-ui/journey.spec.ts -g "trailer pins"`
Expected: PASS.

- [ ] **Step 7: Prove it at 390 px, where a pinned block is most likely to strand the CTA**

Add to the same spec:

```ts
test('a phone keeps the trailer readable and unclipped', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  const scene = page.locator('[data-trailer-scene="drop"]');
  await scene.scrollIntoViewIfNeeded();
  const box = (await scene.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  await expect(scene.locator('.landing__line')).toBeInViewport();
});
```

`scrollIntoViewIfNeeded` is required: at `scrollY = 0` the drop scene sits below the hero's 200svh hold, so it
is not in the viewport yet and `toBeInViewport` would be unattainable.

Run: `npx playwright test test/e2e-ui/journey.spec.ts -g "phone keeps the trailer"`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/ui/scenes/_trailer.tsx src/ui/scenes/_landing.tsx src/ui/theme/landing.css test/ui/scenes/trailer.test.tsx test/ui/scenes/landing.test.tsx test/e2e-ui/journey.spec.ts
git commit -m "feat(landing): pin the six trailer scenes to the scroll"
```

---
### Task 2: One visual beat per scene

**Files:**
- Modify: `src/ui/scenes/_trailer.tsx` (scene children)
- Modify: `src/ui/theme/landing.css` (new classes)
- Test: `test/ui/scenes/trailer.test.tsx` (add cases)
- Test: `test/ui/scenes/landing.test.tsx` (add one case; existing cases untouched)

**Interfaces:**
- Consumes: `Trailer`, `TRAILER_SCENES`, `sceneDrift` from Task 1.
- Produces: `export function sceneFigure(id: string): 'zone' | 'receipt' | 'bars' | 'json' | 'chevron' | null`
  — the decorative visual each scene owns, `null` for the hero. Exported so the test names the contract
  instead of querying markup.

Every visual is `aria-hidden="true"` and carries no text; the scene's own copy line is the only prose.

- [ ] **Step 1: Write the failing test**

```tsx
it('gives every scene its own visual beat, and the hero none', () => {
  expect(TRAILER_SCENES.map(sceneFigure)).toEqual([
    null, 'zone', 'receipt', 'bars', 'json', 'chevron',
  ]);
});

it('keeps every decorative visual out of the accessibility tree', () => {
  const { container } = render(<Trailer reduced={false} />);
  const decorations = [...container.querySelectorAll('.trailer__figure')];
  expect(decorations).toHaveLength(5);
  for (const node of decorations) expect(node.getAttribute('aria-hidden')).toBe('true');
});
```

In `landing.test.tsx`:

```tsx
it('lets the regime fight claim no number', () => {
  const fight = renders().container.querySelector('[data-trailer-scene="fight"]');
  expect(fight?.textContent ?? '').not.toMatch(/[0-9]/);
});
```

- [ ] **Step 2: Run to verify the failure**

Run: `npx vitest run test/ui/scenes/trailer.test.tsx`
Expected: FAIL — `sceneFigure` is not exported.

- [ ] **Step 3: Implement the five visuals**

`sceneFigure` maps id → beat. Each beat is a small `aria-hidden` block rendered after the scene's line:

- `zone` — three `.trailer__sheet` divs inside a dashed `.trailer__zone`; each sheet's `y` is driven by the
  scene's `progress` so they settle downward, staggered by index.
- `receipt` — `.trailer__receipt` with four `.trailer__receipt-row` hairline bars whose `scaleX` runs 0 → 1
  across the scene's slice, staggered by index.
- `bars` — `.trailer__bars` with two `.trailer__bar`, `data-side="old" | "new"`, heights 42% and 58% from
  CSS. The proportions are **illustrative**, not data: no label, no number, no percentage. The losing side
  takes `--ledger-gold` and the winning side `--ledger-seal`, both as `background`, matching `.regime__bar`.
- `json` — `.trailer__json` with six `.trailer__json-line` divs of varying widths.
- `chevron` — one `.trailer__chevron` pointing down at the app.

All five animate `transform`/`opacity` only. No `filter`, no animated `box-shadow`, no colour transition.

- [ ] **Step 4: Style them**

Add rules for `.trailer__figure`, `.trailer__zone`, `.trailer__sheet`, `.trailer__receipt`,
`.trailer__receipt-row`, `.trailer__bars`, `.trailer__bar`, `.trailer__json`, `.trailer__json-line`,
`.trailer__chevron`. Colours come from `--ledger-*` tokens (the bars use `--ledger-hairline`, `--ledger-seal`
and `--ledger-gold` as **backgrounds**, never as `color` — `test/ui/theme/contrast.test.ts` fails on
`color: var(--ledger-seal)` in `landing.css`). No literal hex.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run test/ui/scenes/trailer.test.tsx test/ui/scenes/landing.test.tsx test/ui/theme/app-css.test.ts`
Expected: PASS, including the class-coverage gate for every new class name.

- [ ] **Step 6: Commit**

```bash
git add src/ui/scenes/_trailer.tsx src/ui/theme/landing.css test/ui/scenes/trailer.test.tsx test/ui/scenes/landing.test.tsx
git commit -m "feat(landing): give each trailer scene a visual beat"
```

---

### Task 3: A theme toggle on the landing, from the shared stylesheet

**Files:**
- Modify: `src/ui/components/ThemeToggle/index.tsx` (make render SSR-safe; no `document` during render)
- Modify: `src/ui/scenes/_landing.tsx` (mount `ThemeToggle` in the wordmark; add the price anchor)
- Modify: `src/ui/theme/app.css` (delete the `.theme-toggle` rules)
- Modify: `src/ui/theme/ledger.css` (own the `.theme-toggle` rules — both pages load this file)
- Modify: `src/ui/theme/landing.css` (`.landing__theme`, `.landing__price-jump`)
- Modify: `data/ui/copy.en.json` (one key: `landing.price.jump`)
- Test: `test/ui/components/chrome.test.tsx` (the SSR-safe initial state)
- Test: `test/ui/scenes/landing.test.tsx`
- Test: `test/ui/theme/theme.test.ts` (the toggle's rules live in the shared sheet)

**Interfaces:**
- Consumes: `ThemeToggle` from `src/ui/components/ThemeToggle`; the existing `bootOnThisPage` pre-paint read.
- Produces: a `.landing__theme` slot in `.landing__wordmark` holding `ThemeToggle`, and
  `landing.price.jump` = `"See the price card"` as the hero's link to `#price`.

The toggle's visible text is a full sentence ("Switch to dark theme"), which reads as a chip next to the price
card's badge. `.landing__theme` therefore keeps the accessible name (the `aria-label` stays) and hides the
visible sentence, replacing it with a `.landing__theme-glyph` of `◐` — one character, `aria-hidden`. That is the
existing copy key, unchanged, so gate A needs no new entry:

```css
.landing__theme .theme-toggle { font-size: 0; padding: 0.3rem 0.55rem; }
.landing__theme .theme-toggle::before { content: '◐'; font-size: var(--ledger-text-sm); }
```

`font-size: 0` on a button with an `aria-label` keeps the accessible name intact and leaves the ::before glyph as
the only visible mark; the button keeps its border and focus ring.

**Why `ThemeToggle` must change first:** `/` is `client:load` — it is server-rendered — while `/app` is
`client:only`. The component currently reads `document.documentElement` inside `initialTheme()` during render,
so mounting it on `/` makes `astro build` throw `document is not defined`. The fix is the same mounted-flag
pattern `src/ui/motion/reduced.ts` already uses: render the "light" label on the server, reconcile after mount.

- [ ] **Step 1: Write the failing tests**

In `chrome.test.tsx`, inside the existing `describe('ThemeToggle')`:

```tsx
it('renders without a document, so the server can render the landing', async () => {
  const { renderToString } = await import('react-dom/server');
  expect(() => renderToString(<ThemeToggle />)).not.toThrow();
});
```

That case fails today (the render reads `document`), so run it first and confirm the throw before touching
anything.

In `landing.test.tsx`:

```tsx
it('offers the theme toggle on the landing too', () => {
  renders();
  expect(screen.getByRole('button', { name: /switch to .* theme/i })).toBeTruthy();
});

it('points the hero at the price card instead of reprinting the prices', () => {
  const { container } = renders();
  const link = container.querySelector('a[href="#price"]');
  expect(link?.textContent).toBe(copy('landing.price.jump'));
  expect(container.querySelector('[data-price-card]')?.getAttribute('id')).toBe('price');
});
```

In `test/ui/theme/theme.test.ts`:

```ts
it('styles the toggle once, in the sheet both pages load', () => {
  const shared = readFileSync(join(ROOT, 'src/ui/theme/ledger.css'), 'utf8');
  const app = readFileSync(join(ROOT, 'src/ui/theme/app.css'), 'utf8');
  expect(shared).toContain('.theme-toggle');
  expect(app).not.toContain('.theme-toggle');
});
```

- [ ] **Step 2: Run to verify the failures**

Run: `npx vitest run test/ui/components/chrome.test.tsx test/ui/scenes/landing.test.tsx test/ui/theme/theme.test.ts`
Expected: FAIL — `document is not defined` in the SSR case; no toggle on the landing; `.theme-toggle` still in
`app.css`.

- [ ] **Step 3: Make `ThemeToggle` SSR-safe**

```tsx
const [theme, setTheme] = useState<Theme>('light');
const [mounted, setMounted] = useState(false);

useEffect(() => {
  setTheme(initialTheme());
  setMounted(true);
}, []);
```

`initialTheme()` reads `document` and stays exactly as it is, but it is now called only from the effect. Until
mounted, the button renders the `light` label — which is also what the pre-paint bootstrap already put on
`<html>`, so the label does not flicker on the client. Keep the existing `onClick` body untouched.

Verify the landing actually builds, before moving on:

Run: `npx astro build`
Expected: complete, no `document is not defined`.

- [ ] **Step 4: Mount it on the landing and anchor the price card**

Add the copy key and run `npm run copy:types`. The wordmark becomes name · badge · `<ThemeToggle />` inside a
`.landing__theme` wrapper. The hero gains
`<a className="landing__price-jump" href="#price">{copy('landing.price.jump')}</a>`, and the price section
gains `id="price"`. Move the `.theme-toggle` block verbatim from `app.css` to `ledger.css`, below the token
blocks.

- [ ] **Step 5: Run the tests and the full suite**

Run: `npm run copy:types`
Run: `npx vitest run`
Run: `npx astro build`
Expected: PASS. If `test/ui/theme/contrast.test.ts` or the class-coverage gate complains, fix the CSS, not the test.

- [ ] **Step 6: Commit**

```bash
git add src/ui/components/ThemeToggle/index.tsx src/ui/scenes/_landing.tsx src/ui/theme/app.css src/ui/theme/ledger.css src/ui/theme/landing.css data/ui/copy.en.json src/ui/session/copy.types.ts test/ui/components/chrome.test.tsx test/ui/scenes/landing.test.tsx test/ui/theme/theme.test.ts
git commit -m "feat(landing): put the theme toggle on every screen and anchor the price card"
```

---

### Task 4: Ambient life on `/app`, and a scene that arrives

**Files:**
- Modify: `src/ui/theme/app.css` (ambient keyframes, the reduced kill switch)
- Modify: `src/ui/scenes/_runner.tsx` (wrap the current scene in a keyed stage element)
- Test: `test/ui/scenes/runner.test.tsx` (add cases)
- Test: `test/e2e-ui/journey.spec.ts` (ambient dies under reduced motion, on both pages)

**Interfaces:**
- Consumes: `useMotionPrefs()` from `src/ui/motion/reduced`; `AMBIENT` from `src/ui/motion/tokens`;
  `chapterTransition` from `src/ui/motion/variants` (already written, currently unused).
- Produces: a stage element around the current scene inside `<main className="spine__scene">`:
  `<motion.div className="spine__stage" data-stage={reduced ? 'static' : 'enter'} key={view}>`. The entry is a
  framer variant, not CSS, so the choreography stays in `src/ui/motion/`. The reduced path renders the same
  element with no variant bindings, so it carries no `style` attribute. The attribute is `data-stage`, not
  `data-motion`, which already means "the device's preference" on `<html>`.

- [ ] **Step 1: Write the failing test**

Add `vi.unstubAllGlobals()` and `document.documentElement.removeAttribute('data-motion')` to
`runner.test.tsx`'s existing `afterEach` — without the second, a stubbed `'reduced'` leaks into later cases in
the same file. Then two cases inside `describe('runner — the spine')`:

```tsx
it('remounts the stage when the scene changes', async () => {
  const { container } = render(<Runner run={vi.fn()} />);
  const first = container.querySelector('.spine__stage');

  fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));

  await waitFor(() =>
    expect(container.querySelector('[data-view]')?.getAttribute('data-view')).toBe('questions'),
  );
  expect(container.querySelector('.spine__stage')).not.toBe(first);
});

it('enters without a transition when the device asks for less motion', () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  const { container } = render(<Runner run={vi.fn()} />);
  const stage = container.querySelector('.spine__stage')!;

  expect(stage.getAttribute('data-stage')).toBe('static');
  expect(stage.hasAttribute('style')).toBe(false);
});
```

In `test/e2e-ui/journey.spec.ts`, the existing reduced-motion test already asserts that `/` ships no ambient node
(`.landing__sweep` / `.landing__grain` count 0). Add the `/app` half as its own test rather than duplicating the
`/` assertions:

```ts
test('the app carries no ambient motion when the device asks for less', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/app');

  await expect(page.locator('.spine__stage')).toHaveAttribute('data-stage', 'static');
  const breath = await page
    .locator('.spine__stage')
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(breath).toBe('none');
});
```

- [ ] **Step 2: Run to verify the failure**

Run: `npx vitest run test/ui/scenes/runner.test.tsx`
Expected: FAIL — no `.spine__stage`.

- [ ] **Step 3: Implement**

`_runner.tsx`: call `useMotionPrefs()` and wrap the scene switch in
`<motion.div className="spine__stage" key={view} data-stage={reduced ? 'static' : 'enter'}
{...(reduced ? {} : { variants: chapterTransition, initial: 'hidden', animate: 'visible' })}>`.

Reuse `chapterTransition`, which already exists in `src/ui/motion/variants.ts` with exactly this shape
(`opacity 0→1`, `y 12→0`, `DURATION.chapter`) and is currently dead code. Do not add a fourth keyframe: §4
requires the choreography tokens to live in `src/ui/motion/`, and a CSS copy would leave two sources of truth
while `chapterTransition` stayed unused.

`app.css` then adds only the two ambient keyframes:

```css
@keyframes island-breath { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.014); } }
@keyframes journey-gleam { from { opacity: 0.35; } to { opacity: 0.85; } }
```

The island breathes over `4.2s` (matches `AMBIENT.islandBreath`), the current journey stop gleams over `7s`
(matches `AMBIENT.gleam`), and `@media (prefers-reduced-motion: reduce)` plus
`html[data-motion='reduced']` kill both.

- [ ] **Step 4: Gate the new keyframes with the same motion law**

`test/ui/motion/motion.test.ts` currently only walks the variant objects in `variants.ts`, so a `@keyframes`
block that animates `filter` or `box-shadow` would land unnoticed. Add, inside
`describe('motion law — transform and opacity only')`:

```ts
it('keeps every CSS keyframe inside the motion law', () => {
  const sheets = ['ledger.css', 'app.css', 'landing.css'].map((name) =>
    readFileSync(join(process.cwd(), 'src/ui/theme', name), 'utf8'),
  );
  for (const css of sheets) {
    for (const block of css.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?)\n\}/g)) {
      for (const property of block[1].matchAll(/([a-z-]+)\s*:/g)) {
        expect(ALLOWED_KEYS.has(property[1]), `keyframe animates ${property[1]}`).toBe(true);
      }
    }
  }
});
```

Run it before writing the keyframes to confirm it fails on nothing yet, then again after Step 3.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run`
Run: `npx playwright test test/e2e-ui/visual.spec.ts`
Expected: PASS with **no snapshot updates**. A stale baseline means the reduced path moved — fix the CSS.

- [ ] **Step 6: Commit**

```bash
git add src/ui/theme/app.css src/ui/scenes/_runner.tsx test/ui/scenes/runner.test.tsx test/ui/motion/motion.test.ts test/e2e-ui/journey.spec.ts
git commit -m "feat(app): let the island breathe and the scene arrive"
```

---

### Task 5: The seal presses, the figures rewrite themselves

**Files:**
- Modify: `src/ui/components/SealButton/index.tsx` (`motion.button` + `motion.span` ring)
- Modify: `src/ui/components/LedgerRow/index.tsx` (the existing `.ledger-row__value` writes itself in, and
  rewrites when its own value changes — no new class, no new CSS rule)
- Modify: `src/ui/components/DynamicIsland/index.tsx` (figure rolls when the tax changes; one instance, so it
  reads the preference itself)
- Modify: `src/ui/scenes/review/index.tsx` (read `reduced` once, pass it down)
- Modify: `src/ui/scenes/downloadGuide/index.tsx` (gold shiver on a failed layer)
- Modify: `src/ui/theme/app.css` (`.seal-button__ring`, `.guide__layer[data-shiver='yes']`)
- Test: `test/ui/components/chrome.test.tsx` (add cases; every existing case stays untouched)
- Test: `test/ui/scenes/downloadGuide/index.test.tsx` (add a case)

**Interfaces:**
- Consumes: `sealPress`, `sealRing`, `figureWrite`, `goldShiver`, `odometerRoll` from `src/ui/motion/variants`;
  `useMotionPrefs`.
- Produces:
  - `SealButton` renders `<motion.button … initial="idle" whileTap="pressed">` containing
    `<motion.span className="seal-button__ring" data-seal-ring aria-hidden="true" variants={sealRing} />`. The
    span **must** be a `motion.span`: framer only propagates a variant label to motion children, so a plain
    `<span>` would make `sealRing` dead and §4's expanding ring would silently not ship.
  - `LedgerRow`'s existing value paragraph becomes `<motion.p className="ledger-row__value"
    key={row.paise ?? row.text} variants={figureWrite} initial="hidden" animate="visible">`. The key is the whole
    causal mechanism: the figure remounts exactly when its own value changes, so sealing a row (a `state`
    change) never rewrites it, and no diff store or helper is needed. Under reduced motion, render the plain
    `<p className="ledger-row__value">` it renders today — no bindings, no style attribute.
  - `LedgerRow` and `SealButton` gain `reduced?: boolean` (default `false`, so every existing call site and
    test renders exactly what it renders today). `Review` reads `useMotionPrefs()` **once** and passes it to
    each row. `useMotionPrefs` writes `data-motion` on `<html>` on mount, so one call per row would mean dozens
    of style-invalidating attribute writes on a review screen. The island is a single instance, so it reads the
    preference itself and needs no prop.
  - `DynamicIsland` rolls its existing `.dynamic-island__figure` paragraph with
    `variants={odometerRoll} initial="rest" animate="roll" key={taxPaise}`. The labels are `rest`/`roll` —
    `initial="hidden"` would be a silent no-op.
  - A `.guide__layer` whose verdict is `fail` gets `variants={goldShiver} initial="idle" animate="shiver"`
    (labels `idle`/`shiver`) and `data-shiver="yes"`.

- [ ] **Step 1: Write the failing tests**

`LedgerRow` and `SealButton` take `reduced?: boolean`; `Review` reads the preference once and passes it down.
The prop defaults to `false` so every existing `chrome.test.tsx` case keeps rendering exactly what it renders
today, unchanged. Add the two seal cases **inside the existing `describe('SealButton')`**:

```tsx
it('carries a ring that can expand from the press', () => {
  const { container } = render(<SealButton sealed={false} onSeal={vi.fn()} />);
  const ring = container.querySelector('[data-seal-ring]');

  expect(ring?.getAttribute('aria-hidden')).toBe('true');
});

it('drops the ring when the device asks for less motion', () => {
  const { container } = render(<SealButton sealed={false} onSeal={vi.fn()} reduced />);

  expect(container.querySelector('[data-seal-ring]')).toBeNull();
});

it('still seals exactly once with motion attached', () => {
  const seal = vi.fn();
  render(<SealButton sealed={false} onSeal={seal} />);

  fireEvent.click(screen.getByRole('button'));

  expect(seal).toHaveBeenCalledTimes(1);
});
```

Index the island case **inside the existing `describe('DynamicIsland')`**:

```tsx
it('rolls the figure when the tax changes, and not before', () => {
  const { container, rerender } = render(<DynamicIsland regime="new" taxPaise={100} />);
  const first = container.querySelector('.dynamic-island__figure');

  rerender(<DynamicIsland regime="new" taxPaise={100} />);
  expect(container.querySelector('.dynamic-island__figure')).toBe(first);

  rerender(<DynamicIsland regime="new" taxPaise={200} />);
  expect(container.querySelector('.dynamic-island__figure')).not.toBe(first);
});
```

Add the two row cases **inside the existing `describe('LedgerRow')`**, which already owns the `row(state)`
factory they use:

```tsx
it('rewrites the figure only when its own value moves', () => {
  const amount = row('sealed');
  const { container, rerender } = render(<LedgerRow row={amount} />);
  const first = container.querySelector('.ledger-row__value');

  rerender(<LedgerRow row={{ ...amount, state: 'unsealed' }} />);
  expect(container.querySelector('.ledger-row__value')).toBe(first);

  rerender(<LedgerRow row={{ ...amount, paise: 250 }} />);
  expect(container.querySelector('.ledger-row__value')).not.toBe(first);
});

it('leaves the figure unbound when the device asks for less motion', () => {
  const { container } = render(<LedgerRow row={row('sealed')} reduced />);

  expect(container.querySelector('.ledger-row__value')?.hasAttribute('style')).toBe(false);
});
```

In `downloadGuide/index.test.tsx`, the shiver case needs a side that actually fails a verdict — the shared
`side()` fixture fails only L3, which renders no verdict at all:

```tsx
it('shivers the gold edge on a failed layer, never a red box', async () => {
  await saveSession({
    chosenRegime: 'new',
    result: result({
      forms: {
        old: side({ regime: 'old' }),
        new: side({
          runs: {
            L1: { pass: true, errors: [] },
            L2: { pass: false, errors: ['Verification: Place is required before filing.'] },
            L3: { pass: false, errors: [] },
          },
        }),
      },
    }),
  });
  const { container } = render(<DownloadGuide />);

  const failed = container.querySelector('[data-verdict="fail"]');
  expect(failed).toBeTruthy();
  expect(failed?.closest('.guide__layer')?.getAttribute('data-shiver')).toBe('yes');
});
```

- [ ] **Step 2: Run to verify the failure**

Run: `npx vitest run test/ui/components/chrome.test.tsx`
Expected: FAIL — no `[data-seal-ring]`.

- [ ] **Step 3: Implement**

`whileTap` on the seal is a press state, not a second click path: the existing `onClick` guard is untouched, so
`chrome.test.tsx`'s "does not double-fire from a pointer press alone" case must stay green **without
modification**.

Each component takes `reduced` as a prop and renders the same children either way — a plain element, or a
`motion.*` with its variants. Write the branch explicitly; a `const Value = reduced ? 'p' : motion.p` union is
not worth the type noise:

```tsx
// LedgerRow
export function LedgerRow({ row, reduced = false }: LedgerRowProps) {
  const value = row.paise !== undefined ? formatRupees(row.paise) : (row.text ?? '');
  const key = row.paise ?? row.text;
  ...
  {reduced ? (
    <p className="ledger-row__value" key={key}>{value}</p>
  ) : (
    <motion.p
      className="ledger-row__value"
      key={key}
      variants={figureWrite}
      initial="hidden"
      animate="visible"
    >
      {value}
    </motion.p>
  )}
```

`initial={false}` is not enough on its own: framer still writes an inline `opacity` for the visible state, and
`chrome.test.tsx` asserts the reduced element carries no `style` attribute at all.

Same shape elsewhere: `DynamicIsland` renders `<p key={taxPaise}>` versus `motion.p` with
`variants={odometerRoll} initial="rest" animate="roll"` (it reads the preference itself — one instance);
`SealButton` renders `<button>` versus `motion.button` with `initial="idle" whileTap="pressed"`, and renders the
`motion.span` ring only when motion is allowed. `goldShiver` sits on the failing layer, so a reduced visitor gets
the layer with no `data-shiver` and no animation.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run test/ui/components/chrome.test.tsx test/ui/scenes/downloadGuide/index.test.tsx test/ui/motion/motion.test.ts`
Expected: PASS. `motion.test.ts` gates the variant keys — a variant that animates anything but
transform/opacity must fail there, not pass silently.

- [ ] **Step 5: Commit**

```bash
git add src/ui/components/SealButton/index.tsx src/ui/components/LedgerRow/index.tsx src/ui/components/DynamicIsland/index.tsx src/ui/scenes/review/index.tsx src/ui/scenes/downloadGuide/index.tsx src/ui/theme/app.css test/ui/components/chrome.test.tsx test/ui/scenes/downloadGuide/index.test.tsx
git commit -m "feat(app): press the seal, let the figures rewrite themselves"
```

---

### Task 6: Gates, baselines, and the honest status

**Files:**
- Modify: `test/e2e-ui/visual.spec.ts` (one new landing baseline, reduced motion)
- Modify: `AGENTS.md` and `Docs/ITRBridge-deferred.md` (what landed, what still does not exist)

**Interfaces:**
- Consumes: everything above.
- Produces: a green branch and an accurate register.

- [ ] **Step 1: Add the landing baseline**

```ts
test('the reduced landing is the static page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  // `/` is server-rendered, so the first paint is the full-motion DOM. Wait for hydration to
  // hand over to the reduced path before the screenshot, or which DOM is captured varies run to run.
  await expect(page.locator('[data-hold]')).toHaveCount(6);
  await expect(page.locator('[data-trailer-scene="drop"]')).toHaveCSS('position', 'static');
  await expect(page).toHaveScreenshot('landing-hero.png', {
    animations: 'disabled',
    maxDiffPixelRatio: 0.02,
  });
});
```

Run: `npx playwright test test/e2e-ui/visual.spec.ts --update-snapshots`
Expected: `landing-hero.png` created; the three `/app` baselines **unchanged**.

- [ ] **Step 2: Run every gate, one command per line**

Run: `npm run copy:types`
Run: `npx vitest run`
Run: `npx tsc --noEmit`
Run: `npx astro build`
Run: `npm run budget`
Run: `npx playwright test`

Expected: Vitest fully green (the count grows from 1056); `tsc` silent; build complete; budget under
400.0 KB for `/`; Playwright green with `landing-hero.png` added and the rest untouched.

- [ ] **Step 3: Walk it in a browser, both themes, 390 px and 1280 px**

`npm run dev`, then `/` and `/app`. Confirm by eye: scenes pin and hand over, the toggle flips the landing, the
seal presses, the island rolls after a recompile, and nothing is clipped at 390 px.

- [ ] **Step 4: Update the register with what actually exists**

Replace the phase-B clauses in both files with the landed commit range and an explicit list of what is still
absent (the §3.3 stamp, the ledger chapters, the tax-and-interest why, the TCS/advance/self-assessment refs, the
why-drawer escalation, per-source TDS precision). Do not mark anything DONE that Step 2 did not prove.

- [ ] **Step 5: Commit**

```bash
git add test/e2e-ui/visual.spec.ts test/e2e-ui/visual.spec.ts-snapshots AGENTS.md Docs/ITRBridge-deferred.md
git commit -m "test(ui): gate the reduced landing and record what phase B left open"
```
