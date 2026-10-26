// Task 13: identity plugin — PersonalInfo (or PartA_GEN1 on ITR-2/3), the
// Refund bank block (or PartB_TTI.Refund), FilingStatus/Verification shells.
// Fed only by IdentityFrag; no engine numbers. Unknown/incomplete fragment data
// is surfaced in leftovers, never guessed (e.g. a bank without an account type).
import type { IdentityFrag, RegimeFrag } from '../../modules/types';
import { CREATION_INFO_DEFAULTS, FORM_META } from '../../modules/engine/constants';
import type { FormKey, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

const personalInfo = (form: FormKey, into: AnyRec): AnyRec =>
  itr2Family(form) ? into.PartA_GEN1.PersonalInfo : into.PersonalInfo;

const refundBlock = (form: FormKey, into: AnyRec): AnyRec =>
  itr2Family(form) ? into.PartB_TTI.Refund : into.Refund;

const ADDRESS_FIELDS: Array<[keyof NonNullable<IdentityFrag['address']>, string]> = [
  ['residenceNo', 'ResidenceNo'],
  ['residenceName', 'ResidenceName'],
  ['roadOrStreet', 'RoadOrStreet'],
  ['localityOrArea', 'LocalityOrArea'],
  ['cityOrTownOrDistrict', 'CityOrTownOrDistrict'],
  ['stateCode', 'StateCode'],
  ['countryCode', 'CountryCode'],
];

export const identity: SectionPlugin = {
  id: 'identity',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': ['PersonalInfo', 'FilingStatus', 'Verification', 'CreationInfo', 'Form_ITR1', 'Refund', 'TaxReturnPreparer'],
    'ITR-4': ['PersonalInfo', 'FilingStatus', 'Verification', 'CreationInfo', 'Form_ITR4', 'Refund', 'TaxReturnPreparer'],
    'ITR-2': ['PartA_GEN1', 'Verification', 'CreationInfo', 'Form_ITR2', 'PartB_TTI.Refund', 'TaxReturnPreparer'],
    'ITR-3': ['PartA_GEN1', 'Verification', 'CreationInfo', 'Form_ITR3', 'PartB_TTI.Refund', 'TaxReturnPreparer'],
  },
  map(form, income, into, ctx) {
    const leftovers: string[] = [];
    const formObject = into as AnyRec;
    formObject[`Form_ITR${form.slice(-1)}`] = { ...FORM_META[form] };
    formObject.CreationInfo = { ...CREATION_INFO_DEFAULTS };
    const filing = itr2Family(form) ? (formObject.PartA_GEN1.FilingStatus as AnyRec) : (formObject.FilingStatus as AnyRec);
    if (form === 'ITR-3') {
      // ITR-3 is selected only for a business/profession head (selectForm);
      // the skeleton's neutral "N" would otherwise disable the 80GGA bar.
      filing.IncFrmBusOrProf = 'Y';
    }
    if (form === 'ITR-1' || form === 'ITR-2') {
      filing.OptOutNewTaxRegime = ctx.regime === 'old' ? 'Y' : 'N';
    } else if (form === 'ITR-3' || form === 'ITR-4') {
      const regime = (income.fragments as { regime?: RegimeFrag }).regime;
      if (regime?.form10IeaEarlierAYOldRegime !== undefined) {
        filing.Form10IEAEarlierAYOldRegime = regime.form10IeaEarlierAYOldRegime;
      } else if (form === 'ITR-4') {
        leftovers.push('regime: Form10IEAEarlierAYOldRegime is a required user answer - not defaulted');
      }
    }

    const fragments = income.fragments as { identity?: IdentityFrag } | undefined;
    const fragment = fragments?.identity;
    const sectionTotals = { head: 'identity', grossThisSection: 0 };
    if (!fragment) return { sectionTotals, leftovers };

    const personal = personalInfo(form, formObject) as AnyRec;

    if (fragment.name) {
      personal.AssesseeName.FirstName = fragment.name.first;
      if (fragment.name.middle !== undefined) {
        personal.AssesseeName.MiddleName = fragment.name.middle;
      }
      personal.AssesseeName.SurNameOrOrgName = fragment.name.last;
    }
    if (fragment.pan !== undefined) personal.PAN = fragment.pan;
    if (fragment.dob !== undefined) personal.DOB = fragment.dob;

    if (fragment.address) {
      const address = personal.Address as AnyRec;
      for (const [source, target] of ADDRESS_FIELDS) {
        const value = fragment.address[source];
        if (value !== undefined) address[target] = value;
      }
      const pin = fragment.address.pinCode;
      if (pin !== undefined) {
        if (/^[1-9]\d{5}$/.test(pin)) address.PinCode = Number.parseInt(pin, 10);
        else leftovers.push(`address.pinCode "${pin}" is not a 6-digit PIN - not written`);
      }
    }
    if (fragment.email !== undefined) (personal.Address as AnyRec).EmailAddress = fragment.email;
    if (fragment.mobile !== undefined) (personal.Address as AnyRec).MobileNo = fragment.mobile;

    if (fragment.banks && fragment.banks.length > 0) {
      const refund = refundBlock(form, formObject) as AnyRec;
      const details = refund.BankAccountDtls.AddtnlBankDetails as AnyRec[];
      fragment.banks.forEach((bank, index) => {
        if (bank.accountType === undefined) {
          leftovers.push(`banks[${index}]: accountType missing - bank not written`);
          return;
        }
        if (bank.bankName === undefined) {
          leftovers.push(`banks[${index}]: bankName missing - bank not written`);
          return;
        }
        details.push({
          IFSCCode: bank.ifsc,
          BankName: bank.bankName,
          BankAccountNo: bank.accountNumber,
          AccountType: bank.accountType,
          UseForRefund: bank.useForRefund ? 'true' : 'false',
        });
      });
    }

    return { sectionTotals, leftovers };
  },
  rules,
};
