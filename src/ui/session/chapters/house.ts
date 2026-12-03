// House property: one row per property, read from the schedule the form writes.
import type { FormKey } from '../../scenes/_contract';
import type { Chapter } from './context';
import { amount, at, list, requiredAmount, requiredSignedAmount, row, text } from './read';
import type { ReviewRow } from '../vm';

const blockPath = (form: FormKey): string =>
  form === 'ITR-2' || form === 'ITR-3'
    ? 'ScheduleHP'
    : form === 'ITR-1'
      ? 'ITR1_IncomeDeductions'
      : 'IncomeDeductions';

function read(root: unknown, form: FormKey): ReviewRow[] {
  const block = at(root, blockPath(form));
  if (block === undefined) return [];

  const properties = list(block, 'PropertyDetails');
  const rows: ReviewRow[] = [];
  properties.forEach((property, index) => {
    const address = [
      text(property, 'AddressDetailWithZipCode.AddrDetail'),
      text(property, 'AddressDetailWithZipCode.CityOrTownOrDistrict'),
    ]
      .filter((part): part is string => part !== undefined)
      .join(', ');
    rows.push(
      row(`house.${index}.address`, 'ledger.property', undefined, {
        text: address === '' ? `Property ${index + 1}` : address,
      }),
    );
    rows.push(
      row(
        `house.${index}.rent`,
        'ledger.rent',
        requiredAmount(property, 'Rentdetails.AnnualLetableValue'),
      ),
    );
    rows.push(
      row(
        `house.${index}.municipal`,
        'ledger.municipalTaxes',
        requiredAmount(property, 'Rentdetails.LocalTaxes'),
      ),
    );
    rows.push(
      row(
        `house.${index}.interest`,
        'ledger.interest',
        requiredAmount(property, 'Rentdetails.IntOnBorwCap'),
      ),
    );
    // The CBDT schemas for these two fields allow a loss (minimum −₹9,99,99,99,99,999);
    // every other house field keeps the non-negative reader.
    rows.push(
      row(
        `house.${index}.net`,
        'ledger.houseNet',
        requiredSignedAmount(property, 'Rentdetails.IncomeOfHP'),
      ),
    );
  });

  if (properties.length > 1) {
    rows.push(
      row('house.total', 'ledger.houseNet', requiredSignedAmount(block, 'TotalIncomeChargeableUnHP')),
    );
  }
  return rows;
}

export const house: Chapter = { head: 'houseProperty', titleKey: 'chapter.house', read };
