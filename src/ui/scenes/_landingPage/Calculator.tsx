import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { formatRupees } from '../../components/MoneyFig/format';
import { DURATION, EASE } from '../../motion/tokens';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import { barPercent, estimate, formatTyping, readAmount } from './calc';

const START_INCOME = '12,00,000';
const START_SAVINGS = '1,50,000';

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
  return (
    <div className="land-field">
      <label className="land-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="land-field__wrap">
        <span className="land-field__prefix" aria-hidden="true">
          {copy('moneyField.rupee')}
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
  const { reduced } = useMotionPrefs();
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

        <label className="land-calc__range">
          <span>{copy('land.calc.drag')}</span>
          <input
            type="range"
            min="0"
            max="5000000"
            step="10000"
            value={incomePaise === null ? 0 : incomePaise / 100}
            onChange={(event) => setIncome(formatTyping(event.target.value))}
          />
        </label>

        {usable ? null : (
          <p className="land-field__error" role="alert">
            {copy('land.calc.error')}
          </p>
        )}

        <p className="land-fine land-calc__note">{copy('land.calc.note')}</p>
      </div>

      <div className="land-calc__out" aria-live="polite">
        <div className="land-calc__out-head">
          <h3 className="land-calc__title">{copy('land.calc.out')}</h3>
          <span className="land-calc__live">{copy('land.calc.live')}</span>
        </div>

        <div className="land-side" data-win={newWins ? 'yes' : 'no'}>
          <div className="land-side__head">
            <span className="land-side__name">{copy('land.calc.new')}</span>
            <motion.span
              className="land-side__value"
              key={`new-${out?.newTotal ?? 'empty'}`}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0 : DURATION.fast, ease: EASE.standard }}
            >
              {out ? formatRupees(out.newTotal) : '—'}
            </motion.span>
          </div>
          <div className="land-bar">
            <motion.div
              className="land-bar__fill"
              initial={reduced ? false : { scaleX: 0 }}
              animate={{ scaleX: out ? barPercent(out.newTotal, out.oldTotal) / 100 : 0 }}
              transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE.standard }}
            />
          </div>
        </div>

        <div className="land-side" data-win={oldWins ? 'yes' : 'no'}>
          <div className="land-side__head">
            <span className="land-side__name">{copy('land.calc.old')}</span>
            <motion.span
              className="land-side__value"
              key={`old-${out?.oldTotal ?? 'empty'}`}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0 : DURATION.fast, ease: EASE.standard }}
            >
              {out ? formatRupees(out.oldTotal) : '—'}
            </motion.span>
          </div>
          <div className="land-bar">
            <motion.div
              className="land-bar__fill"
              initial={reduced ? false : { scaleX: 0 }}
              animate={{ scaleX: out ? barPercent(out.oldTotal, out.newTotal) / 100 : 0 }}
              transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE.standard }}
            />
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
