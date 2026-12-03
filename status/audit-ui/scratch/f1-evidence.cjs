// Focused evidence for FORMAT-1.md. Reads the real AY 2026-27 schemas; changes nothing.
const ROOT = require('path').resolve(__dirname, '../../..');
const Ajv = require('ajv');
const draft04 = require('ajv/lib/refs/json-schema-draft-04.json');
const S = {
  'ITR-1': require(ROOT + '/data/cbdt/ITR-1_2026_Main_V1.1.json'),
  'ITR-2': require(ROOT + '/data/cbdt/ITR-2_2026_Main_V1.2.json'),
  'ITR-3': require(ROOT + '/data/cbdt/ITR-3_2026_Main_V1.1.json'),
  'ITR-4': require(ROOT + '/data/cbdt/ITR-4_2026_Main_V1.1.json'),
};
const D = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.definitions]));
const ajv = new Ajv({ schemaId: 'id', meta: false, allErrors: true });
ajv.addMetaSchema(draft04);
const d1 = D['ITR-1'];

console.log('## identity limits');
console.log('PAN pattern           ', d1.PersonalInfo.properties.PAN.pattern);
console.log('DOB pattern           ', d1.PersonalInfo.properties.DOB.pattern);
console.log('DOB description       ', d1.PersonalInfo.properties.DOB.description);
console.log('FirstName maxLength   ', d1.AssesseeName.properties.FirstName.maxLength);
console.log('MiddleName maxLength  ', d1.AssesseeName.properties.MiddleName.maxLength);
console.log('SurName maxLength     ', d1.AssesseeName.properties.SurNameOrOrgName.maxLength);
console.log('Email maxLength       ', d1.Address.properties.EmailAddress.maxLength);
console.log('Email pattern         ', d1.Address.properties.EmailAddress.pattern);
console.log('MobileNo              ', JSON.stringify(d1.Address.properties.MobileNo));
console.log('PinCode               ', JSON.stringify(d1.Address.properties.PinCode));
console.log('ResidenceNo maxLength ', d1.Address.properties.ResidenceNo.maxLength);
console.log('Locality maxLength    ', d1.Address.properties.LocalityOrArea.maxLength);
console.log('City maxLength        ', d1.Address.properties.CityOrTownOrDistrict.maxLength);
console.log('Address.required      ', JSON.stringify(d1.Address.required));
console.log('FatherName maxLength  ', d1.Verification.properties.Declaration.properties.FatherName.maxLength);
console.log('Place maxLength       ', d1.Verification.properties.Place.maxLength);
console.log('ReceiptNo pattern     ', d1.FilingStatus.properties.ReceiptNo.pattern);
console.log('OrigRetFiledDate      ', d1.FilingStatus.properties.OrigRetFiledDate.pattern);
console.log('BankName maxLength    ', d1.BankDetailType.properties.BankName.maxLength);
console.log('BankAccountNo maxLen  ', d1.BankDetailType.properties.BankAccountNo.maxLength);
console.log('BankAccountNo pattern ', d1.BankDetailType.properties.BankAccountNo.pattern);
console.log('IFSC pattern          ', d1.BankDetailType.properties.IFSCCode.pattern);
console.log('Bank required         ', JSON.stringify(d1.BankDetailType.required));

console.log('\n## per-form enums');
for (const k of Object.keys(D)) {
  console.log(k,
    '| Capacity', JSON.stringify(D[k].Verification.properties.Capacity.enum),
    '| AccountType', JSON.stringify(D[k].BankDetailType.properties.AccountType.enum),
    '| 10-IEA', JSON.stringify(D[k].FilingStatus.properties.Form10IEAEarlierAYOldRegime?.enum ?? 'absent'),
    '| ReturnFileSec', JSON.stringify(D[k].FilingStatus.properties.ReturnFileSec.enum));
}
for (const k of Object.keys(D)) {
  console.log(k, 'Verification.required', JSON.stringify(D[k].Verification.required));
}
for (const k of Object.keys(D)) {
  console.log(k, 'AadhaarCardNo', JSON.stringify(D[k].PersonalInfo.properties.AadhaarCardNo),
    '| required?', D[k].PersonalInfo.required.includes('AadhaarCardNo'));
}

console.log('\n## Address values through the real schema (ajv)');
const addressSchema = { $schema: 'http://json-schema.org/draft-04/schema#', definitions: d1, ...d1.Address };
const vAddr = ajv.compile(addressSchema);
const BASE = {
  ResidenceNo: '12A', LocalityOrArea: 'MG Road', CityOrTownOrDistrict: 'Pune', StateCode: '27',
  CountryCode: '91', CountryCodeMobile: 91, MobileNo: 9876543210,
  EmailAddress: 'john.itr@gmail.com', PinCode: 411001,
};
function check(label, patch, del = []) {
  const v = { ...BASE, ...patch };
  for (const k of del) delete v[k];
  const ok = vAddr(v);
  console.log(label.padEnd(52), ok ? 'PASS' : 'FAIL ' + JSON.stringify(vAddr.errors.map((e) => e.dataPath + ' ' + e.message)));
}
check('baseline');
check('email 130 chars', { EmailAddress: 'a'.repeat(118) + '@gmail.com' });
check('email john+itr@gmail.com', { EmailAddress: 'john+itr@gmail.com' });
check('mobile 1234567890 (int)', { MobileNo: 1234567890 });
check('mobile 0123456789 (string)', { MobileNo: '0123456789' });
check('mobile missing', {}, ['MobileNo']);
check('pin 12345 (int, 5 digits)', { PinCode: 12345 });
check('pin 012345 (string)', { PinCode: '012345' });
check('pin missing', {}, ['PinCode']);
check('ResidenceNo 51 chars', { ResidenceNo: 'x'.repeat(51) });
check('LocalityOrArea 51 chars', { LocalityOrArea: 'x'.repeat(51) });
check('CityOrTownOrDistrict 51 chars', { CityOrTownOrDistrict: 'x'.repeat(51) });

const personalSchema = { $schema: 'http://json-schema.org/draft-04/schema#', definitions: d1, ...d1.PersonalInfo };
const vPersonal = ajv.compile(personalSchema);
const PI = {
  AssesseeName: { FirstName: 'Asha', SurNameOrOrgName: 'Rao' }, PAN: 'ABCDE1234F',
  Address: BASE, SecondaryAdd: 'N', DOB: '1990-01-01', EmployerCategory: 'OTH',
};
for (const dob of ['2026-03-31', '2026-06-01', '2027-01-01']) {
  const ok = vPersonal({ ...PI, DOB: dob });
  console.log(('DOB ' + dob).padEnd(52), ok ? 'PASS' : 'FAIL ' + JSON.stringify(vPersonal.errors.map((e) => e.dataPath + ' ' + e.message)));
}

console.log('\n## UI regex vs writer regex');
const UI = { pin: /^\d{6}$/, mobile: /^\d{10}$/, ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/, pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/ };
const W = { pin: /^[1-9]\d{5}$/, mobile: /^[1-9]\d{4,9}$/ };
for (const [k, v] of [['pin', '012345'], ['pin', '411001'], ['mobile', '0123456789'], ['mobile', '9876543210']]) {
  console.log(k.padEnd(7), v.padEnd(12), 'UI', UI[k].test(v) ? 'pass' : 'FAIL',
    '| writer', W[k].test(v) ? 'pass' : 'FAIL');
}
