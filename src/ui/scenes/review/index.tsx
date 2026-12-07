import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { IncomeMixChart } from '../../components/IncomeMixChart';
import { LedgerRow } from '../../components/LedgerRow';
import { formatRupees } from '../../components/MoneyFig/format';
import { Verdict } from '../../components/Verdict';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import type { CopyKey } from '../../session/copy.types';
import { saveSession, useSession } from '../../session/store';
import { applySeals, type ReviewLedgerVM } from '../../session/vm';
import { orderChapters, type ReviewProps } from './contract';

type Tab = 'overview' | 'computation' | 'credits' | 'regime';

const TABS: ReadonlyArray<[Tab, CopyKey]> = [
  ['overview', 'review.tab.overview'],
  ['computation', 'review.tab.computation'],
  ['credits', 'review.tab.credits'],
  ['regime', 'review.tab.regime'],
];

const ZERO_SUMMARY = { gross: 0, deductions: 0, taxable: 0, tax: 0, paid: 0, refundOrPayable: 0 };

function valueOf(chapter: ReviewLedgerVM, id: string): number {
  return chapter.rows.find((row) => row.id === id)?.paise ?? 0;
}

function populated(chapter: ReviewLedgerVM): boolean {
  return chapter.rows.some(
    (row) => row.state === 'ask' || (row.paise ?? 0) !== 0 || (row.text ?? '') !== '',
  );
}

