import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { cardReveal, staggerGrid } from '../../motion/variants';
import { useMotionPrefs } from '../../motion/reduced';
import { copy } from '../../session/copy';
import { figuresIn } from '../../session/documents';
import { DOCUMENTS } from '../../session/record';
import { guideFor, type GuideId } from '../docGuides/contract';
import type { StartProps } from './contract';
import { NEEDS, type Need } from './needs';

/** The filter for a paper the app cannot read yet: the person may still hand the file over. */
const PAPER_FILES = '.pdf,.jpg,.jpeg,.png';

interface Picked {
  name: string;
  /** Present when the reader counted figures. */
  count?: number;
  /** Present when the reader refused the file; the picker stays open. */
  reasons?: readonly string[];
}

/** The first screen: one question and two answers. Nothing else, so no answer can be ignored (S1). */
export function Start({
  onPapers,
  onEmpty,
  onUpload,
  added = [],
  allowDirectUpload = false,
  onRead,
}: StartProps) {
  const motionPrefs = useMotionPrefs();
  const [openGuide, setOpenGuide] = useState<GuideId | null>(null);
  const [needsOpen, setNeedsOpen] = useState(false);
  const drawer = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState<GuideId | null>(null);
  const [picked, setPicked] = useState<Partial<Record<GuideId, Picked>>>({});
  const openNeed = openGuide === null ? null : NEEDS.find((need) => need.guide === openGuide) ?? null;
  const guide = openNeed === null ? null : guideFor(openNeed.guide);
  const pick = openNeed === null ? undefined : picked[openNeed.guide];
  const already = openNeed !== null && openNeed.reader !== undefined && added.includes(openNeed.reader);
  // A refused paper has no picker, an added one has none, and a paper with a reader needs the
  // upload handler. A failed read keeps the picker so the person can try another file.
  const showPicker =
    openNeed !== null &&
    openNeed.refused !== true &&
    !already &&
    (openNeed.reader === undefined || onUpload !== undefined) &&
    (pick === undefined || pick.reasons !== undefined);

  useEffect(() => {
    if (needsOpen) drawer.current?.scrollIntoView?.({ block: 'nearest' });
  }, [needsOpen]);

  function acceptFor(need: Need): string {
    if (need.reader === undefined) return PAPER_FILES;
    return DOCUMENTS.find((doc) => doc.id === need.reader)?.accept.join(',') ?? PAPER_FILES;
  }

  async function take(need: Need, file: File): Promise<void> {
    const kind = need.reader;
    // A paper with no reader is never opened. Its file name is shown back so the person knows the
    // app saw it, and the typed fallback stays the only way its figures reach the return.
    if (kind === undefined || onUpload === undefined) {
      setPicked((all) => ({ ...all, [need.guide]: { name: file.name } }));
      return;
    }
    setBusy(need.guide);
    const receipt = await onUpload(kind, file);
    setBusy(null);
    setPicked((all) => ({
      ...all,
      [need.guide]: receipt.ok
        ? { name: file.name, count: figuresIn(kind, receipt.slot) }
        : { name: file.name, reasons: receipt.reasons },
    }));
    if (receipt.ok) onRead?.();
  }

  return (
    <section className="start">
      <header className="start__intro">
        <p className="start__ay">{copy('island.ay')}</p>
        <h1 className="start__question">{copy('start.question')}</h1>
        <p className="start__hint">{copy('start.hint')}</p>
        {/* The hard fact, in bytes. The footer carries the fuller promise, so this strip does not
            repeat it — two statements of the same thing read as a sales pitch, not a fact. */}
        <p className="start__seal">
          <Icon name="lock" />
          <span className="start__seal-value">{copy('start.seal')}</span>
        </p>
      </header>

      <motion.div
        className="start__answers"
        variants={motionPrefs.reduced ? undefined : staggerGrid}
        initial={motionPrefs.reduced ? false : 'hidden'}
        animate="visible"
      >
        <motion.button
          type="button"
          className="start__answer"
          data-door="papers"
          variants={motionPrefs.reduced ? undefined : cardReveal}
          whileHover={motionPrefs.reduced ? undefined : { y: -3 }}
          whileTap={motionPrefs.reduced ? undefined : { scale: 0.99 }}
          onClick={() => {
            if (!allowDirectUpload) {
              onPapers();
              return;
            }
            setNeedsOpen(true);
            setOpenGuide(NEEDS[0].guide);
          }}
        >
          <span className="start__badge">{copy('start.path.papers.badge')}</span>
          <span className="start__answer-icon">
            <Icon name="document" />
          </span>
          <span className="start__answer-body">
            <span className="start__answer-title">{copy('start.path.papers.title')}</span>
            <span className="start__answer-hint">{copy('start.path.papers.hint')}</span>
          </span>
          <span className="start__answer-action">
            <Icon name="upload" />
            <span>{copy('start.path.papers.action')}</span>
          </span>
        </motion.button>

        <motion.button
          type="button"
          className="start__answer"
          data-door="empty"
          variants={motionPrefs.reduced ? undefined : cardReveal}
          whileHover={motionPrefs.reduced ? undefined : { y: -3 }}
          whileTap={motionPrefs.reduced ? undefined : { scale: 0.99 }}
          onClick={onEmpty}
        >
          <span className="start__answer-icon">
            <Icon name="keyboard" />
          </span>
          <span className="start__answer-body">
            <span className="start__answer-title">{copy('start.path.empty.title')}</span>
            <span className="start__answer-hint">{copy('start.path.empty.hint')}</span>
          </span>
          <span className="start__answer-action">
            <span>{copy('start.path.empty.action')}</span>
            <span className="start__answer-arrow" aria-hidden="true">
              →
            </span>
          </span>
        </motion.button>
      </motion.div>

      {allowDirectUpload ? (
        <p className="start__direct-note">{copy('start.path.papers.add')}</p>
      ) : null}

      <section className="start__walk" aria-label={copy('start.how.steps')}>
        <h2 className="start__strip-title">{copy('start.how.steps')}</h2>
        <ol className="start__walk-list">
          <li>{copy('start.walk.one')}</li>
          <li>{copy('start.walk.two')}</li>
          <li>{copy('start.how.three')}</li>
        </ol>
      </section>

      <details
        className="start__need-drawer"
        ref={drawer}
        open={needsOpen}
        onToggle={(event) => setNeedsOpen(event.currentTarget.open)}
      >
        <summary className="start__strip-title">{copy('start.need.title')}</summary>
        <div className="start__needs">
        <p className="start__need-lead">{copy('start.need.lead')}</p>
        <ul className="start__need-list">
          {NEEDS.map((need) => (
            <li className="start__need-item" key={need.id}>
              <button
                type="button"
                className="start__need start__need-button"
                aria-expanded={openGuide === need.guide}
                onClick={() => setOpenGuide(openGuide === need.guide ? null : need.guide)}
              >
                <Icon name="document" />
                <span>{copy(need.name)}</span>
              </button>
            </li>
          ))}
        </ul>
        {guide === null || openNeed === null ? null : (
          <div className="start__need-guide">
            <p className="start__need-intro">{guide.intro}</p>
            <ol className="start__need-steps">
              {guide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {openNeed.refused === true ? (
              <p className="start__need-note">{copy('need.note.unsupported')}</p>
            ) : null}
            {already ? <p className="start__need-note">{copy('need.added')}</p> : null}
            {showPicker ? (
              <>
                <label className="start__need-picker">
                  <Icon name="upload" />
                  <span>
                    {busy === openNeed.guide ? copy('need.reading') : copy('action.chooseFile')}
                  </span>
                  <input
                    type="file"
                    className="start__need-file"
                    accept={acceptFor(openNeed)}
                    disabled={busy !== null}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void take(openNeed, file);
                      event.target.value = '';
                    }}
                  />
                </label>
                {openNeed.reader === undefined ? (
                  <p className="start__need-note">{copy('need.note.typed')}</p>
                ) : null}
              </>
            ) : null}
            {pick === undefined ? null : pick.reasons !== undefined ? (
              <ul className="start__need-reasons">
                {pick.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : pick.count !== undefined ? (
              <p className="start__need-read">{copy('documents.read', { count: pick.count })}</p>
            ) : (
              <p className="start__need-note">{copy('need.notRead', { name: pick.name })}</p>
            )}
          </div>
        )}
        <p className="start__need-skip">{copy('start.need.skip')}</p>
        </div>
      </details>

      <footer className="start__footer">
        <p className="start__trust">
          <span className="start__trust-icon">
            <Icon name="lock" />
          </span>
          <span>{copy('start.trust')}</span>
        </p>
      </footer>
    </section>
  );
}
