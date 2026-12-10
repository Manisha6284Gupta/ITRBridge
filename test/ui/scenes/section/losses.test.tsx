import { describe, expect, it } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { buildManualInputs, type LossAnswer } from '../../../../src/ui/session/answers';
import { COMPLETE_ANSWERS } from '../../../fixtures/answers';

const TODAY = '2026-07-01';

const SHARE_LOSS: LossAnswer = {
  head: 'LTCG12_5Per',
  fromAy: '2025-26',
  amount: 25_000_000,
  filedOn: '2025-08-01',
};

const BUSINESS = {
  businessKind: '44AD' as const,
  businessName: 'Acme Traders',
  businessNature: '09022',
  businessTurnover: 200_000_000,
  businessCash: 0,
  businessProfit: 16_000_000,
  noBooksSundryDebtors: 1_000,
  noBooksSundryCreditors: 500,
  noBooksStockInTrade: 2_000,
  noBooksCashBalance: 250,
};

describe('the losses section', () => {
  it('maps a carried-forward loss to the schedule carrier', () => {
    const inputs = buildManualInputs({ ...COMPLETE_ANSWERS, losses: [SHARE_LOSS] }, TODAY);

    expect(inputs.loss?.cfl).toEqual([
      {
        head: 'LTCG12_5Per',
        fromAY: '2025-26',
        amount: 25_000_000,
        dateOfFiling: '2025-08-01',
      },
    ]);
  });

  it('writes the loss into Schedule CFL and builds an ITR-2', async () => {
    const result = await compilePipeline(
      buildManualInputs({ ...COMPLETE_ANSWERS, losses: [SHARE_LOSS] }, TODAY),
      ALL_PLUGINS,
    );

    expect(result.forms.new.form).toBe('ITR-2');
    expect(result.forms.new.runs.L2.pass).toBe(true);
    const itr2 = (result.forms.new.json as { ITR: { ITR2: Record<string, any> } }).ITR.ITR2;
    expect(itr2.ScheduleCFL.LossCFFromPrevYrToAY.CarryFwdLossDetail).toMatchObject({
      DateOfFiling: '2025-08-01',
      TotalLTCGPTILossCF: 250_000,
    });
  });

  it('writes a business loss on the ITR-3 it forces', async () => {
    const result = await compilePipeline(
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          ...BUSINESS,
          losses: [
            {
              head: 'BusProfExclSpecProf',
              fromAy: '2025-26',
              amount: 5_000_000,
              filedOn: '2025-08-01',
            },
          ],
        },
        TODAY,
      ),
      ALL_PLUGINS,
    );

    expect(result.forms.new.form).toBe('ITR-3');
    const itr3 = (result.forms.new.json as { ITR: { ITR3: Record<string, any> } }).ITR.ITR3;
    expect(
      itr3.ScheduleCFL.LossCFCurrentAssmntYear2026.CarryFwdLossDetail.BusLossOthThanSpecLossCF,
    ).toBe(50_000);
  });

  it('refuses a row without the date that year was filed', () => {
    expect(() =>
      buildManualInputs(
        { ...COMPLETE_ANSWERS, losses: [{ ...SHARE_LOSS, filedOn: undefined }] },
        TODAY,
      ),
    ).toThrow(/filed/i);
  });

  it('refuses a business loss when no business was entered', () => {
    expect(() =>
      buildManualInputs(
        {
          ...COMPLETE_ANSWERS,
          losses: [
            {
              head: 'BusProfExclSpecProf',
              fromAy: '2025-26',
              amount: 5_000_000,
              filedOn: '2025-08-01',
            },
          ],
        },
        TODAY,
      ),
    ).toThrow(/business/i);
  });
});
