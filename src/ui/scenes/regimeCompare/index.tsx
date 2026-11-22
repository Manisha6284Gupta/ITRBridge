import { useState } from 'react';
import { MoneyFig } from '../../components/MoneyFig';
import { copy } from '../../session/copy';
import { saveSession, useSession } from '../../session/store';
import { toRegimeVM, type Regime } from '../../session/vm';
import { barHeight, reasonKey, type RegimeCompareProps } from './contract';

/** Two sides, two bars, and a choice the user has to make — nothing is pre-picked. */
export function RegimeCompare({ onNext, onBack }: RegimeCompareProps) {
  const session = useSession();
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

  async function confirm(regime: Regime): Promise<void> {
    await saveSession({ chosenRegime: regime });
    onNext();
  }

  return (
    <section className="regime">
      <h2 className="regime__title">{copy('regime.title')}</h2>

      {vm.cards.map((card) => {
        const recommended = vm.recommended.regime === card.regime;
        const key = reasonKey(vm.recommended.reasonCode);
        const height = barHeight(card.taxPaise, vm);
        return (
          <section
            key={card.regime}
            className="regime__card"
            data-regime={card.regime}
            data-recommended={recommended ? 'yes' : 'no'}
          >
            <h3 className="regime__name">
              {copy(card.regime === 'old' ? 'island.regime.old' : 'island.regime.new')}
            </h3>
            <p className="regime__tax">
              {copy('regime.tax')} <MoneyFig paise={card.taxPaise} />
            </p>
            <p className="regime__income">
              {copy('regime.income')} <MoneyFig paise={card.totalIncomePaise} />
            </p>
            <div className="regime__track">
              <div
                className="regime__bar"
                data-bar={card.regime}
                data-height={height}
                style={{ height: `${height}%` }}
              />
            </div>
            {recommended ? (
              <p className="regime__reason" data-reason={vm.recommended.reasonCode}>
                {copy('regime.recommended')}{' '}
                {key === null ? vm.recommended.reasonCode : copy(key)}
              </p>
            ) : null}
            <label className="regime__pick">
              <input
                type="radio"
                name="regime"
                value={card.regime}
                aria-label={`${copy(card.regime === 'old' ? 'island.regime.old' : 'island.regime.new')} — ${copy('regime.pick')}`}
                checked={picked === card.regime}
                onChange={() => setPicked(card.regime)}
              />
              {copy('regime.pick')}
            </label>
          </section>
        );
      })}

      <button
        type="button"
        className="regime__confirm"
        disabled={picked === null}
        onClick={() => {
          if (picked !== null) void confirm(picked);
        }}
      >
        {copy('regime.confirm')}
      </button>
      {onBack === undefined ? null : (
        <button type="button" className="regime__back" onClick={onBack}>
          {copy('action.back')}
        </button>
      )}
    </section>
  );
}
