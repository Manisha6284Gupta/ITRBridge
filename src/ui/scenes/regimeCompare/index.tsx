import { motion } from 'framer-motion';
import { useState } from 'react';
import { MoneyFig } from '../../components/MoneyFig';
import { formatRupees } from '../../components/MoneyFig/format';
import { DURATION, EASE } from '../../motion/tokens';
import { useMotionPrefs } from '../../motion/reduced';
import { amount, at, requiredAmount } from '../../session/chapters/read';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { toReviewLedger } from '../../session/ledger';
import { saveSession, useSession } from '../../session/store';
import { toRegimeVM, type Regime } from '../../session/vm';
import { barHeight, reasonKey, type RegimeCompareProps } from './contract';

function readComparison(result: Parameters<typeof toReviewLedger>[0], regime: Regime) {
  const rows = toReviewLedger(result, regime).flatMap((chapter) => chapter.rows);
  const value = (id: string): number => rows.find((row) => row.id === id)?.paise ?? 0;
  const side = result.forms[regime];
  const root = (side.json as Record<string, any>)?.ITR?.[side.form.replace('-', '')];
  const itr2Family = side.form === 'ITR-2' || side.form === 'ITR-3';
  const incomeBlock = itr2Family
    ? 'ScheduleS'
    : side.form === 'ITR-1'
      ? 'ITR1_IncomeDeductions'
      : 'IncomeDeductions';
  const gross = requiredAmount(
    root,
    itr2Family ? 'PartB_TTI.GrossTotalIncome' : `${incomeBlock}.GrossTotIncomeIncLTCG112A`,
  );
  const details = at(root, `${incomeBlock}.AllwncExemptUs10.AllwncExemptUs10Dtls`);
  const detailHra = Array.isArray(details)
    ? details.reduce<number>(
        (sum, detail) =>
          at(detail, 'SalNatureDesc') === '10(13A)'
            ? sum + (amount(detail, 'SalOthAmount') ?? 0)
            : sum,
        0,
      )
    : 0;
  const worksheetHra = amount(
    root,
    itr2Family
      ? 'ScheduleS.Section10_13A.EligbleExmpAllwncUs13A'
      : 'ScheduleEA10_13A.EligbleExmpAllwncUs13A',
  ) ?? 0;
  const total = value('tax.total');
  const cess = value('tax.cess');
  const interest = total - side.totals.total;
  const cessInterest = cess + interest;
  return {
    gross,
    salary: value('salary.standard') + (detailHra || worksheetHra),
    via: value('deductions.total'),
    taxable: side.totals.taxableTotal,
    slab: side.totals.total - cess,
    cessInterest,
    total,
  };
}

