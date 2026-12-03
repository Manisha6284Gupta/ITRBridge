// Format-1 audit probe: reads the real AY 2026-27 schemas. No repo file is modified.
const Ajv = require('ajv');
const draft04 = require('ajv/lib/refs/json-schema-draft-04.json');

const ROOT = require('path').resolve(__dirname, '../../..');
const FORMS = {
  'ITR-1': ROOT + '/data/cbdt/ITR-1_2026_Main_V1.1.json',
  'ITR-2': ROOT + '/data/cbdt/ITR-2_2026_Main_V1.2.json',
  'ITR-3': ROOT + '/data/cbdt/ITR-3_2026_Main_V1.1.json',
  'ITR-4': ROOT + '/data/cbdt/ITR-4_2026_Main_V1.1.json',
};
const schemas = {};
for (const [k, p] of Object.entries(FORMS)) schemas[k] = require(p);
const d1 = schemas['ITR-1'].definitions;

function ajvFor() {
  const ajv = new Ajv({ schemaId: 'id', meta: false, allErrors: true });
  ajv.addMetaSchema(draft04);
  return ajv;
}
const ajv = ajvFor();

const show = (label, v) => console.log(label.padEnd(58), JSON.stringify(v));
const line = (t) => console.log('\n=== ' + t + ' ' + '='.repeat(Math.max(0, 60 - t.length)));

line('1. Identity patterns and limits (ITR-1 definitions)');
show('PersonalInfo.PAN', d1.PersonalInfo.properties.PAN);
show('PersonalInfo.DOB', d1.PersonalInfo.properties.DOB);
show('AssesseeName', d1.AssesseeName.properties);
show('Address.ResidenceNo', d1.Address.properties.ResidenceNo);
show('Address.LocalityOrArea', d1.Address.properties.LocalityOrArea);
show('Address.CityOrTownOrDistrict', d1.Address.properties.CityOrTownOrDistrict);
show('Address.PinCode', d1.Address.properties.PinCode);
show('Address.MobileNo', d1.Address.properties.MobileNo);
show('Address.EmailAddress', d1.Address.properties.EmailAddress);
show('Address.StateCode.enum', d1.Address.properties.StateCode.enum);
show('Address.CountryCode.$ref', d1.Address.properties.CountryCode);
show('CountryCode.enum has 91', d1.CountryCode.enum.includes('91'));
show('Address.required', d1.Address.required);
show('Verification.Declaration', d1.Verification.properties.Declaration.properties);
show('Verification.Capacity (ITR-1)', d1.Verification.properties.Capacity.enum);
show('Verification.required (ITR-1)', d1.Verification.required);
show('Verification.Date (ITR-1)', d1.Verification.properties.Date);
show('FilingStatus.ReturnFileSec.enum (ITR-1)', d1.FilingStatus.properties.ReturnFileSec.enum);
show('FilingStatus.ReceiptNo', d1.FilingStatus.properties.ReceiptNo);
show('FilingStatus.OrigRetFiledDate', d1.FilingStatus.properties.OrigRetFiledDate);
show('BankDetailType.AccountType (ITR-1)', d1.BankDetailType.properties.AccountType.enum);
show('BankDetailType.required', d1.BankDetailType.required);
show('BankDetailType.BankAccountNo', d1.BankDetailType.properties.BankAccountNo);
show('BankDetailType.IFSCCode', d1.BankDetailType.properties.IFSCCode);
show('nonZeroString', d1.nonZeroString);
show('nonEmptyString', d1.nonEmptyString);

line('2. Per-form enum differences');
for (const k of Object.keys(FORMS)) {
  const d = schemas[k].definitions;
  show(k + ' Capacity', d.Verification.properties.Capacity.enum);
  show(k + ' AccountType', d.BankDetailType.properties.AccountType.enum);
  show(k + ' Form10IEAEarlierAYOldRegime',
    d.FilingStatus.properties.Form10IEAEarlierAYOldRegime ?? 'absent');
  show(k + ' AadhaarCardNo', d.PersonalInfo.properties.AadhaarCardNo);
  show(k + ' PersonalInfo.required', d.PersonalInfo.required);
}
const d2 = schemas['ITR-2'].definitions;
show('ITR-2 Verification.required', d2.Verification.required);
show('ITR-2 Verification.Date', d2.Verification.properties.Date);
show('ITR-2 Verification.Place required?', d2.Verification.required.includes('Place'));
const d3 = schemas['ITR-3'].definitions;
show('ITR-3 Verification.required', d3.Verification.required);
show('ITR-3 FilingStatus.required', d3.FilingStatus.required);
const d4 = schemas['ITR-4'].definitions;
show('ITR-4 Verification.required', d4.Verification.required);
show('ITR-4 FilingStatus.required', d4.FilingStatus.required);
show('ITR-1 ItrFilingDueDate.pattern', d1.FilingStatus.properties.ItrFilingDueDate.pattern);
show('ITR-3 ItrFilingDueDate.enum', d3.FilingStatus.properties.ItrFilingDueDate.enum);
show('ITR-4 ItrFilingDueDate.pattern', d4.FilingStatus.properties.ItrFilingDueDate.pattern);

