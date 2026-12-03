import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Ajv from 'ajv';

const require = createRequire(import.meta.url);
const draft04 = require('ajv/lib/refs/json-schema-draft-04.json');

const ajv = new Ajv({ schemaId: 'id', meta: false, allErrors: true, logger: false });
ajv.addMetaSchema(draft04);

const doc = JSON.parse(readFileSync('data/cbdt/ITR-2_2026_Main_V1.2.json', 'utf8'));
const itr1 = JSON.parse(readFileSync('data/cbdt/ITR-1_2026_Main_V1.1.json', 'utf8'));
const itr4 = JSON.parse(readFileSync('data/cbdt/ITR-4_2026_Main_V1.1.json', 'utf8'));

const check = (name, schema, value) => {
  const withDefs = schema && schema.$ref === undefined && schema.definitions === undefined
    ? { ...schema, definitions: doc.definitions }
    : schema;
  const ok = ajv.validate(withDefs, value);
  console.log(`${name} => ${ok}${ok ? '' : ' | ' + JSON.stringify(ajv.errors)}`);
};

console.log('-- DeductedYr --');
check('ITR-2 string "2024"', doc.definitions.DeductedYr, '2024');
check('ITR-2 integer 2024', doc.definitions.DeductedYr, 2024);
check('ITR-2 integer 2023', doc.definitions.DeductedYr, 2023);
check('ITR-2 string "2023"', doc.definitions.DeductedYr, '2023');
check('ITR-4 string "2025"', itr4.definitions.TDSonOthThanSalDtls.properties.DeductedYr, '2025');
check('ITR-4 string "2024"', itr4.definitions.TDSonOthThanSalDtls.properties.DeductedYr, '2024');
check('ITR-1 string "2025"', itr1.definitions.TDSonOthThanSal.properties.DeductedYr, '2025');

console.log('-- TaxPayment --');
const payment = doc.definitions.TaxPayment;
check('date 2024-03-15', payment, { BSRCode: '0001234', DateDep: '2024-03-15', SrlNoOfChaln: 1, Amt: 100 });
check('date 2025-04-01', payment, { BSRCode: '0001234', DateDep: '2025-04-01', SrlNoOfChaln: 1, Amt: 100 });
check('BSR 1234567', payment, { BSRCode: '1234567', DateDep: '2025-06-01', SrlNoOfChaln: 1, Amt: 100 });
check('BSR 123456', payment, { BSRCode: '123456', DateDep: '2025-06-01', SrlNoOfChaln: 1, Amt: 100 });
check('BSR 0001ab2 lower', payment, { BSRCode: '0001ab2', DateDep: '2025-06-01', SrlNoOfChaln: 1, Amt: 100 });
check('serial 123456', payment, { BSRCode: '0001234', DateDep: '2025-06-01', SrlNoOfChaln: 123456, Amt: 100 });

console.log('-- TAN --');
const tanSchema = { pattern: doc.definitions.TDSOthThanSalaryDtls.properties.TANOfDeductor.pattern };
check('TAN ABCD12345E', tanSchema, 'ABCD12345E');
check('TAN DELA12345E', tanSchema, 'DELA12345E');

console.log('-- 80E account --');
const e = doc.definitions.Schedule80E.properties.Schedule80EDtls.items.properties.LoanAccNoOfBankOrInstnRefNo;
check('80E account 24 chars', e, 'HDFC00012345678901234');
check('80E account 20 chars', e, 'HDFC0001234567890123');
check('80E account spaces', e, 'HDFC 0001 2345');

console.log('-- 80G --');
const donee = doc.definitions.DoneeWithPan;
const pin = doc.definitions.AddressDetail80G.properties.PinCode;
check('80G PIN 012345 int', pin, 12345);
check('80G PIN 123456 int', pin, 123456);
const name = donee.properties.DoneeWithPanName;
check('80G name 126', name, 'A'.repeat(126));
check('80G name 125', name, 'A'.repeat(125));
const addr = doc.definitions.AddressDetail80G.properties.AddrDetail;
check('80G address 201', addr, 'A'.repeat(201));
check('80G address 200', addr, 'A'.repeat(200));
const city = doc.definitions.AddressDetail80G.properties.CityOrTownOrDistrict;
check('80G city 51', city, 'A'.repeat(51));

console.log('-- business name --');
const b = itr4.definitions.NatOfBus44AD.properties.NameOfBusiness;
check('business name 76', b, 'A'.repeat(76));
check('business name 75', b, 'A'.repeat(75));

console.log('-- employer / deductor name --');
const emp = doc.definitions.Salaries.properties.NameOfEmployer;
check('employer name 126', emp, 'A'.repeat(126));
check('employer name 125', emp, 'A'.repeat(125));
const ded = itr1.definitions.EmployerOrDeductorOrCollectDetl.properties.EmployerOrDeductorOrCollecterName;
check('deductor name 126', ded, 'A'.repeat(126));

console.log('-- house address by form --');
const hp2 = doc.definitions.AddressDetailWithZipCode.properties.AddrDetail;
const hp1 = itr1.definitions.AddressDetailWithZipCode.properties.AddrDetail;
check('ITR-2 house address 60', hp2, 'A'.repeat(60));
check('ITR-1 house address 60', hp1, 'A'.repeat(60));

console.log('-- UDID --');
const udid = doc.definitions.Schedule80DD.properties.UDIDNum;
check('80DD UDID 19', udid, '1'.repeat(19));
check('80DD UDID 18', udid, '1'.repeat(18));
