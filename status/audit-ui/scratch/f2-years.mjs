import { readFileSync } from 'node:fs';

const paid = JSON.parse(readFileSync('data/ui/sections/paid.en.json', 'utf8'));
const tdsYear = paid.fields.find((f) => f.id === 'tdsRows').fields.find((f) => f.id === 'year');
const tcsYear = paid.fields.find((f) => f.id === 'tcsRows').fields.find((f) => f.id === 'year');
console.log('UI TDS years:', tdsYear.options.map((o) => o.value).join(', '));
console.log('UI TCS years:', tcsYear.options.map((o) => o.value).join(', '));

for (const form of ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4']) {
  const file = `data/cbdt/ITR-${form.slice(4)}_2026_Main_V${form === 'ITR-2' ? '1.2' : '1.1'}.json`;
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const def = form === 'ITR-1'
    ? doc.definitions.TDSonOthThanSal.properties.DeductedYr
    : form === 'ITR-4'
      ? doc.definitions.TDSonOthThanSalDtls.properties.DeductedYr
      : doc.definitions.DeductedYr;
  console.log(form, 'DeductedYr:', JSON.stringify(def.type), def.enum.join(','));
}
