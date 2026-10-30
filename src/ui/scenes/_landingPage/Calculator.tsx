import { useState } from 'react';
import { formatRupees } from '../../components/MoneyFig/format';
import { copy } from '../../session/copy';
import { barPercent, estimate, formatTyping, readAmount, stepAmount } from './calc';

const START_INCOME = '12,00,000';
const START_SAVINGS = '1,50,000';

/** The amount a single press adds or takes away, in rupees. */
const STEP_RUPEES = 10_000;

interface AmountFieldProps {
  id: string;
  label: string;
  help: string;
  value: string;
  onChange: (next: string) => void;
}

/**
 * One rupee amount: the `₹` cell, the number, and a pair of step buttons. The buttons are there
 * because the reference did it that way and because nudging a figure is more useful here than
 * retyping it; typing still works exactly as before.
 */
function AmountField({ id, label, help, value, onChange }: AmountFieldProps) {
  const step = (direction: 1 | -1) =>
    onChange(formatTyping(stepAmount(value, direction * STEP_RUPEES)));

  return (
    <div className="land-field">
      <label className="land-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="land-field__wrap">
        <span className="land-field__prefix" aria-hidden="true">
          ₹
        </span>
        <input
          id={id}
          className="land-field__input"
          type="text"
          inputMode="numeric"
          value={value}
          aria-describedby={`${id}-help`}
          onChange={(event) => onChange(formatTyping(event.target.value))}
        />
        <div className="land-field__steps">
          <button
            type="button"
            className="land-field__step"
            onClick={() => step(1)}
            aria-label={copy('land.calc.more', { label })}
          >
            <span aria-hidden="true">+</span>
          </button>
          <button
            type="button"
            className="land-field__step"
            onClick={() => step(-1)}
            aria-label={copy('land.calc.less', { label })}
          >
            <span aria-hidden="true">−</span>
          </button>
        </div>
      </div>
      <p className="land-field__help" id={`${id}-help`}>
        {help}
      </p>
    </div>
  );
}

/**
 * Both rules, settled by the same engine that writes a real return. The figures are paise from
 * the engine and are formatted once, here; the page never recomputes a tax of its own.
 */
export function Calculator() {
  const [income, setIncome] = useState(START_INCOME);
  const [savings, setSavings] = useState(START_SAVINGS);

  const incomeRead = readAmount(income);
  const savingsRead = readAmount(savings);
  const incomePaise = 'paise' in incomeRead ? incomeRead.paise : null;
  const savingsPaise = 'paise' in savingsRead ? savingsRead.paise : null;
  const usable = incomePaise !== null && savingsPaise !== null;

  const out = incomePaise !== null && savingsPaise !== null ? estimate(incomePaise, savingsPaise) : null;
  const lower = out ? Math.min(out.oldTotal, out.newTotal) : 0;
  const oldWins = out ? out.oldTotal < out.newTotal : false;
  const newWins = out ? out.newTotal < out.oldTotal : false;

  let verdict = copy('land.calc.both');
  if (out && out.oldTotal === 0 && out.newTotal === 0) verdict = copy('land.calc.none');
  else if (out && newWins) {
    verdict = copy('land.calc.newLower', { amount: formatRupees(out.oldTotal - out.newTotal) });
  } else if (out && oldWins) {
    verdict = copy('land.calc.oldLower', { amount: formatRupees(out.newTotal - out.oldTotal) });
  }

  return (
    <div className="land-calc">
      <div className="land-panel">
        <AmountField
          id="land-income"
          label={copy('land.calc.income')}
          help={copy('land.calc.incomeHelp')}
          value={income}
          onChange={setIncome}
        />

        <AmountField
          id="land-savings"
          label={copy('land.calc.savings')}
          help={copy('land.calc.savingsHelp')}
          value={savings}
          onChange={setSavings}
        />

        {usable ? null : (
          <p className="land-field__error" role="alert">
            {copy('land.calc.error')}
          </p>
        )}

        <p className="land-fine land-calc__note">{copy('land.calc.note')}</p>
      </div>

      <div className="land-calc__out" aria-live="polite">
        <h3 className="land-calc__title">{copy('land.calc.out')}</h3>

        <div className="land-side" data-win={newWins ? 'yes' : 'no'}>
          <div className="land-side__head">
            <span className="land-side__name">{copy('land.calc.new')}</span>
            <span className="land-side__value">{out ? formatRupees(out.newTotal) : '—'}</span>
          </div>
          <div className="land-bar">
            <i style={{ width: `${out ? barPercent(out.newTotal, out.oldTotal) : 0}%` }} />
          </div>
        </div>

        <div className="land-side" data-win={oldWins ? 'yes' : 'no'}>
          <div className="land-side__head">
            <span className="land-side__name">{copy('land.calc.old')}</span>
            <span className="land-side__value">{out ? formatRupees(out.oldTotal) : '—'}</span>
          </div>
          <div className="land-bar">
            <i style={{ width: `${out ? barPercent(out.oldTotal, out.newTotal) : 0}%` }} />
          </div>
        </div>

        <p className="land-calc__verdict">{verdict}</p>

        <dl className="land-calc__meta">
          <div>
            <dt>{copy('land.calc.taxableNew')}</dt>
            <dd>{out ? formatRupees(out.newTaxable) : '—'}</dd>
          </div>
          <div>
            <dt>{copy('land.calc.taxableOld')}</dt>
            <dd>{out ? formatRupees(out.oldTaxable) : '—'}</dd>
          </div>
          <div>
            <dt>{copy('land.calc.rate')}</dt>
            <dd>
              {out && incomePaise !== null && incomePaise > 0 ? `${((lower / incomePaise) * 100).toFixed(1)}%` : '—'}
            </dd>
          </div>
          <div>
            <dt>{copy('land.calc.cess')}</dt>
            <dd>{copy('land.calc.cessValue')}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
