// Task 14B: house-property plugin. The math lives in core/houseProperty; this
// plugin only writes the per-property rows and the schedule total for the
// regime side. The ITR-1/4 income-block total belongs to core summaries (S5).
import { normalizeHouseProperty } from '../../core/houseProperty';
import type { HousePropertyFrag } from '../../modules/types';
import type { FormKey, PluginContext, SectionPlugin } from '../_contract';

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
  const rent: AnyRec = {
    AnnualLetableValue: property.rentReceived,
    RentNotRealized: 0,
    LocalTaxes: property.municipalTaxes,
    TotalUnrealizedAndTax: property.municipalTaxes,
    BalanceALV: entry.nav,
    // The utility names the post-tax annual value; in this schema it equals the NAV row.
    AnnualOfPropOwned: entry.nav,
    ThirtyPercentOfBalance: entry.standardDeduction,
    IntOnBorwCap: interestAllowed,
    TotalDeduct: entry.standardDeduction + interestAllowed,
    ArrearsUnrealizedRentRcvd: 0,
    IncomeOfHP: ctx.regime === 'old' ? entry.netOld : entry.netNew,
  };
  if (property.loan) {
    rent.Section24B = {
      Section24BDtls: [
        {
          LoanTknFrom: property.loan.lenderType,
          BankOrInstnName: property.loan.lenderName,
          LoanAccNoOfBankOrInstnRefNo: property.loan.accountNo,
          DateofLoan: property.loan.date,
          TotalLoanAmt: property.loan.totalLoan,
          LoanOutstndngAmt: property.loan.outstanding,
          InterestUs24B: property.loan.interest,
        },
      ],
      TotalInterestUs24B: property.loan.interest,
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
      formObject.ScheduleHP.TotalIncomeChargeableUnHP = ctx.regime === 'old' ? computed.old : computed.new;
    } else {
      const block = form === 'ITR-1' ? formObject.ITR1_IncomeDeductions : formObject.IncomeDeductions;
      block.PropertyDetails = rows;
    }

    sectionTotals.grossThisSection = ctx.regime === 'old' ? computed.old : computed.new;
    return { sectionTotals, leftovers };
  },
};
