import { motion } from 'framer-motion';
import { useState } from 'react';
import { DURATION, EASE } from '../../motion/tokens';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { FORM_COPY, SOURCES, pickForm, type SourceId } from './data';

const SOURCE_COPY: Record<SourceId, { title: CopyKey; note: CopyKey }> = {
  salary: { title: 'land.form.src.salary.title', note: 'land.form.src.salary.note' },
  other: { title: 'land.form.src.other.title', note: 'land.form.src.other.note' },
  house: { title: 'land.form.src.house.title', note: 'land.form.src.house.note' },
  capital: { title: 'land.form.src.capital.title', note: 'land.form.src.capital.note' },
  presumptive: { title: 'land.form.src.presumptive.title', note: 'land.form.src.presumptive.note' },
  business: { title: 'land.form.src.business.title', note: 'land.form.src.business.note' },
  crypto: { title: 'land.form.src.crypto.title', note: 'land.form.src.crypto.note' },
  foreign: { title: 'land.form.src.foreign.title', note: 'land.form.src.foreign.note' },
  director: { title: 'land.form.src.director.title', note: 'land.form.src.director.note' },
  unlisted: { title: 'land.form.src.unlisted.title', note: 'land.form.src.unlisted.note' },
  agri: { title: 'land.form.src.agri.title', note: 'land.form.src.agri.note' },
};

const DEFAULT: SourceId[] = ['salary', 'other'];

/** A guide, not a verdict: it reads only what is ticked here and says so twice on screen. */
export function FormPicker() {
  const [picked, setPicked] = useState<SourceId[]>(DEFAULT);
  const result = pickForm(picked);
  const { reduced } = useMotionPrefs();

  function toggle(id: SourceId): void {
    setPicked((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  const card = result.form ? FORM_COPY[result.form] : null;

  return (
    <div className="land-picker">
      <div className="land-picker__panel">
        <div className="land-picker__head">
          <h3 className="land-picker__title">{copy('land.form.panel')}</h3>
          <span className="land-picker__note">{copy('land.form.panelNote')}</span>
        </div>
        <p className="land-fine">{copy('land.form.stays')}</p>

        <div className="land-picker__grid">
          {SOURCES.map((id) => (
            <label className="land-opt" key={id} data-on={picked.includes(id) ? 'yes' : 'no'}>
              <input
                type="checkbox"
                className="land-opt__input"
                checked={picked.includes(id)}
                onChange={() => toggle(id)}
              />
              <span className="land-opt__box" aria-hidden="true" />
              <span>
                <span className="land-opt__label">{copy(SOURCE_COPY[id].title)}</span>
                <span className="land-opt__note">{copy(SOURCE_COPY[id].note)}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="land-picker__foot">
          <button type="button" className="land-textbtn" onClick={() => setPicked(DEFAULT)}>
            {copy('land.form.reset')}
          </button>
        </div>
      </div>

      <motion.div
        className="land-result"
        aria-live="polite"
        key={result.form ?? 'none'}
        initial={reduced ? false : { opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE.standard }}
      >
        <div className="land-result__top">
          <span className="land-result__eyebrow">{copy('land.form.eyebrow')}</span>
          <span className="land-result__badge">{result.form ?? '—'}</span>
        </div>

        <h3 className="land-result__name">{card ? copy(card.name) : copy('land.form.pick')}</h3>
        <p className="land-result__desc">{card ? copy(card.desc) : copy('land.form.pickSub')}</p>

        <ul className="land-result__why">
          {result.reasons.map((reason) => (
            <li key={reason} className="land-result__reason">
              {copy(reason)}
            </li>
          ))}
        </ul>

        {card ? (
          <div className="land-result__needs">
            <span className="land-result__needs-label">{copy('land.form.need')}</span>
            <div className="land-result__chips">
              {card.needs.map((need) => (
                <span key={need} className="land-chip">
                  {copy(need)}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <a className="land-btn land-btn--primary land-btn--block" href="/app">
          {result.form ? copy('land.form.start', { form: result.form }) : copy('land.nav.start')}
        </a>
        <p className="land-fine land-result__guide">{copy('land.form.guide')}</p>
      </motion.div>
    </div>
  );
}
