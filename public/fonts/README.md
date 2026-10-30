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
| bricolage-grotesque-latin.woff2 | 78000 |
| bricolage-grotesque-latin-ext.woff2 | 31500 |
| public-sans-latin.woff2 | 27500 |
| public-sans-latin-ext.woff2 | 19000 |

Fraunces — Undercase Type · Space Grotesk — Florian Karsten · JetBrains Mono — JetBrains ·
Bricolage Grotesque — Mathieu Triay · Public Sans — US Web Design System.

The last four are the landing page's `paper` preset; Fraunces and Space Grotesk remain for the
`ledger` preset and for `/app`, so switching `preset` in `data/ui/landing.en.json` needs no download.

Measured `/` payload at Task 2: **206.9 KB brotli** (six fonts + inline CSS + HTML). There is no page weight
limit: the 400 KB landing budget was withdrawn by the founder on 2026-10-30. Keep the fonts sensible anyway —
every face in this folder is a file the browser has to fetch.
