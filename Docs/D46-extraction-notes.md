# D46 extraction notes — AY 2026-27 utility field maps

Date: 2026-11-06. Closes D46.

## What was missing

The AY 2026-27 utility field map — the list that says which JSON paths the
offline utility reads. The pipeline's L3 check compared compiled returns against
the AY 2024-25 map, which reported 32/117/160/40 AY-2026 leaves as unmapped.

## Where the map was found

The Windows 1.2.5 package is a launcher plus an encrypted setup program; it does
not expose an `app.asar`. The official Mac 1.2.5 package is a Wails app and
carries the maps as `staticMapITR1…4` constructors inside its embedded program.
Those constructors hold the same `FieldName` / `JSONTag` / `DataType` / `Pattern`
metadata the utility uses.

Source:

- URL: <https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-10/ITDe-Filing-2026-1.2.5.dmg_.zip>
- zip sha256: `061A8E0DB0D4A7F15A2B5C5FB48B5A75DC4607EDB5701BDB25A8CC41CBD0BFAE`
- dmg sha256: `8D38D24D1099A33F403525748DE1DCD536C914AFC4BDAFD36BFF6E2DA2A0735F`
- program sha256: `B0B2EC395B56B6CA9B2402F496526C4906CAD92B82536A8B813D4258A83FC844`
- program path: `ITDe-Filing-2026.app/Contents/MacOS/ITDe-Filing-2026-Setup-1.2.5`

## How to regenerate

1. Download the zip above and extract the `.dmg`.
2. Open the DMG (7-Zip 22 reads the APFS image) and extract
   `ITDe-Filing-2026.app`.
3. Run:

   ```bash
   node scripts/build-utility-templates.mjs \
     Research/cbdt-utility/mac2026/dmg/ITDe-Filing-2026.app/Contents/MacOS/ITDe-Filing-2026-Setup-1.2.5
   ```

The script evaluates only the `new Map([...])` literals, writes
`data/cbdt/templates/uploaditr{1..4}_2026.json`, and exits non-zero if any
required schema path is unmapped. Do not edit the generated files by hand.

## The two gaps the utility map leaves

The utility map is not a one-to-one image of the schema:

1. **80G donation rows.** The utility keeps one `DoneeWithPan` row; the schema
   has four buckets (`Don100Percent`, `Don50PercentNoApprReqd`,
   `Don100PercentApprReqd`, `Don50PercentApprReqd`). The script adds every row
   field under all four buckets, read from `definitions.Schedule80G` in each
   form's 2026 schema. This is what the old "wrong L3 error on a real 80G return"
   warning referred to.
2. **Clause iv/7 proviso 139(1).** The utility key spells the array
   `Clauseiv7provisio139iDtls`; the schema path is
   `clauseiv7provisio139iDtls`. The script adds the two fields from
   `definitions.clauseiv7provisio139iType` with the schema's lower-case path.

## Verification

- `node scripts/build-utility-templates.mjs …` reports 0 required paths missing
  for ITR-1, ITR-2, ITR-3 and ITR-4.
- `test/core/templateL3.test.ts` builds the full schema skeleton for each form
  and asserts zero unmapped leaves.
- The ITR-1 compiled-return test in `test/core/e2e.test.ts` gates on L1, L2 and
  L3; the full-skeleton tests cover all four forms.
- `npx playwright test test/e2e-ui/journey.spec.ts -g "empty-handed"` passes and
  the file screen shows all three layers passing.

The AY 2024-25 maps stay in `data/cbdt/templates/` for the L3 mechanism
regression tests; the pipeline no longer uses them.

## Remaining limit

The map is the utility's own field list, not a run of the utility itself. A real
import of a compiled file into the 1.2.5 utility is still the final end-to-end
proof; that is a pilot check, not a template gap.

## Side observation

The same binary carries `SW10012627`, the official utility's own signing id.
ITRBridge does not use it and does not sign files with it; the direct-upload
notes in `Research/direct-upload-verification.md` still say to register our own
id instead of impersonating the utility.
