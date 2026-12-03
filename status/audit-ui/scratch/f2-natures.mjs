// Read-only: compare the UI nature-of-business list with the schema enums per form.
import { readFileSync } from 'node:fs';

const natures = JSON.parse(readFileSync('data/ui/business-natures.en.json', 'utf8'));
const forms = {
  'ITR-3': 'data/cbdt/ITR-3_2026_Main_V1.1.json',
  'ITR-4': 'data/cbdt/ITR-4_2026_Main_V1.1.json',
};

for (const [form, file] of Object.entries(forms)) {
  const defs = JSON.parse(readFileSync(file, 'utf8')).definitions;
  const ad = defs.NatOfBus44AD?.properties?.CodeAD?.enum ?? [];
  const ada = defs.NatOfBus44ADA?.properties?.CodeADA?.enum ?? [];
  const uiAd = natures.filter((row) => row.ad).map((row) => row.code);
  const uiAda = natures.filter((row) => row.ada).map((row) => row.code);
  console.log(form, 'schema CodeAD', ad.length, 'schema CodeADA', ada.length);
  console.log(form, 'UI ad', uiAd.length, 'missing from AD enum', uiAd.filter((c) => !ad.includes(c)).length);
  console.log(form, 'UI ada', uiAda.length, 'missing from ADA enum', uiAda.filter((c) => !ada.includes(c)).length);
  console.log(form, 'sample missing AD', uiAd.filter((c) => !ad.includes(c)).slice(0, 8));
  console.log(form, 'sample missing ADA', uiAda.filter((c) => !ada.includes(c)).slice(0, 8));
}

// ITR-3 writes CodeAD/CodeADA too, but check its PartA_GEN2 NatureOfBusiness enum as well.
const itr3 = JSON.parse(readFileSync(forms['ITR-3'], 'utf8')).definitions;
const gen2 = itr3.PartA_GEN2;
const nat = gen2?.properties?.NatOfBus?.properties?.NatureOfBusiness?.items;
console.log('ITR-3 PartA_GEN2 NatureOfBusiness props', nat ? Object.keys(nat.properties ?? {}) : 'not found');
