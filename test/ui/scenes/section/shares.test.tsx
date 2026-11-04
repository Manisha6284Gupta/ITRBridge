import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { buildManualInputs, type ShareSaleAnswer } from '../../../../src/ui/session/answers';
import { lookupSecurity } from '../../../../src/ui/session/securities';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

const TODAY = '2026-07-01';

const sale: ShareSaleAnswer = {
  name: 'Infosys Limited',
  qty: '10',
  buyDate: '2024-01-01',
  sellDate: '2025-09-10',
  buyValue: 20_000_000,
  sellValue: 50_000_000,
  charges: 0,
};

describe('the shares section', () => {
  it('finds the code from the name, ignoring case, punctuation and Ltd', () => {
    expect(lookupSecurity('Infosys Ltd.')?.isin).toBe('INE009A01021');
    expect(lookupSecurity('infosys limited')?.isin).toBe('INE009A01021');
  });

  it('turns a typed sale into a broker row with the looked-up code', () => {
    const inputs = buildManualInputs({ ...COMPLETE_ANSWERS, shareSales: [sale] }, TODAY);

    expect(inputs.brokerRows?.[0]).toMatchObject({
      symbol: 'INFY',
      segment: 'EQ_DELIVERY',
      isin: 'INE009A01021',
      buy_value: '200000.00',
      sell_value: '500000.00',
      pnl: '300000.00',
      buyDate: '2024-01-01',
      sellDate: '2025-09-10',
    });
  });

  it('compiles the sale into an ITR-2 with a special-rate row', async () => {
    const result = await compilePipeline(
      buildManualInputs({ ...COMPLETE_ANSWERS, shareSales: [sale] }, TODAY),
      ALL_PLUGINS,
    );

    expect(result.forms.new.form).toBe('ITR-2');
    expect(result.forms.new.runs.L2.pass).toBe(true);
    const itr2 = (result.forms.new.json as { ITR: { ITR2: Record<string, any> } }).ITR.ITR2;
    expect(itr2.ScheduleSI.SplCodeRateTax[0].SecCode).toBe('2A');
  });

  it('refuses a name the list does not have, instead of guessing a code', () => {
    expect(() =>
      buildManualInputs(
        { ...COMPLETE_ANSWERS, shareSales: [{ ...sale, name: 'Not A Company' }] },
        TODAY,
      ),
    ).toThrow(/not in the securities list/i);
  });
});
