# Self-hosted fonts

The three faces are SIL Open Font License 1.1 (see `OFL.txt`), downloaded as Google Fonts woff2 subsets
(`latin` + `latin-ext` — `latin-ext` is the subset that carries the rupee sign, U+20B9). Nothing is fetched
at runtime; the page must stay at zero network calls.

The caps below are asserted by `test/ui/theme/theme.test.ts`. Raising a cap is a deliberate decision — it
spends the 400 KB landing budget (Global Constraints, UI plan).

| file | cap (bytes) |
|---|---|
| fraunces-latin.woff2 | 70000 |
| fraunces-latin-ext.woff2 | 61000 |
| space-grotesk-latin.woff2 | 23500 |
| space-grotesk-latin-ext.woff2 | 20000 |
| jetbrains-mono-latin.woff2 | 33000 |
| jetbrains-mono-latin-ext.woff2 | 12500 |

Fraunces — Undercase Type · Space Grotesk — Florian Karsten · JetBrains Mono — JetBrains.

Measured `/` payload at Task 2: **206.9 KB brotli** (six fonts + inline CSS + HTML), leaving ~193 KB of the
400 KB budget for the React island, Framer Motion and copy data. `npm run budget` prints the breakdown.
