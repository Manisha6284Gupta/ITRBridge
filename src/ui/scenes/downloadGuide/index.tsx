import { motion } from 'framer-motion';
import { useState } from 'react';
import { useMotionPrefs } from '../../motion/reduced';
import { goldShiver } from '../../motion/variants';
import { copy } from '../../session/copy';
import { humanMessage } from '../../session/messages';
import { factsStop } from '../../session/facts';
import { fixClassification } from '../../session/journey';
import { deleteAllMyData, saveSession, useSession } from '../../session/store';
import { toGuideVM, type Regime } from '../../session/vm';
import { buildDownload, utilityGuide, type DownloadGuideProps } from './contract';

/** The file, what the checks said, and the way to take it to the utility. */
export function DownloadGuide({ onBack }: DownloadGuideProps) {
  const session = useSession();
  const { reduced } = useMotionPrefs();
  const [deleted, setDeleted] = useState(false);
  const regime = session.chosenRegime;

  if (deleted) {
    return (
      <section className="guide guide--deleted">
        <p className="guide__deleted">{copy('guide.deleted')}</p>
      </section>
    );
  }

  const stopped = session.facts === null ? null : factsStop(session.facts);
  if (stopped !== null) {
    return (
      <section className="guide guide--empty">
        <p className="guide__empty">{copy(stopped.key)}</p>
      </section>
    );
  }

  if (!session.result || regime === null) {
    return (
      <section className="guide guide--empty">
        <p className="guide__empty">{copy('guide.empty')}</p>
      </section>
    );
  }

  const side = session.result.forms[regime];
  const payload = buildDownload(session.result, regime);
  const vm = toGuideVM(session.result, regime, payload.fileName);
  const utility = utilityGuide();
  const { mustFix, pleaseCheck } = fixClassification(session.result, regime);
  const blocked = mustFix.length > 0;
  const acknowledged = pleaseCheck.filter((item) => session.acknowledgedWarnings.includes(item));

  return (
    <section className="guide" data-form={side.form}>
      <h2 className="guide__title">{copy('guide.title')}</h2>
      <p className="guide__badge">{copy('island.estimate.badge')}</p>
      <p className="guide__caveat">{copy('island.estimate.note')}</p>

      {blocked ? (
        <p className="guide__blocked">{copy('guide.blocked')}</p>
      ) : (
        <a
          className="guide__download"
          href={payload.href}
          download={payload.fileName}
          onClick={() =>
            void saveSession({
              confirmed: { ...session.confirmed, downloaded: true },
            })
          }
        >
          {copy('guide.download')} — {payload.fileName}
        </a>
      )}

      {acknowledged.length === 0 ? null : (
        <section className="guide__acknowledged">
          <h3 className="guide__acknowledged-title">{copy('guide.acknowledged')}</h3>
          <ul className="guide__acknowledged-list">
            {acknowledged.map((item) => (
              <li key={item}>{humanMessage(item)}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="guide__layers">
        {([
          ['L1', vm.l1, 'guide.layerL1'],
          ['L2', vm.l2, 'guide.layerL2'],
          ['L3', vm.l3, 'guide.layerL3'],
        ] as const).map(([layer, run, label]) => {
          // Reduced motion removes the shiver, never the state: a failed layer keeps its gold edge.
          const failed = !run.pass;
          const shiver = failed && !reduced;
          const body = (
            <>
              <h3 className="guide__layer-title">
                {copy(label)}{' '}
                <span data-verdict={run.pass ? 'pass' : 'fail'}>
                  {copy(run.pass ? 'guide.pass' : 'guide.fail')}
                </span>
              </h3>
              <ul className="guide__errors">
                {run.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </>
          );

          return shiver ? (
            <motion.section
              key={layer}
              className="guide__layer"
              data-layer={layer}
              data-shiver="yes"
              variants={goldShiver}
              initial="idle"
              animate="shiver"
            >
              {body}
            </motion.section>
          ) : (
            <section
              key={layer}
              className="guide__layer"
              data-layer={layer}
              data-shiver={failed ? 'yes' : 'no'}
            >
              {body}
            </section>
          );
        })}
      </section>

      {/* §6.5: a clean claim only when every check ran clean and nothing was removed. */}
      {vm.l1.pass && vm.l2.pass && vm.l3.pass && vm.checks.leftOut.length === 0 ? (
        <p className="guide__pending">{copy('guide.checked')}</p>
      ) : null}
      {/* shortcut: a left-out schedule is named only by withholding the claim, list it if leftOut stops being empty. */}
      <p className="guide__pending">{copy('guide.utilityNote')}</p>

      <section className="guide__warnings">
        <h3 className="guide__warnings-title">{copy('guide.warnings')}</h3>
        <ul className="guide__warning-list">
          {vm.warnings.map((warning) => (
            <li key={warning}>{humanMessage(warning)}</li>
          ))}
        </ul>
      </section>

      <section className="guide__utility">
        <h3 className="guide__utility-title">{utility.title}</h3>
        <p className="guide__utility-intro">{utility.intro}</p>
        <ol className="guide__utility-steps">
          {utility.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>

      <div className="guide__actions">
        {onBack === undefined ? null : (
          <button type="button" className="guide__back" onClick={onBack}>
            {copy('action.back')}
          </button>
        )}
        <button
          type="button"
          className="guide__delete"
          onClick={() => {
            void deleteAllMyData().then(() => setDeleted(true));
          }}
        >
          {copy('guide.delete')}
        </button>
      </div>
    </section>
  );
}
