# Form 16 fixtures (real, publicly hosted sample certificates)

Founder directive 2026-10-23: fixtures are real sample certificates sourced from the internet —
never generated. Both carry dummy/redacted data.

| File | Source URL | SHA-256 |
|---|---|---|
| `cleartax_sample.pdf` | https://assets1.cleartax-cdn.com/cleartax/images/1655725194_sampleform16.pdf | `6ecea2df67d68355c498aa494d55dc6aed8ca3e3ae92c790ef7f344c009578ef` |
| `traces_partb_sample.pdf` | https://raw.githubusercontent.com/Dhl26/TRACES-Form16-Part-B-Parser/main/Sample-Form16-With-TRACES-PartB.pdf | `01bf41eeec65dbf03242c58130ad992895a412d9f2f13576237572444d365347` |

- ClearTax sample: Part A + Part B, AY 2022-23 (Deloitte Support Services, dummy employee data).
- TRACES sample: Part B only, AY 2019-20 (dummy employer/employee data).

Re-download and diff the hashes if a fixture ever needs to be replaced; a changed hash is a
different document and its pinned expectations must be re-derived from the PDF text.
