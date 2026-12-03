const ROOT = require('path').resolve(__dirname, '../../..');
const Ajv = require('ajv');
const draft04 = require('ajv/lib/refs/json-schema-draft-04.json');
const FORMS = {
  'ITR-1': ROOT + '/data/cbdt/ITR-1_2026_Main_V1.1.json',
  'ITR-2': ROOT + '/data/cbdt/ITR-2_2026_Main_V1.2.json',
  'ITR-3': ROOT + '/data/cbdt/ITR-3_2026_Main_V1.1.json',
  'ITR-4': ROOT + '/data/cbdt/ITR-4_2026_Main_V1.1.json',
};
const schemas = {};
for (const [k, p] of Object.entries(FORMS)) schemas[k] = require(p);
const ajv = new Ajv({ schemaId: 'id', meta: false, allErrors: true });
ajv.addMetaSchema(draft04);

const d1 = schemas['ITR-1'].definitions;
console.log('== endWithDigit ==');
console.log(JSON.stringify(d1.endWithDigit));
console.log('== nonZeroString ==');
console.log(JSON.stringify(d1.nonZeroString));

const bankSchema = { $schema: 'http://json-schema.org/draft-04/schema#', definitions: d1, ...d1.BankDetailType };
const validateBank = ajv.compile(bankSchema);
console.log('\n== BankAccountNo: does the repo pattern accept what the schema rejects? ==');
for (const value of ['1234A', '1234a', 'ABCD1234', '1234/5678-9', '1234-', 'A1B2C3', '123456789012345678901']) {
  const row = {
    IFSCCode: 'HDFC0001234', BankName: 'HDFC BANK', BankAccountNo: value,
    AccountType: 'SB', UseForRefund: 'true',
  };
  const ok = validateBank(row);
  console.log(value.padEnd(24), 'ajv', ok ? 'pass' : 'FAIL',
    ok ? '' : JSON.stringify(validateBank.errors.map((e) => e.dataPath + ' ' + e.message)));
}

console.log('\n== EmployerCategory per form ==');
for (const k of Object.keys(FORMS)) {
  const d = schemas[k].definitions;
  console.log(k, JSON.stringify(d.PersonalInfo.properties.EmployerCategory));
}

console.log('\n== SecondaryAdd ==');
for (const k of Object.keys(FORMS)) {
  console.log(k, JSON.stringify(schemas[k].definitions.PersonalInfo.properties.SecondaryAdd));
}

console.log('\n== Address.required per form ==');
for (const k of Object.keys(FORMS)) {
  console.log(k, JSON.stringify(schemas[k].definitions.Address.required));
}

console.log('\n== StateCode enum identical across forms ==');
const base = JSON.stringify(d1.StateCode.enum);
for (const k of Object.keys(FORMS)) {
  console.log(k, JSON.stringify(schemas[k].definitions.StateCode.enum) === base ? 'same' : 'DIFFERS');
}

console.log('\n== verification Date/Place/Daily ==');
for (const k of Object.keys(FORMS)) {
  const v = schemas[k].definitions.Verification;
  console.log(k, 'required', JSON.stringify(v.required));
}
