import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DynamicIsland } from '../components/DynamicIsland';
import { JourneyLine } from '../components/JourneyLine';
import { ThemeToggle } from '../components/ThemeToggle';
import { useMotionPrefs } from '../motion/reduced';
import { chapterTransition } from '../motion/variants';
import { buildManualInputs, readyToCompile, type ManualAnswers } from '../session/answers';
import { copy } from '../session/copy';
import type { CopyKey } from '../session/copy.types';
import { toReviewLedger } from '../session/ledger';
import type { FilingOutcome } from '../session/runFiling';
import { clearSession, getSession, saveSession, useSession } from '../session/store';
import { toIslandVM, type Regime, type ReviewLedgerVM } from '../session/vm';
import { loadStory } from './_manifest';
import type { SceneId, Story } from './_contract';
import { DocGuides } from './docGuides';
import { DownloadGuide } from './downloadGuide';
import { DropHero } from './dropHero';
import { Extraction } from './extraction';
import { ManualReview } from './manualReview';
import { Questions } from './questions';
import { RegimeCompare } from './regimeCompare';
import { Review } from './review';

/** Answers arriving in a burst (keystrokes) compile once, after the typing stops. */
const RERUN_DELAY_MS = 300;

const STOP_KEYS: Record<SceneId, CopyKey> = {
  resume: 'scene.resume',
  dropHero: 'scene.dropHero',
  facts: 'scene.facts',
  documents: 'scene.documents',
  docGuides: 'scene.docGuides',
  extraction: 'scene.extraction',
  review: 'scene.review',
  questions: 'scene.questions',
  regimeCompare: 'scene.regimeCompare',
  downloadGuide: 'scene.downloadGuide',
  manualReview: 'scene.manualReview',
};

/** Scenes with no forward action of their own: the spine supplies one. */
const FORWARD: Partial<Record<SceneId, SceneId>> = {
  extraction: 'review',
  review: 'regimeCompare',
};

export interface RunFiling {
  (
    files: Array<{ name: string; bytes: ArrayBuffer }>,
    inputs?: object,
    deps?: object,
  ): Promise<FilingOutcome>;
}

/**
 * The real runner drags xlsx and pdf.js in with it, and neither is needed to paint the first
 * screen — so it is fetched the moment a door is actually used, not on load.
 */
async function lazyRun(...args: Parameters<RunFiling>): ReturnType<RunFiling> {
  const { runFiling } = await import('../session/runFiling');
  return runFiling(...args);
}

export interface RunnerProps {
  /** Injected in tests; the app uses the real filing runner. */
  run?: RunFiling;
  story?: Story;
}

export function Runner({ run = lazyRun, story = loadStory() }: RunnerProps) {
  const session = useSession();
  const { reduced } = useMotionPrefs();
  const [scene, setScene] = useState<SceneId>('dropHero');
  const [lost, setLost] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const booted = useRef(false);
  const spine = useRef<HTMLDivElement>(null);

  const door = session.door;

  // A reload is not a resume: without persisted fragments the stored result is not served.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    if (getSession().fragments === null) {
      setScene('dropHero');
      setLost(getSession().result !== null);
    }
  }, []);

  const regime: Regime = session.chosenRegime ?? session.result?.recommended.regime ?? 'new';

  const ledger = useMemo(() => {
    if (!session.result) return { chapters: [] as ReviewLedgerVM[], error: null as string | null };
    try {
      return { chapters: toReviewLedger(session.result, regime), error: null };
    } catch (error) {
      return { chapters: [] as ReviewLedgerVM[], error: (error as Error).message };
    }
  }, [session.result, regime]);

  async function apply(outcome: FilingOutcome) {
    if (outcome.status === 'committed') {
      await saveSession({ result: outcome.result, warnings: outcome.warnings });
      setScene('review');
      return;
    }
    if (outcome.status === 'error') {
      await saveSession({ warnings: outcome.warnings });
      setReasons(outcome.reasons);
      setScene('manualReview');
    }
  }

  async function compileAnswers() {
    const answers = getSession().answers as ManualAnswers;
    await apply(await run([], buildManualInputs(answers)));
  }

  const answersKey = JSON.stringify(session.answers);
  useEffect(() => {
    if (scene !== 'questions' || door !== 'empty') return;
    const answers = getSession().answers as ManualAnswers;
    // A half-typed form can only refuse; the compile waits until the required facts are in.
    if (!readyToCompile(answers)) return;
    const handle = setTimeout(() => void compileAnswers(), RERUN_DELAY_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answersKey, scene, door]);

  const view: SceneId = ledger.error === null ? scene : 'manualReview';

  // A new scene starts at its own top: the questions form is long, so a compile would
  // otherwise land in the middle of the ledger.
  useEffect(() => {
    spine.current?.scrollIntoView?.({ block: 'start' });
  }, [view]);

  const shownReasons = ledger.error === null ? reasons : [ledger.error];
  const form = session.result?.forms[regime].form ?? 'ITR-1';
  const stops = (door === null ? [] : story.scenes.filter((entry) => entry.doors.includes(door))).map(
    (entry) => ({ id: entry.id, labelKey: STOP_KEYS[entry.id] }),
  );
  const forward = FORWARD[view];
  const canAdvance = forward !== undefined && stops.some((stop) => stop.id === forward);

  async function restart() {
    await clearSession();
    setLost(false);
    setReasons([]);
    setScene('dropHero');
  }

  return (
    <div className="spine" data-view={view} ref={spine}>
      <header className="spine__chrome">
        <div className="spine__topbar">
          <span className="spine__name">{copy('app.name')}</span>
          {session.result ? (
            <DynamicIsland regime={regime} taxPaise={toIslandVM(session.result, regime).taxPaise} />
          ) : null}
          <ThemeToggle />
        </div>
        {stops.length === 0 ? null : <JourneyLine stops={stops} current={view} />}
      </header>

      {lost ? (
        <p className="spine__lost" data-lost="yes">
          {copy('runner.lost')}
        </p>
      ) : null}

      <main className="spine__scene">
        <motion.div
          className="spine__stage"
          key={view}
          data-stage={reduced ? 'static' : 'enter'}
          {...(reduced ? {} : { variants: chapterTransition, initial: 'hidden', animate: 'visible' })}
        >
          {view === 'dropHero' ? (
            <DropHero
              run={(files) => run(files)}
              onNext={() => setScene(getSession().door === 'empty' ? 'questions' : 'extraction')}
            />
          ) : null}

          {view === 'docGuides' ? (
            <DocGuides guide="prefill" onBack={() => setScene('dropHero')} />
          ) : null}

          {view === 'extraction' ? <Extraction onGuides={() => setScene('docGuides')} /> : null}

          {view === 'review' ? (
            <Review form={form} chapters={ledger.chapters} onEdit={() => setScene('questions')} />
          ) : null}

          {view === 'questions' ? <Questions onCompile={() => void compileAnswers()} /> : null}

          {view === 'regimeCompare' ? (
            <RegimeCompare onNext={() => setScene('downloadGuide')} />
          ) : null}

          {view === 'downloadGuide' ? <DownloadGuide /> : null}

          {view === 'manualReview' ? (
            <ManualReview
              reasons={shownReasons}
              onBack={() => setScene('questions')}
              onRestart={() => void restart()}
            />
          ) : null}
        </motion.div>
      </main>

      {canAdvance ? (
        <footer className="spine__forward">
          <button type="button" className="spine__continue" onClick={() => setScene(forward)}>
            {copy('runner.continue')}
          </button>
        </footer>
      ) : null}
    </div>
  );
}