/** Two sides, two bars, and a choice the user has to make — nothing is pre-picked. */
export function RegimeCompare({ onNext, onBack }: RegimeCompareProps) {
  const session = useSession();
  const { reduced } = useMotionPrefs();
  const [picked, setPicked] = useState<Regime | null>(session.chosenRegime);

  if (!session.result) {
    return (
      <section className="regime regime--empty">
        <p className="regime__empty">{copy('regime.empty')}</p>
        {onBack === undefined ? null : (
          <button type="button" className="regime__back" onClick={onBack}>
            {copy('action.back')}
          </button>
        )}
      </section>
    );
  }

  const vm = toRegimeVM(session.result);
  const oldValues = readComparison(session.result, 'old');
  const newValues = readComparison(session.result, 'new');
  const comparisonRows: Array<{
    id: string;
    labelKey: CopyKey;
    oldPaise: number;
    newPaise: number;
  }> = [
    { id: 'gross', labelKey: 'regime.row.gross', oldPaise: oldValues.gross, newPaise: newValues.gross },
    { id: 'salary', labelKey: 'regime.row.salary', oldPaise: oldValues.salary, newPaise: newValues.salary },
    { id: 'via', labelKey: 'regime.row.via', oldPaise: oldValues.via, newPaise: newValues.via },
    { id: 'taxable', labelKey: 'regime.row.taxable', oldPaise: oldValues.taxable, newPaise: newValues.taxable },
    { id: 'slab', labelKey: 'regime.row.slab', oldPaise: oldValues.slab, newPaise: newValues.slab },
    {
      id: 'cessInterest',
      labelKey: 'regime.row.cessInterest',
      oldPaise: oldValues.cessInterest,
      newPaise: newValues.cessInterest,
    },
    { id: 'total', labelKey: 'regime.row.total', oldPaise: oldValues.total, newPaise: newValues.total },
  ];
  const locked = vm.recommended.reasonCode === 'belated_locked';
  const savings = oldValues.total - newValues.total;
  const savingsCopy = locked
    ? copy('regime.savings.locked')
    : savings > 0
      ? copy('regime.savings.new', { amount: formatRupees(savings) })
      : savings < 0
        ? copy('regime.savings.old', { amount: formatRupees(-savings) })
        : copy('regime.savings.same');
  const barVm = {
    ...vm,
    cards: vm.cards.map((card) => ({
      ...card,
      taxPaise: card.regime === 'old' ? oldValues.total : newValues.total,
    })),
  };
  const selected = locked && picked === 'old' ? null : picked;

  async function confirm(regime: Regime): Promise<void> {
    await saveSession({ chosenRegime: regime });
    onNext();
  }

  return (
    <section className="regime">
      <h2 className="regime__title">{copy('regime.title')}</h2>
      <p
        className="regime__savings"
        data-saving={savings > 0 ? 'new' : savings < 0 ? 'old' : 'same'}
      >
        {savingsCopy}
      </p>

      <div className="regime__cards">
        {vm.cards.map((card) => {
          const recommended = vm.recommended.regime === card.regime;
          const key = reasonKey(vm.recommended.reasonCode);
          const values = card.regime === 'old' ? oldValues : newValues;
          const scalePercent = barHeight(values.total, barVm);
          const scale = scalePercent / 100;
          const name = copy(card.regime === 'old' ? 'island.regime.old' : 'island.regime.new');
          const cardLocked = locked && card.regime === 'old';
          return (
            <section
              key={card.regime}
              className="regime__card"
              data-regime={card.regime}
              data-recommended={recommended ? 'yes' : 'no'}
              data-selected={selected === card.regime ? 'true' : 'false'}
              data-locked={cardLocked ? 'true' : 'false'}
            >
              <div className="regime__card-head">
                <h3 className="regime__name">{name}</h3>
                {recommended ? (
                  <span className="regime__badge">{copy('regime.recommended')}</span>
                ) : null}
              </div>
              <p className="regime__tax-label">{copy('regime.tax')}</p>
              <p className="regime__tax">
                <MoneyFig paise={values.total} />
              </p>
              <p className="regime__income">
                {copy('regime.income')} <MoneyFig paise={values.taxable} />
              </p>
              <div className="regime__track" aria-hidden="true">
                <motion.div
                  className="regime__bar"
                  data-bar={card.regime}
                  data-scale={scalePercent}
                  initial={reduced ? { scaleX: scale } : { scaleX: 0 }}
                  animate={{
                    scaleX: scale,
                    transition: reduced
                      ? { duration: 0 }
                      : { duration: DURATION.slow, ease: EASE.standard },
                  }}
                  style={{ transformOrigin: 'left' }}
                />
              </div>
              {recommended ? (
                <p className="regime__reason" data-reason={vm.recommended.reasonCode}>
                  {key === null ? vm.recommended.reasonCode : copy(key)}
                </p>
              ) : null}
              <label className="regime__pick" htmlFor={`regime-${card.regime}`}>
                <input
                  id={`regime-${card.regime}`}
                  type="radio"
                  name="regime"
                  value={card.regime}
                  aria-label={copy('regime.pickLabel', { regime: name })}
                  aria-describedby={cardLocked ? 'regime-old-lock' : undefined}
                  checked={selected === card.regime}
                  disabled={cardLocked}
                  onChange={() => setPicked(card.regime)}
                />
                {copy('regime.pick')}
              </label>
              {cardLocked ? (
                <p className="regime__card-lock" id="regime-old-lock">
                  {copy('regime.lock')}
                </p>
              ) : null}
            </section>
          );
        })}
      </div>

      <button
        type="button"
        className="regime__confirm"
        disabled={selected === null}
        onClick={() => {
          if (selected !== null) void confirm(selected);
        }}
      >
        {copy('regime.confirm')}
      </button>

      <div className="regime__table-wrap">
        <table className="regime__table">
          <caption className="regime__table-title">{copy('regime.table.caption')}</caption>
          <thead>
            <tr>
              <th scope="col">{copy('regime.table.measure')}</th>
              <th scope="col" className="regime__number">{copy('island.regime.old')}</th>
              <th scope="col" className="regime__number">{copy('island.regime.new')}</th>
              <th scope="col" className="regime__number">{copy('regime.table.difference')}</th>
            </tr>
          </thead>
          <tbody>
            {comparisonRows.map((row) => (
              <tr key={row.id} data-row={row.id}>
                <th scope="row">{copy(row.labelKey)}</th>
                <td className="regime__number"><MoneyFig paise={row.oldPaise} /></td>
                <td className="regime__number"><MoneyFig paise={row.newPaise} /></td>
                <td className="regime__number"><MoneyFig paise={row.newPaise - row.oldPaise} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="regime__note" data-tone="estimate">
        {copy('regime.estimateNote')}
      </p>
      {onBack === undefined ? null : (
        <button type="button" className="regime__back" onClick={onBack}>
          {copy('action.back')}
        </button>
      )}
    </section>
  );
}
