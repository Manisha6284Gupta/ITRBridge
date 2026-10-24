// Task 15: deductions plugin. Writes the aggregate Chapter VI-A block for
// the engine-supported keys, both regime sides. Itemized 80* schedules and
// unsupported sections are D32/D33: loud leftovers, never fabricated rows.
import { normalizeDeductions } from '../../core/deductions';
import { toRupees } from '../../modules/money/money';
import type { DeductionsFrag } from '../../modules/types';
import type { FormKey, PluginContext, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

const writeFields = (
  target: AnyRec,
  fields: ReturnType<typeof normalizeDeductions>['claims'],
  includeGga: boolean,
): void => {
  target.Section80C = toRupees(fields.Section80C);
  target.Section80CCD1B = toRupees(fields.Section80CCD1B);
  target.Section80CCDEmployer = toRupees(fields.Section80CCDEmployer);
  target.Section80D = toRupees(fields.Section80D);
  target.Section80DD = toRupees(fields.Section80DD);
  target.Section80DDB = toRupees(fields.Section80DDB);
  target.Section80E = toRupees(fields.Section80E);
  target.Section80EE = toRupees(fields.Section80EE);
  target.Section80EEA = toRupees(fields.Section80EEA);
  target.Section80EEB = toRupees(fields.Section80EEB);
  target.Section80G = toRupees(fields.Section80G);
  if (includeGga) target.Section80GGA = toRupees(fields.Section80GGA);
  target.Section80GGC = toRupees(fields.Section80GGC);
  target.Section80U = toRupees(fields.Section80U);
  target.Section80TTA = toRupees(fields.Section80TTA);
  target.Section80TTB = toRupees(fields.Section80TTB);
  target.TotalChapVIADeductions = toRupees(
    fields.TotalChapVIADeductions - (includeGga ? 0 : fields.Section80GGA),
  );
};

const writeDetails = (
  formObject: AnyRec,
  details: DeductionsFrag | undefined,
  claims: ReturnType<typeof normalizeDeductions>['claims'],
  leftovers: string[],
): void => {
  if (!details) return;

  if (details.section80C) {
    const rows: AnyRec[] = [];
    let total = 0;
    details.section80C.forEach((row, index) => {
      if (!row.identificationNo) {
        leftovers.push(`80C item ${index + 1}: identification number missing - row not written.`);
        return;
      }
      rows.push({ IdentificationNo: row.identificationNo, Amount: toRupees(row.amount) });
      total += row.amount;
    });
    const schedule = formObject.Schedule80C;
    schedule.Schedule80CDtls = rows;
    schedule.TotalAmt = toRupees(total);
  }

  if (details.section80D) {
    const d = details.section80D;
    const target = formObject.Schedule80D.Sec80DSelfFamSrCtznHealth;
    target.SeniorCitizenFlag = d.seniorSelfFamily;
    target.ParentsSeniorCitizenFlag = d.parentsSenior;
    target.EligibleAmountOfDedn = toRupees(d.eligibleAmount);
    if (d.selfFamilyPremium !== undefined) target.SelfAndFamily = toRupees(d.selfFamilyPremium);
    if (d.selfFamilyPreventive !== undefined) target.PrevHlthChckUpSlfFam = toRupees(d.selfFamilyPreventive);
    if (d.parentsPremium !== undefined) target.Parents = toRupees(d.parentsPremium);
    if (d.parentsPreventive !== undefined) target.PrevHlthChckUpParents = toRupees(d.parentsPreventive);
    if (d.eligibleAmount !== claims.Section80D) {
      leftovers.push(
        `80D detail eligible amount (${d.eligibleAmount} paise) differs from the aggregate claim (${claims.Section80D} paise) - confirm.`,
      );
    }
  } else if (claims.Section80D > 0) {
    leftovers.push('80D is claimed but the tier detail is missing - the 80D schedule is not written.');
  }

  if (details.section80E) {
    const rows: AnyRec[] = [];
    let total = 0;
    details.section80E.forEach((row, index) => {
      if (!row.lenderName || !row.accountNo || !row.date) {
        leftovers.push(`80E loan ${index + 1}: lender/account/date missing - row not written.`);
        return;
      }
      rows.push({
        LoanTknFrom: row.lenderType,
        BankOrInstnName: row.lenderName,
        LoanAccNoOfBankOrInstnRefNo: row.accountNo,
        DateofLoan: row.date,
        TotalLoanAmt: toRupees(row.totalLoan),
        LoanOutstndngAmt: toRupees(row.outstanding),
        Interest80E: toRupees(row.interest),
      });
      total += row.interest;
    });
    formObject.Schedule80E.Schedule80EDtls = rows;
    formObject.Schedule80E.TotalInterest80E = toRupees(total);
    if (total !== claims.Section80E) {
      leftovers.push(`80E detail interest (${total} paise) differs from the aggregate claim (${claims.Section80E} paise) - confirm.`);
    }
  } else if (claims.Section80E > 0) {
    leftovers.push('80E is claimed but the loan detail is missing - the 80E schedule is not written.');
  }

  if (details.section80G) {
    const groups: Record<string, { cash: number; other: number; eligible: number; rows: AnyRec[] }> = {
      '100': { cash: 0, other: 0, eligible: 0, rows: [] },
      '50_no_appr': { cash: 0, other: 0, eligible: 0, rows: [] },
      '100_appr': { cash: 0, other: 0, eligible: 0, rows: [] },
      '50_appr': { cash: 0, other: 0, eligible: 0, rows: [] },
    };
    details.section80G.forEach((row, index) => {
      if (!row.doneeName || !row.doneePan || !row.address) {
        leftovers.push(`80G donee ${index + 1}: name/PAN/address missing - row not written.`);
        return;
      }
      const group = groups[row.category];
      const address: AnyRec = {
        AddrDetail: row.address.addrDetail,
        CityOrTownOrDistrict: row.address.cityOrTownOrDistrict,
        StateCode: row.address.stateCode,
        CountryCode: row.address.countryCode,
      };
      if (row.address.pinCode !== undefined) address.PinCode = row.address.pinCode;
      const detail: AnyRec = {
        DoneeWithPanName: row.doneeName,
        DoneePAN: row.doneePan,
        AddressDetail: address,
        DonationAmtCash: toRupees(row.donationCash),
        DonationAmtOtherMode: toRupees(row.donationOther),
        DonationAmt: toRupees(row.donationCash + row.donationOther),
        EligibleDonationAmt: toRupees(row.eligible),
      };
      if (row.arn) detail.ArnNbr = row.arn;
      group.rows.push(detail);
      group.cash += row.donationCash;
      group.other += row.donationOther;
      group.eligible += row.eligible;
    });
    const schedule = formObject.Schedule80G;
    const writeGroup = (key: string, node: AnyRec, cashKey: string, otherKey: string, totalKey: string, eligibleKey: string): void => {
      const group = groups[key];
      if (group.rows.length === 0) return;
      node.DoneeWithPan = group.rows;
      node[cashKey] = toRupees(group.cash);
      node[otherKey] = toRupees(group.other);
      node[totalKey] = toRupees(group.cash + group.other);
      node[eligibleKey] = toRupees(group.eligible);
    };
    writeGroup('100', schedule.Don100Percent, 'TotDon100PercentCash', 'TotDon100PercentOtherMode', 'TotDon100Percent', 'TotEligibleDon100Percent');
    writeGroup('50_no_appr', schedule.Don50PercentNoApprReqd, 'TotDon50PercentNoApprReqdCash', 'TotDon50PercentNoApprReqdOtherMode', 'TotDon50PercentNoApprReqd', 'TotEligibleDon50Percent');
    writeGroup('100_appr', schedule.Don100PercentApprReqd, 'TotDon100PercentApprReqdCash', 'TotDon100PercentApprReqdOtherMode', 'TotDon100PercentApprReqd', 'TotEligibleDon100PercentApprReqd');
    writeGroup('50_appr', schedule.Don50PercentApprReqd, 'TotDon50PercentApprReqdCash', 'TotDon50PercentApprReqdOtherMode', 'TotDon50PercentApprReqd', 'TotEligibleDon50PercentApprReqd');
    const cash = Object.values(groups).reduce((sum, group) => sum + group.cash, 0);
    const other = Object.values(groups).reduce((sum, group) => sum + group.other, 0);
    const eligible = Object.values(groups).reduce((sum, group) => sum + group.eligible, 0);
    schedule.TotalDonationsUs80GCash = toRupees(cash);
    schedule.TotalDonationsUs80GOtherMode = toRupees(other);
    schedule.TotalDonationsUs80G = toRupees(cash + other);
    schedule.TotalEligibleDonationsUs80G = toRupees(eligible);
    if (eligible !== claims.Section80G) {
      leftovers.push(`80G eligible detail (${eligible} paise) differs from the aggregate claim (${claims.Section80G} paise) - confirm.`);
    }
  } else if (claims.Section80G > 0) {
    leftovers.push('80G is claimed but the donee detail is missing - the 80G schedule is not written.');
  }
};

export const deductions: SectionPlugin = {
  id: 'deductions',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': [
      'ITR1_IncomeDeductions.UsrDeductUndChapVIA',
      'ITR1_IncomeDeductions.DeductUndChapVIA',
      'Schedule80C',
      'Schedule80D',
      'Schedule80E',
      'Schedule80G',
    ],
    'ITR-4': [
      'IncomeDeductions.UsrDeductUndChapVIA',
      'IncomeDeductions.DeductUndChapVIA',
      'Schedule80C',
      'Schedule80D',
      'Schedule80E',
      'Schedule80G',
    ],
    'ITR-2': ['ScheduleVIA', 'Schedule80C', 'Schedule80D', 'Schedule80E', 'Schedule80G'],
    'ITR-3': ['ScheduleVIA', 'Schedule80C', 'Schedule80D', 'Schedule80E', 'Schedule80G'],
  },
  map(form, income, into, ctx: PluginContext) {
    const leftovers: string[] = [];
    const computed = normalizeDeductions(income, ctx.regime, ctx.age);
    leftovers.push(...computed.warnings);

    const hasOldClaims = computed.claims.Section80C > 0
      || computed.claims.Section80CCD1B > 0
      || computed.claims.Section80CCDEmployer > 0
      || computed.claims.Section80D > 0
      || computed.claims.Section80DD > 0
      || computed.claims.Section80DDB > 0
      || computed.claims.Section80E > 0
      || computed.claims.Section80EE > 0
      || computed.claims.Section80EEA > 0
      || computed.claims.Section80EEB > 0
      || computed.claims.Section80G > 0
      || computed.claims.Section80GGA > 0
      || computed.claims.Section80GGC > 0
      || computed.claims.Section80U > 0;
    const details = (income.fragments as { deductions?: DeductionsFrag }).deductions;
    if (hasOldClaims && !details) {
      leftovers.push(
        'Deduction detail schedules are not populated - aggregate claims only; confirm itemized details.',
      );
    }

    const formObject = into as AnyRec;
    const includeGga = form !== 'ITR-4';
    if (!includeGga && computed.claims.Section80GGA > 0) {
      leftovers.push('80GGA is not available on ITR-4 - "other than cash" claim excluded; remove it.');
    }
    if (itr2Family(form)) {
      const via = formObject.ScheduleVIA;
      writeFields(via.UsrDeductUndChapVIA, computed.claims, includeGga);
      writeFields(via.DeductUndChapVIA, computed.allowed, includeGga);
    } else {
      const block = form === 'ITR-1' ? formObject.ITR1_IncomeDeductions : formObject.IncomeDeductions;
      writeFields(block.UsrDeductUndChapVIA, computed.claims, includeGga);
      writeFields(block.DeductUndChapVIA, computed.allowed, includeGga);
    }
    writeDetails(formObject, details, computed.claims, leftovers);

    return {
      sectionTotals: {
        head: 'deductions',
        grossThisSection: computed.allowed.TotalChapVIADeductions - (includeGga ? 0 : computed.allowed.Section80GGA),
      },
      leftovers,
    };
  },
  rules,
};
