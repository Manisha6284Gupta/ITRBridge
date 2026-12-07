// Shares: per-share rows where the form stores them, one aggregate total where it does not.
import type { FormKey } from '../../scenes/_contract';
import type { Chapter } from './context';
import { amount, at, list, requiredAmount, row, text } from './read';
import type { ReviewRow } from '../vm';

function readSchedules(root: unknown): ReviewRow[] {
  const rows: ReviewRow[] = [];

  const schedule = at(root, 'Schedule112A');
  if (schedule !== undefined) {
    list(schedule, 'Schedule112ADtls').forEach((entry, index) => {
      const name = text(entry, 'ShareUnitName') ?? 'Share';
      const isin = text(entry, 'ISINCode');
      rows.push(
        row(`shares.112a.${index}.name`, 'ledger.share', undefined, {
          text: isin === undefined ? name : `${name} (${isin})`,
        }),
      );
      rows.push(
        row(
          `shares.112a.${index}.sale`,
          'ledger.equityProceeds',
          requiredAmount(entry, 'TotSaleValue'),
        ),
      );
      rows.push(
        row(
          `shares.112a.${index}.cost`,
          'ledger.shareCost',
          requiredAmount(entry, 'CostAcqWithoutIndx'),
        ),
      );
      const gain = requiredAmount(entry, 'Balance');
      rows.push(row(`shares.112a.${index}.gain`, 'ledger.shareGain', gain));
    });
  }

  const stcg = at(root, 'ScheduleCGFor23.ShortTermCapGainFor23.EquityMFonSTT');
  if (Array.isArray(stcg)) {
    stcg.forEach((entry, index) => {
      const detail = at(entry, 'EquityMFonSTTDtls');
      if (detail === undefined) return;
      const gain = amount(detail, 'BalanceCG') ?? 0;
      if (gain !== 0) rows.push(row(`shares.stcg.${index}`, 'ledger.shortTermShareGain', gain));
    });
  }

  // The schedule's own total, so no gain bucket can be missed (the aggregate
  // forms write their one total themselves).
  const total = amount(at(root, 'ScheduleCGFor23'), 'SumOfCGIncm') ?? 0;
  if (total !== 0) rows.push(row('shares.total.gain', 'ledger.totalCapitalGain', total));
  return rows;
}

function readAggregate(root: unknown): ReviewRow[] {
  const aggregate = at(root, 'LTCG112A');
  if (aggregate === undefined) return [];

  const sale = amount(aggregate, 'TotSaleCnsdrn') ?? 0;
  const gain = amount(aggregate, 'LongCap112A') ?? 0;
  if (sale === 0 && gain === 0) return [];

  const rows: ReviewRow[] = [];
  if (sale > 0) rows.push(row('shares.total.sale', 'ledger.equityProceeds', sale));
  rows.push(row('shares.total.gain', 'ledger.sharesOnlyTotal', gain));
  return rows;
}

function read(root: unknown, form: FormKey): ReviewRow[] {
  return form === 'ITR-2' || form === 'ITR-3' ? readSchedules(root) : readAggregate(root);
}

export const shares: Chapter = { head: 'capGains', titleKey: 'chapter.shares', read };