line('3. Ajv on Address: one valid baseline, then one bad value each');
const addressSchema = {
  $schema: 'http://json-schema.org/draft-04/schema#',
  definitions: d1,
  ...d1.Address,
};
const validateAddress = ajv.compile(addressSchema);
const BASE = {
  ResidenceNo: '12A',
  LocalityOrArea: 'MG Road',
  CityOrTownOrDistrict: 'Pune',
  StateCode: '27',
  CountryCode: '91',
  CountryCodeMobile: 91,
  MobileNo: 9876543210,
  EmailAddress: 'john.itr@gmail.com',
  PinCode: 411001,
};
function addr(label, patch, delKeys = []) {
  const value = { ...BASE, ...patch };
  for (const k of delKeys) delete value[k];
  const ok = validateAddress(value);
  const errs = ok ? [] : validateAddress.errors.map((e) => e.dataPath + ' ' + e.message);
  console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok ? '' : '  -> ' + JSON.stringify(errs)));
}
addr('baseline (all valid)');
addr('email "john+itr@gmail.com"', { EmailAddress: 'john+itr@gmail.com' });
addr('email "john@x.com." (trailing dot)', { EmailAddress: 'john@x.com.' });
addr('email 130 chars', { EmailAddress: 'a'.repeat(118) + '@gmail.com' });
addr('mobile "0123456789" as string', { MobileNo: '0123456789' });
addr('mobile 1234567890 (leading zero dropped)', { MobileNo: 1234567890 });
addr('mobile missing (writer refused "0123456789")', {}, ['MobileNo']);
addr('pin "012345" as string', { PinCode: '012345' });
addr('pin 12345 (leading zero dropped to 5 digits)', { PinCode: 12345 });
addr('pin missing (writer refused "012345")', {}, ['PinCode']);
addr('ResidenceNo 51 chars', { ResidenceNo: 'x'.repeat(51) });
addr('LocalityOrArea 51 chars', { LocalityOrArea: 'x'.repeat(51) });
addr('CityOrTownOrDistrict 51 chars', { CityOrTownOrDistrict: 'x'.repeat(51) });
addr('DOB is a separate definition, not in Address');

line('4. Ajv on PersonalInfo / DOB 2026-06-01 vs 2026-03-31');
const personalSchema = {
  $schema: 'http://json-schema.org/draft-04/schema#',
  definitions: d1,
  ...d1.PersonalInfo,
};
const validatePersonal = ajv.compile(personalSchema);
const PI = {
  AssesseeName: { FirstName: 'Asha', SurNameOrOrgName: 'Rao' },
  PAN: 'ABCDE1234F',
  Address: BASE,
  SecondaryAdd: 'N',
  DOB: '1990-01-01',
  EmployerCategory: 'OTH',
};
for (const dob of ['2026-03-31', '2026-06-01', '2027-01-01', '1899-01-01']) {
  const v = { ...PI, DOB: dob };
  const ok = validatePersonal(v);
  console.log((ok ? 'PASS ' : 'FAIL ') + 'PersonalInfo.DOB ' + dob +
    (ok ? '' : '  -> ' + JSON.stringify(validatePersonal.errors.map((e) => e.dataPath + ' ' + e.message))));
}

line('5. Ajv integer + pattern quirk (PinCode / MobileNo)');
const intPattern = ajv.compile({
  $schema: 'http://json-schema.org/draft-04/schema#',
  type: 'integer',
  pattern: '[1-9]{1}[0-9]{5}',
});
console.log('PASS/FAIL integer 12345 against type integer + pattern "[1-9][0-9]{5}":', intPattern(12345),
  intPattern(12345) ? '' : JSON.stringify(intPattern.errors));

line('6. UI regex, writer regex and schema pattern side by side');
const UI = {
  pin: /^\d{6}$/,
  mobile: /^\d{10}$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
};
const WRITER = {
  pin: /^[1-9]\d{5}$/,
  mobile: /^[1-9]\d{4,9}$/,
};
const SCHEMA_PAT = {
  email: new RegExp(d1.Address.properties.EmailAddress.pattern),
  pin: new RegExp(d1.Address.properties.PinCode.pattern),
  mobile: new RegExp(d1.Address.properties.MobileNo.pattern),
  ifsc: new RegExp(d1.BankDetailType.properties.IFSCCode.pattern),
};
const cases = [
  ['pin', '012345'],
  ['pin', '411001'],
  ['mobile', '0123456789'],
  ['mobile', '9876543210'],
  ['email', 'john+itr@gmail.com'],
  ['email', 'john.itr@gmail.com'],
  ['email', 'john@x.com.'],
  ['ifsc', 'HDFC0001234'],
  ['ifsc', 'HDFC1001234'],
];
for (const [kind, value] of cases) {
  console.log(
    kind.padEnd(7),
    value.padEnd(22),
    'UI', UI[kind].test(value) ? 'pass' : 'FAIL',
    '| writer', WRITER[kind] ? (WRITER[kind].test(value) ? 'pass' : 'FAIL') : 'n/a',
    '| schema', SCHEMA_PAT[kind].test(value) ? 'pass' : 'FAIL',
  );
}

line('7. Bank account number: the repo test value with a leading zero');
const validBank = (value) =>
  !/^0+$/.test(value) &&
  /^[a-zA-Z0-9]([\/-]?(((\d*[1-9]\d*)*[a-zA-Z\/-])|(\d*[1-9]\d*[a-zA-Z]*))+)*[0-9]*$/.test(value);
const bankSchema = {
  $schema: 'http://json-schema.org/draft-04/schema#',
  definitions: d1,
  ...d1.BankDetailType,
};
const validateBank = ajv.compile(bankSchema);
for (const value of ['0987654321', '123456789012', '0000000000', '1234 5678', '1234/5678-9']) {
  const row = {
    IFSCCode: 'HDFC0001234', BankName: 'HDFC BANK', BankAccountNo: value,
    AccountType: 'SB', UseForRefund: 'true',
  };
  const ok = validateBank(row);
  console.log(
    value.padEnd(14),
    'validBankAccountNumber', validBank(value) ? 'pass' : 'FAIL',
    '| ajv', ok ? 'pass' : 'FAIL',
    ok ? '' : JSON.stringify(validateBank.errors.map((e) => e.dataPath + ' ' + e.message)),
  );
}
