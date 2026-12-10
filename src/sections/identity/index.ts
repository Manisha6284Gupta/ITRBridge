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

/** True only for a real calendar date in YYYY-MM-DD form (the schema's own pattern). */
const isRealIsoDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime())
    && date.getUTCFullYear() === Number.parseInt(match[1], 10)
    && date.getUTCMonth() + 1 === Number.parseInt(match[2], 10)
    && date.getUTCDate() === Number.parseInt(match[3], 10);
};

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
    // The product supports resident individuals; ITR-2/3/4 require the status
    // and residence facts (ITR-1 has no Status property).
    if (form !== 'ITR-1') {
      (personalInfo(form, formObject) as AnyRec).Status = 'I';
    }
    if (itr2Family(form)) {
      filing.ResidentialStatus = 'RES';
      filing.SeventhProvisio139 = 'N';
    }
    if (form === 'ITR-1' || form === 'ITR-2') {
      filing.OptOutNewTaxRegime = ctx.regime === 'old' ? 'Y' : 'N';
    } else if (form === 'ITR-3' || form === 'ITR-4') {
      if (form === 'ITR-3') {
        filing.OptOldRegimeCurrAY = ctx.regime === 'old' ? 'Y' : 'N';
      }
      const regime = (income.fragments as { regime?: RegimeFrag }).regime;
      if (regime?.form10IeaEarlierAYOldRegime !== undefined) {
        // ITR-3 schema allows only Y/N; stored NA (no earlier-year filing) is No there.
        // ITR-4 schema allows NA, so it stays as stored (and does not trigger B below).
        filing.Form10IEAEarlierAYOldRegime =
          form === 'ITR-3' && regime.form10IeaEarlierAYOldRegime === 'NA'
            ? 'N'
            : regime.form10IeaEarlierAYOldRegime;
        // TAX-11: with A23 = No, rule 354 makes the current-year answer (B) mandatory on
        // ITR-4. The new-regime side derives B = N; the old side needs the collected answer.
        if (form === 'ITR-4' && regime.form10IeaEarlierAYOldRegime === 'N') {
          if (ctx.regime === 'new') {
            filing.F10IEACurrAYOldRegime = 'N';
          } else if (regime.form10IeaCurrAYOldRegime === undefined) {
            leftovers.push('regime: current-year Form 10-IEA answer (A23(B)) is missing for the old regime - not defaulted');
          } else {
            filing.F10IEACurrAYOldRegime = regime.form10IeaCurrAYOldRegime;
            if (regime.form10IeaCurrAYOldRegime === 'Y') {
              const ack = regime.form10IeaCurrAckNumber;
              if (ack !== undefined && /^\d{15}$/.test(ack)) {
                filing.F10IEAAckNoCurrAYOldTax = Number.parseInt(ack, 10);
              } else {
                leftovers.push('regime: current-year Form 10-IEA acknowledgement number must be 15 digits - not written');
              }
              const date = regime.form10IeaCurrDate;
              if (date !== undefined && isRealIsoDate(date)) {
                filing.F10IEADateCurrAYOldTax = date;
              } else {
                leftovers.push('regime: current-year Form 10-IEA filing date must be a real YYYY-MM-DD date - not written');
              }
            }
          }
        }
      } else if (form === 'ITR-4') {
        leftovers.push('regime: Form10IEAEarlierAYOldRegime is a required user answer - not defaulted');
      }
    }

    const fragments = income.fragments as { identity?: IdentityFrag } | undefined;
    const fragment = fragments?.identity;
    const sectionTotals = { head: 'identity', grossThisSection: 0 };
    if (ctx.revisedReturn) {
      filing.ReturnFileSec = 17;
      filing.ReceiptNo = ctx.revisedReturn.originalAckNumber;
      filing.OrigRetFiledDate = ctx.revisedReturn.originalFiledOn;
    }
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
    if (fragment.status !== undefined && form !== 'ITR-1') personal.Status = fragment.status;
    if (fragment.residentialStatus !== undefined && itr2Family(form)) {
      filing.ResidentialStatus = fragment.residentialStatus;
    }
    if (fragment.seventhProvisio139 !== undefined && itr2Family(form)) {
      filing.SeventhProvisio139 = fragment.seventhProvisio139;
    }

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
    if (fragment.mobile !== undefined) {
      // The utility schema types MobileNo as an integer; a string is invalid.
      if (/^[1-9]\d{4,9}$/.test(fragment.mobile)) {
        (personal.Address as AnyRec).MobileNo = Number.parseInt(fragment.mobile, 10);
      } else {
        leftovers.push(`mobile "${fragment.mobile}" is not a valid mobile number - not written`);
      }
    }
    const countryCode = fragment.address?.countryCode;
    if (countryCode !== undefined && /^\d{1,5}$/.test(countryCode)) {
      (personal.Address as AnyRec).CountryCodeMobile = Number.parseInt(countryCode, 10);
    }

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
