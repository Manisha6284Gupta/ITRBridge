import * as Dialog from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { useMotionPrefs } from '../../motion/reduced';
import { goldShiver } from '../../motion/variants';
import { copy } from '../../session/copy';
import { humanMessage } from '../../session/messages';
import { factsStop } from '../../session/facts';
import { fixClassification } from '../../session/journey';
import { deleteAllMyData, saveSession, useSession } from '../../session/store';
import { toGuideVM, type Regime } from '../../session/vm';
import { buildDownload, utilityGuide, type DownloadGuideProps, type DownloadPayload } from './contract';

/** The file, what the checks said, and the way to take it to the utility. */
export function DownloadGuide({ onBack, onDeleted }: DownloadGuideProps) {
  const session = useSession();
  const { reduced } = useMotionPrefs();
  const [confirming, setConfirming] = useState(false);
  const regime = session.chosenRegime;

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
      {vm.warnings.some((warning) => warning.includes('manual_review_needed')) || vm.checks.leftOut.length > 0 ? (
        <p className="guide__review">{copy('guide.reviewNeeded')}</p>
      ) : null}

      {blocked ? (
        <p className="guide__blocked">{copy('guide.blocked')}</p>
      ) : (
        <DownloadAction
          payload={payload}
          onDownload={() =>
            void saveSession({
              confirmed: { ...session.confirmed, downloaded: true },
            })
          }
        />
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

      <section className="guide__trust">
        <h3 className="guide__trust-title">{copy('guide.trustTitle')}</h3>
        <div className="guide__layers">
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
        </div>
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

      <section className="guide__import">
        {([
          ['document', 'guide.import.one', 'guide.import.oneText'],
          ['upload', 'guide.import.two', 'guide.import.twoText'],
          ['check', 'guide.import.three', 'guide.import.threeText'],
        ] as const).map(([icon, titleKey, textKey]) => (
          <article className="guide__import-card" key={titleKey}>
            <Icon name={icon} />
            <h3>{copy(titleKey)}</h3>
            <p>{copy(textKey)}</p>
          </article>
        ))}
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
        <Dialog.Root open={confirming} onOpenChange={setConfirming}>
          <Dialog.Trigger asChild>
            <button type="button" className="guide__delete">
              {copy('guide.delete')}
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="resume__dialog-overlay" />
            <Dialog.Content
              className="resume__dialog"
              aria-describedby="guide-delete-confirm-description"
            >
              <Dialog.Title className="resume__dialog-title">
                {copy('guide.confirmTitle')}
              </Dialog.Title>
              <Dialog.Description
                className="resume__dialog-description"
                id="guide-delete-confirm-description"
              >
                {copy('guide.confirm')}
              </Dialog.Description>
              <div className="resume__dialog-actions">
                <Dialog.Close asChild>
                  <button type="button" className="resume__quiet" autoFocus>
                    {copy('guide.confirmNo')}
                  </button>
                </Dialog.Close>
                <button
                  type="button"
                  className="resume__danger"
                  onClick={() => {
                    void deleteAllMyData().then(onDeleted);
                  }}
                >
                  {copy('guide.confirmYes')}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </section>
  );
}

function DownloadAction({
  payload,
  onDownload,
}: {
  payload: DownloadPayload;
  onDownload: () => void;
}) {
  const [sha, setSha] = useState('');
  useEffect(() => {
    let active = true;
    if (typeof crypto === 'undefined' || crypto.subtle === undefined) return;
    const bytes = new TextEncoder().encode(JSON.stringify(payload.json, null, 2));
    void crypto.subtle.digest('SHA-256', bytes).then((buffer) => {
      if (!active) return;
      setSha([...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
    });
    return () => {
      active = false;
    };
  }, [payload.json]);

  return (
    <div className="guide__download-wrap">
      <a
        className="guide__download"
        href={payload.href}
        download={payload.fileName}
        onClick={onDownload}
      >
        <Icon name="document" />
        {copy('guide.download')} — {payload.fileName}
      </a>
      <p className="guide__download-size">
        {copy('guide.downloadSize', { bytes: payload.sizeBytes })}{' '}
        {sha === '' ? copy('guide.hashPending') : copy('guide.downloadHash', { hash: sha })}
      </p>
      <p className="guide__privacy">{copy('guide.privacy')}</p>
    </div>
  );
}
