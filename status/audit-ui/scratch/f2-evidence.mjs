// Read-only evidence for FORMAT-2: one line per schema bound named in the findings.
import { readFileSync } from 'node:fs';

const load = (name) => JSON.parse(readFileSync(`data/cbdt/${name}`, 'utf8'));
const itr1 = load('ITR-1_2026_Main_V1.1.json');
const itr2 = load('ITR-2_2026_Main_V1.2.json');
const itr3 = load('ITR-3_2026_Main_V1.1.json');
const itr4 = load('ITR-4_2026_Main_V1.1.json');

console.log('P-1 payment date: ITR-1', JSON.stringify(itr1.definitions.TaxPayment.properties.DateDep));
console.log('P-1 payment date: ITR-2', JSON.stringify(itr2.definitions.TaxPayment.properties.DateDep));
console.log('P-2 BSR:', JSON.stringify(itr2.definitions.TaxPayment.properties.BSRCode));
console.log('P-2 serial:', JSON.stringify(itr2.definitions.TaxPayment.properties.SrlNoOfChaln));
console.log('P-3 80E account:', JSON.stringify(itr2.definitions.Schedule80E.properties.Schedule80EDtls.items.properties.LoanAccNoOfBankOrInstnRefNo));
console.log('P-3 80E lender:', JSON.stringify(itr2.definitions.Schedule80E.properties.Schedule80EDtls.items.properties.BankOrInstnName));
console.log('P-5 80G name:', JSON.stringify(itr2.definitions.DoneeWithPan.properties.DoneeWithPanName));
console.log('P-5 80G address:', JSON.stringify(itr2.definitions.AddressDetail80G.properties.AddrDetail));
console.log('P-5 80G city:', JSON.stringify(itr2.definitions.AddressDetail80G.properties.CityOrTownOrDistrict));
console.log('P-5 80G PIN:', JSON.stringify(itr2.definitions.AddressDetail80G.properties.PinCode));
console.log('P-6 employer name:', JSON.stringify(itr2.definitions.Salaries.properties.NameOfEmployer));
console.log('P-6 deductor name:', JSON.stringify(itr1.definitions.EmployerOrDeductorOrCollectDetl.properties.EmployerOrDeductorOrCollecterName));
console.log('P-7 business name:', JSON.stringify(itr4.definitions.NatOfBus44AD.properties.NameOfBusiness));
console.log('P-7 business name ITR-3:', JSON.stringify(itr3.definitions.PARTA_PL.properties.NatOfBus44AD.items.properties.NameOfBusiness));
console.log('P-9 house address ITR-1:', JSON.stringify(itr1.definitions.AddressDetailWithZipCode.properties.AddrDetail));
console.log('P-9 house address ITR-2:', JSON.stringify(itr2.definitions.AddressDetailWithZipCode.properties.AddrDetail));
console.log('P-10 80DD UDID:', JSON.stringify(itr2.definitions.Schedule80DD.properties.UDIDNum));
console.log('P-10 80U UDID:', JSON.stringify(itr2.definitions.Schedule80U.properties.UDIDNum));
