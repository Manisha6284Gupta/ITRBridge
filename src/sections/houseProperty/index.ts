// Task 14B: house-property plugin. The math lives in core/houseProperty; this
// plugin only writes the per-property rows and the schedule total for the
// regime side. The ITR-1/4 income-block total belongs to core summaries (S5).
import { normalizeHouseProperty } from '../../core/houseProperty';
import { toRupees } from '../../modules/money/money';
import type { HousePropertyFrag } from '../../modules/types';
import type { FormKey, PluginContext, SectionPlugin } from '../_contract';
import { rules } from './rules';

type AnyRec = Record<string, any>;

const itr2Family = (form: FormKey): boolean => form === 'ITR-2' || form === 'ITR-3';

const ifLetOut = (type: HousePropertyFrag['properties'][number]['type']): 'S' | 'L' | 'D' =>
  type === 'self_occupied' ? 'S' : type === 'deemed' ? 'D' : 'L';

const buildRow = (
  entry: ReturnType<typeof normalizeHouseProperty>['properties'][number],
  index: number,
  ctx: PluginContext,
): AnyRec => {
  const property = entry.input;
  const interestAllowed = ctx.regime === 'old' ? entry.interestAllowedOld : entry.interestAllowedNew;
  // A self-occupied property has nil annual value; municipal taxes cannot be
  // deducted against it and must not break the row's ALV − tax arithmetic.
  const localTaxes = property.type === 'self_occupied' ? 0 : property.municipalTaxes;
  const rent: AnyRec = {
    AnnualLetableValue: toRupees(property.rentReceived),
    RentNotRealized: 0,
    LocalTaxes: toRupees(localTaxes),
    TotalUnrealizedAndTax: toRupees(localTaxes),
    BalanceALV: toRupees(entry.nav),
    // The utility names the post-tax annual value; in this schema it equals the NAV row.
    AnnualOfPropOwned: toRupees(entry.nav),
    ThirtyPercentOfBalance: toRupees(entry.standardDeduction),
    IntOnBorwCap: toRupees(interestAllowed),
    TotalDeduct: toRupees(entry.standardDeduction + interestAllowed),
    ArrearsUnrealizedRentRcvd: 0,
    IncomeOfHP: toRupees(ctx.regime === 'old' ? entry.netOld : entry.netNew),
  };
  if (property.loan) {
    rent.Section24B = {
      Section24BDtls: [
        {
          LoanTknFrom: property.loan.lenderType,
          BankOrInstnName: property.loan.lenderName,
          LoanAccNoOfBankOrInstnRefNo: property.loan.accountNo,
          DateofLoan: property.loan.date,
          TotalLoanAmt: toRupees(property.loan.totalLoan),
          LoanOutstndngAmt: toRupees(property.loan.outstanding),
          InterestUs24B: toRupees(property.loan.interest),
        },
      ],
      TotalInterestUs24B: toRupees(property.loan.interest),
    };
  }
  const address = property.address;
  const addressNode: AnyRec = {
    AddrDetail: address.addrDetail,
    CityOrTownOrDistrict: address.cityOrTownOrDistrict,
    StateCode: address.stateCode,
    CountryCode: address.countryCode,
  };
  if (address.pinCode !== undefined) addressNode.PinCode = address.pinCode;
  return {
    HPSNo: index + 1,
    AddressDetailWithZipCode: addressNode,
    PropertyOwner: property.owner,
    PropCoOwnedFlg: 'NO',
    AsseseeShareProperty: property.sharePercent,
    ifLetOut: ifLetOut(property.type),
    Rentdetails: rent,
  };
};

export const houseProperty: SectionPlugin = {
  id: 'houseProperty',
  forms: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4'],
  schemaRef: {
    'ITR-1': ['ITR1_IncomeDeductions.PropertyDetails'],
    'ITR-4': ['IncomeDeductions.PropertyDetails'],
    'ITR-2': ['ScheduleHP'],
    'ITR-3': ['ScheduleHP'],
  },
  map(form, income, into, ctx) {
    const leftovers: string[] = [];
    const sectionTotals = { head: 'houseProperty', grossThisSection: 0 };
    const fragment = (income.fragments as { houseProperty?: HousePropertyFrag }).houseProperty;
    if (!fragment || fragment.properties.length === 0) {
      if (income.houseProperty !== 0 || income.housePropertyNew !== 0) {
        leftovers.push('House-property income is present but no property details were supplied - confirm the property rows.');
      }
      return { sectionTotals, leftovers };
    }

    const computed = normalizeHouseProperty(fragment);
    leftovers.push(...computed.warnings);
    const rows = computed.properties.map((entry, index) => {
      if (entry.input.interestPaid > 0 && !entry.input.loan) {
        leftovers.push(
          `Property ${index + 1}: home-loan interest is declared but loan-wise detail is missing - Section 24B not written; confirm.`,
        );
      }
      return buildRow(entry, index, ctx);
    });

    const formObject = into as AnyRec;
    if (itr2Family(form)) {
      formObject.ScheduleHP.PropertyDetails = rows;
      formObject.ScheduleHP.TotalIncomeChargeableUnHP = toRupees(ctx.regime === 'old' ? computed.old : computed.new);
    } else {
      const block = form === 'ITR-1' ? formObject.ITR1_IncomeDeductions : formObject.IncomeDeductions;
      block.PropertyDetails = rows;
    }

    sectionTotals.grossThisSection = ctx.regime === 'old' ? computed.old : computed.new;
    return { sectionTotals, leftovers };
  },
  rules,
};
