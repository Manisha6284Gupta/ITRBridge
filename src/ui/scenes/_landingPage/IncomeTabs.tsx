import { useState } from 'react';
import { copy } from '../../session/copy';
import { INCOME_TABS, TAB_ROWS, type IncomeTab } from './data';

function TabCard({ tab }: { tab: IncomeTab }) {
  return (
    <div className="land-sched">
      <div className="land-sched__head">
        <span>{copy(tab.cardHead)}</span>
        <span className="land-sched__badge">{copy('land.tabs.card.badge')}</span>
      </div>
      <div className="land-sched__rows">
        {TAB_ROWS.map((label, index) => {
          const row = tab.rows[index];
          return (
            <div className="land-sched__row" key={label}>
              <span className="land-sched__k">{copy(label)}</span>
              <span className="land-sched__v" data-soft={row.soft ? 'yes' : 'no'}>
                {row.soft ? '− ' : ''}₹{row.value}
              </span>
            </div>
          );
        })}
      </div>
      <div className="land-sched__foot">
        <span>{copy(tab.foot)}</span>
        <b>{copy(tab.form)}</b>
      </div>
    </div>
  );
}

/** Five tabs and their panels; the panel content is data, the tab strip is the only state. */
export function IncomeTabs() {
  const [active, setActive] = useState(INCOME_TABS[0].id);

  return (
    <div className="land-tabs">
      <div className="land-tabs__strip" role="tablist" aria-label={copy('land.income.title')}>
        {INCOME_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className="land-tab"
            id={`land-tab-${tab.id}`}
            aria-controls={`land-panel-${tab.id}`}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
          >
            {copy(tab.label)}
          </button>
        ))}
      </div>

      {INCOME_TABS.map((tab) => (
        <div
          key={tab.id}
          className="land-tabpanel"
          role="tabpanel"
          id={`land-panel-${tab.id}`}
          aria-labelledby={`land-tab-${tab.id}`}
          hidden={active !== tab.id}
        >
          <div>
            <h3 className="land-h3">{copy(tab.title)}</h3>
            <p className="land-body">{copy(tab.body)}</p>
            <ul className="land-ticks">
              {tab.ticks.map((tick) => (
                <li key={tick} className="land-ticks__item">
                  {copy(tick)}
                </li>
              ))}
            </ul>
          </div>
          <TabCard tab={tab} />
        </div>
      ))}
    </div>
  );
}