/** The tax dashboard: one overview, one computation sheet, credits and the regime door. */
export function Review({
  form,
  chapters,
  reasons = [],
  onEdit,
  paused = [],
  onOpenSection,
  onBack,
  taxChangePaise = null,
  summaries = [],
  summary,
  onCompare,
}: ReviewProps) {
  const session = useSession();
  const { reduced } = useMotionPrefs();
  const [tab, setTab] = useState<Tab>('overview');
  const ordered = orderChapters(form, chapters);
  const marked = useRef(false);
  const figures = summary ?? ZERO_SUMMARY;
  // P1.1-01: an 80TTA/80TTB claim is old-regime only. When the shown regime is
  // new, the review says so beside the person's own answer line — with the
  // amount — so the claim can no longer look counted in this return. The shown
  // regime is the one the runner displays: chosen, else recommended, else new.
  const shownRegime = session.chosenRegime ?? session.result?.recommended.regime ?? 'new';
  const savingsInterest = (session.answers as Record<string, unknown>).savingsInterest;
  const showTttaNote =
    shownRegime === 'new' && typeof savingsInterest === 'number' && savingsInterest > 0;

  useEffect(() => {
    if (marked.current || session.confirmed.reviewed) return;
    marked.current = true;
    void saveSession({ confirmed: { ...session.confirmed, reviewed: true } });
  }, [session.confirmed]);

  async function sealHead(chapter: ReviewLedgerVM): Promise<void> {
    const ids = chapter.rows.filter((row) => row.state !== 'ask').map((row) => row.id);
    const allSealed = ids.length > 0 && ids.every((id) => session.sealedRows.includes(id));
    const sealedRows = allSealed
      ? session.sealedRows.filter((id) => !ids.includes(id))
      : [...new Set([...session.sealedRows, ...ids])];
    await saveSession({ sealedRows });
  }

  function renderChapter(chapter: ReviewLedgerVM): React.ReactNode {
    const rows = applySeals(chapter.rows, session.sealedRows);
    const confirmable = rows.filter((row) => row.state !== 'ask');
    const confirmed = confirmable.length > 0 && confirmable.every((row) => row.state === 'sealed');
    return (
      <section key={chapter.head} className="review__chapter" data-head={chapter.head}>
        <div className="review__chapter-head">
          <h2 className="review__chapter-title">{chapter.chapter}</h2>
          {populated(chapter) && confirmable.length > 0 ? (
            <button
              type="button"
              className="review__head-confirm"
              data-confirmed={confirmed ? 'true' : 'false'}
              onClick={() => void sealHead(chapter)}
            >
              {copy(confirmed ? 'review.confirmedHead' : 'review.confirmHead')}
            </button>
          ) : null}
        </div>
        {rows.map((row) => (
          <div key={row.id} className="review__row">
            <LedgerRow row={row} reduced={reduced} />
            {row.state === 'ask' ? (
              <button type="button" className="review__answer" onClick={() => onEdit(row.id)}>
                {copy('action.answer')}
              </button>
            ) : null}
          </div>
        ))}
      </section>
    );
  }

  const incomeSegments = [
    { id: 'salary', label: copy('chapter.salary'), valuePaise: valueOf(ordered.find((entry) => entry.head === 'salary') ?? { head: '', chapter: '', rows: [] }, 'salary.gross') },
    { id: 'house', label: copy('chapter.house'), valuePaise: valueOf(ordered.find((entry) => entry.head === 'houseProperty') ?? { head: '', chapter: '', rows: [] }, 'house.total') },
    { id: 'other', label: copy('chapter.other'), valuePaise: ordered.find((entry) => entry.head === 'otherSources')?.rows.reduce((sum, row) => sum + (row.paise ?? 0), 0) ?? 0 },
    { id: 'shares', label: copy('chapter.shares'), valuePaise: valueOf(ordered.find((entry) => entry.head === 'capGains') ?? { head: '', chapter: '', rows: [] }, 'shares.total.gain') },
    { id: 'business', label: copy('chapter.business'), valuePaise: valueOf(ordered.find((entry) => entry.head === 'businessPresumptive') ?? { head: '', chapter: '', rows: [] }, 'business.total') },
  ];

  return (
    <section className="review" data-form={form}>
      <Verdict form={form} reasons={reasons} />

      <div className="review__hero">
        <div className="review__kpis">
          {([
            ['gross', 'review.kpi.gross'],
            ['deductions', 'review.kpi.deductions'],
            ['taxable', 'review.kpi.taxable'],
            ['tax', 'review.kpi.tax'],
            ['paid', 'review.kpi.paid'],
          ] as const).map(([key, labelKey]) => (
            <div className="review__kpi" data-kpi={key} key={key}>
              <span>{copy(labelKey)}</span>
              <strong>{formatRupees(figures[key])}</strong>
            </div>
          ))}
        </div>
        <IncomeMixChart label={copy('review.incomeMix')} segments={incomeSegments} />
      </div>

      <div className="review__tabs" role="tablist" aria-label={copy('review.tab.overview')}>
        {TABS.map(([id, labelKey]) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="review__tab"
            data-selected={tab === id ? 'true' : 'false'}
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {copy(labelKey)}
            {tab === id ? (
              <motion.span
                className="review__tab-indicator"
                layoutId={reduced ? undefined : 'review-tab'}
                transition={{ duration: reduced ? 0 : 0.2 }}
                aria-hidden="true"
              />
            ) : null}
          </button>
        ))}
      </div>

      <motion.div
        className="review__panel"
        key={tab}
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.2 }}
      >
        {tab === 'overview' ? (
          <>
            {taxChangePaise === null || taxChangePaise === 0 ? null : (
              <p className="review__change" data-change={taxChangePaise > 0 ? 'up' : 'down'}>
                {copy('review.taxChange', { amount: formatRupees(Math.abs(taxChangePaise)) })}
              </p>
            )}
            {showTttaNote ? (
              <p className="review__change" data-note="80tta">
                {copy('review.savings80ttaNote', {
                  amount: formatRupees(savingsInterest as number),
                })}
              </p>
            ) : null}
            {paused.length === 0 ? null : (
              <section className="review__paused">
                <h2 className="review__paused-title">{copy('review.paused')}</h2>
                {paused.map((section) => (
                  <div className="review__paused-row" key={section.id}>
                    <span>{copy(section.labelKey)}</span>
                    <span className="review__paused-note">{copy('review.pausedNote')}</span>
                    {onOpenSection === undefined ? null : (
                      <button
                        type="button"
                        className="review__paused-link"
                        aria-label={`${copy('action.answer')} — ${copy(section.labelKey)}`}
                        onClick={() => onOpenSection(section.id)}
                      >
                        {copy('action.answer')}
                      </button>
                    )}
                  </div>
                ))}
              </section>
            )}
            {summaries.length === 0 ? null : (
              <section className="review__answers">
                <h2 className="review__answers-title">{copy('review.answers')}</h2>
                {summaries.map((answer) => (
                  <div className="review__answer-row" key={answer.id}>
                    <span className="review__answer-text">{answer.label}</span>
                    <span className="review__answer-source">{answer.source}</span>
                    <button type="button" className="review__answer-change" onClick={() => answer.onEdit(answer.id)}>
                      {copy('review.change')}
                    </button>
                  </div>
                ))}
              </section>
            )}
            {ordered.filter((chapter) => chapter.head !== 'taxes' && chapter.head !== 'tdsTcs').map(renderChapter)}
          </>
        ) : null}
        {tab === 'computation'
          ? ordered.filter((chapter) => chapter.head === 'taxes').map(renderChapter)
          : null}
        {tab === 'credits'
          ? ordered.filter((chapter) => chapter.head === 'tdsTcs').map(renderChapter)
          : null}
        {tab === 'regime' ? (
          <section className="review__regime">
            <p>{copy('review.regimeIntro')}</p>
            {onCompare === undefined ? null : (
              <button type="button" className="review__compare" onClick={onCompare}>
                {copy('review.compareRegimes')}
              </button>
            )}
          </section>
        ) : null}
      </motion.div>

      {onBack === undefined ? null : (
        <button type="button" className="review__back" onClick={onBack}>
          {copy('action.back')}
        </button>
      )}
    </section>
  );
}
