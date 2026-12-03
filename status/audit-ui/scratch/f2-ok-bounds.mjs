// Read-only: the other schema bounds that the page tables mark ok.
import { readFileSync } from 'node:fs';

const load = (name) => JSON.parse(readFileSync(`data/cbdt/${name}`, 'utf8'));
const itr1 = load('ITR-1_2026_Main_V1.1.json');
const itr2 = load('ITR-2_2026_Main_V1.2.json');
const itr4 = load('ITR-4_2026_Main_V1.1.json');

const show = (label, value) => console.log(label, JSON.stringify(value));

show('house co-owner name max', itr2.definitions.CoOwners.properties.NameCoOwner.maxLength);
show('house co-owner PAN pattern', itr2.definitions.CoOwners.properties.PAN_CoOwner.pattern);
show('house loan lender max', itr2.definitions.Rentdetails.properties.Section24B.properties.Section24BDtls.items.properties.BankOrInstnName.maxLength);
show('house loan account max', itr2.definitions.Rentdetails.properties.Section24B.properties.Section24BDtls.items.properties.LoanAccNoOfBankOrInstnRefNo.maxLength);
show('employer name max', itr2.definitions.Salaries.properties.NameOfEmployer.maxLength);
show('employer address max', itr2.definitions.AddressDetail.properties.AddrDetail.maxLength);
show('employer city max', itr2.definitions.AddressDetail.properties.CityOrTownOrDistrict.maxLength);
show('professional tax max', itr2.definitions.ScheduleS.properties.ProfessionalTaxUs16iii.maximum);
show('entertainment allowance max', itr2.definitions.ScheduleS.properties.EntertainmntalwncUs16ii.maximum);
show('nature of employment enum', itr2.definitions.Salaries.properties.NatureOfEmployment.enum);
show('HRA place enum', itr1.definitions.ScheduleEA10_13A.properties.Placeofwork.enum);
show('80D self senior flag pattern', itr1.definitions.Schedule80D.properties.Sec80DSelfFamSrCtznHealth.properties.SeniorCitizenFlag.pattern);
show('80D parents senior flag pattern', itr1.definitions.Schedule80D.properties.Sec80DSelfFamSrCtznHealth.properties.ParentsSeniorCitizenFlag.pattern);
show('80DDB user type enum', itr2.definitions.UsrDeductUndChapVIA.properties.Section80DDBUsrType.enum);
show('80DDB disease enum', itr2.definitions.UsrDeductUndChapVIA.properties.NameOfSpecDisease80DDB.enum);
show('80DD severity enum', itr2.definitions.Schedule80DD.properties.NatureOfDisability.enum);
show('80DD type enum', itr2.definitions.Schedule80DD.properties.TypeOfDisability.enum);
show('80DD relation enum', itr2.definitions.Schedule80DD.properties.DependentType.enum);
show('80U severity enum', itr2.definitions.Schedule80U.properties.NatureOfDisability.enum);
show('80U type enum', itr2.definitions.Schedule80U.properties.TypeOfDisability.enum);
show('80E lender type enum', itr2.definitions.Schedule80E.properties.Schedule80EDtls.items.properties.LoanTknFrom.enum);
show('80G donee PAN pattern', itr2.definitions.DoneeWithPan.properties.DoneePAN.pattern);
show('80DD dependent PAN pattern', itr2.definitions.Schedule80DD.properties.DependentPan.pattern);
show('salary gross max', itr2.definitions.Salaries.properties.Salarys.properties.GrossSalary.maximum);
show('tax payment amount max', itr2.definitions.TaxPayment.properties.Amt.maximum);
show('CFL AY columns', Object.keys(itr2.definitions.ScheduleCFL.properties));
show('CFL loss head columns', Object.keys(itr2.definitions.CarryFwdLossDetail.properties));
