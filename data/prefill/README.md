# Prefill key maps (official, extracted)

Provenance: `Research/cbdt-utility/u2024/resources/app.asar` →
`dist/main/assets/js/itr{1,2,3,4}_2024.json` (the Common Offline Utility's own prefill
mapping files, extracted 2026-10-23 with `npx @electron/asar extract-file`).

Each file is the utility's mapping table `form field id → prefill camelCase path`
(e.g. `personalInfo.pan`, `form26as.taxPayments.taxPayment[bsrCode,dateDep,srlNoOfChaln,amt]`).
Together they are the authoritative prefill key list — no taxpayer login or private file needed.

Year caveat (same as the L3 templates, plan Task 23): these are the **AY 2024-25** files; the
AY 2026-27 container is encrypted, so the 2024 key map is the available fallback. A key not present
here must surface as `unknownKeys`, never be silently dropped. When a decrypted AY 2026-27 utility
becomes available, re-extract and diff.

These files are **input data** for Task 11 (do not edit by hand). The Task 11 mapper derives its
whitelist from them and validates every value at the parse boundary (register D13).
