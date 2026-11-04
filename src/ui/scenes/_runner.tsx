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
import { nextDocument, readDocument } from '../session/documents';
import { markDeferred, markSkipped } from '../session/record';
import { loadSection } from '../session/sections';
import type { BrokerSlot, DocumentKind, Form16Slot, PrefillSlot } from '../session/record';
import type { FilingOutcome } from '../session/runFiling';
import {
  clearSession,
  getSession,
  loadSession,
  saveSession,
  useSession,
  type SessionState,
} from '../session/store';
import { toIslandVM, type Regime, type ReviewLedgerVM } from '../session/vm';
import { loadStory } from './_manifest';
import type { SceneId, Story } from './_contract';
import { DocGuides } from './docGuides';
import { DownloadGuide } from './downloadGuide';
import { DropHero } from './dropHero';
import { Documents } from './documents';
import { Extraction } from './extraction';
import { Facts } from './facts';
import { ManualReview } from './manualReview';
import { Questions } from './questions';
import { RegimeCompare } from './regimeCompare';
import { Resume, summarise } from './resume';
import { Review } from './review';
import { Section } from './section';
import { Start } from './start';

/** Answers arriving in a burst (keystrokes) compile once, after the typing stops. */
const RERUN_DELAY_MS = 300;

const STOP_KEYS: Record<SceneId, CopyKey> = {
  start: 'scene.start',
  resume: 'scene.resume',
  facts: 'scene.facts',
  dropHero: 'scene.dropHero',
  documents: 'scene.documents',
  docGuides: 'scene.docGuides',
  extraction: 'scene.extraction',
  review: 'scene.review',
  questions: 'scene.questions',
  regimeCompare: 'scene.regimeCompare',
  downloadGuide: 'scene.downloadGuide',
  manualReview: 'scene.manualReview',
  section: 'scene.section',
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

/** Screens that mean nothing without a compiled return behind them. */
const NEEDS_RESULT: readonly SceneId[] = ['review', 'regimeCompare', 'downloadGuide'];

/**
 * The screen to actually open, once the person has chosen to continue. A screen that needs a result
 * falls back to the sections when the record holds none: showing an empty ledger would be a claim
 * about a return that was never built.
 */
export function nextAfterRestore(screen: SceneId, session: SessionState): SceneId {
  if (NEEDS_RESULT.includes(screen) && session.result === null) return 'questions';
  // F9: the document loop with nothing left to ask for renders an empty stage with no way out.
  // Both entry paths — first paint and Continue — go through this function.
  if (screen === 'documents' && nextDocument(session) === null) return 'questions';
  return screen;
}

/**
 * Which screen a fresh mount opens on. Work left behind goes through the resume screen first, so the
 * person chooses; a document screen opens on its list: the file is gone, so a receipt would be a
 * claim about bytes that no longer exist (§5.5).
 */
export function openOn(session: SessionState): SceneId {
  const saved = session.screen;
  // The record is stored as JSON in IndexedDB, so an older or hand-edited build can hand back a name
  // this build does not know. Rendering it would paint an empty stage with no way out.
  const known = saved !== null && Object.hasOwn(STOP_KEYS, saved);
  if (summarise(session) !== null && known) return 'resume';
  // Nobody has chosen a door yet, or the saved screen cannot be trusted: ask the one question.
  // A person who did choose a door keeps the branch they were in rather than being asked again.
  if (!known) return session.door === null ? 'start' : 'dropHero';
  return nextAfterRestore(saved, session);
}

export function Runner({ run = lazyRun, story = loadStory() }: RunnerProps) {
  const session = useSession();
  const { reduced } = useMotionPrefs();
  const [scene, setScene] = useState<SceneId>('start');
  const [lost, setLost] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const booted = useRef(false);
  const moved = useRef(false);
  const spine = useRef<HTMLDivElement>(null);

  const door = session.door;

  // The record is read once, before the first paint of a scene. Without this call a reload always
  // starts at the beginning, which is the defect §5.5 exists to close.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void loadSession().then((loaded) => {
      // F15: if the person has already answered before the read resolves, the read must not drag
      // them back to whatever the stored record says. `go` records every move they make.
      if (!moved.current) setScene(openOn(loaded));
      // §5.5's one exception: a result is stored but nothing behind it is, so it cannot be rebuilt
      // and the papers have to be asked for again. A manual return keeps its answers and a document
      // return keeps its slots, so neither reaches this line. `fragments` is not the test: nothing in
      // the app ever writes it, and testing it told every returning person their work was lost.
      setLost(
        loaded.result !== null &&
          Object.keys(loaded.answers).length === 0 &&
          Object.keys(loaded.documents).length === 0,
      );
    });
  }, []);

  /**
   * Every move is written down, so a reload returns to the same screen. Restart deliberately uses
   * `setScene`, because it erases the record and must not write a screen back into it.
   */
  function go(next: SceneId): void {
    moved.current = true;
    setScene(next);
    void saveSession({ screen: next });
  }

  /**
   * Kinds already answered in this pass. A double press in the same position would otherwise land
   * on the next document — which sits in exactly the same place on screen — and mark it absent
   * without the person having seen it.
   */
  const answeredDocument = useRef<Set<DocumentKind>>(new Set());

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
      // The result is stored before the move: `go` queues its write behind this one, so a reload
      // between the two finds a result, never a review screen with nothing behind it.
      go('review');
      return;
    }
    if (outcome.status === 'error') {
      await saveSession({ warnings: outcome.warnings });
      setReasons(outcome.reasons);
      go('manualReview');
    }
  }

  async function compileAnswers() {
    const answers = getSession().answers as ManualAnswers;
    await apply(await run([], buildManualInputs(answers, undefined, session.documents)));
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
    // The screen moves first. `clearSession` empties the record and only then awaits the write, so a
    // render can land between the two; leaving the resume screen up over an empty record would read
    // `null` as a summary. The record is erased either way, and this order also stops a reload in
    // that gap from finding a cleared record beside a resume screen.
    setScene('start');
    setLost(false);
    setReasons([]);
    await clearSession();
  }

  /** What the resume screen has to show, or null when the record has nothing left. */
  const resume = summarise(session);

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
        {stops.length === 0 || !stops.some((stop) => stop.id === view) ? null : (
          <JourneyLine stops={stops} current={view} />
        )}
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
          {view === 'resume' && resume !== null ? (
            <Resume
              saved={resume}
              onContinue={() => go(nextAfterRestore(session.screen ?? 'dropHero', session))}
              onStartNew={() => void restart()}
            />
          ) : null}

          {view === 'start' ? (
            <Start
              onPapers={() => {
                // The door is written before the scene moves: the journey line is built from it and
                // would otherwise be empty for one frame. Both answers go through the facts, because
                // a Form 16 does not say whether you have business income or how many homes you own.
                void saveSession({ door: 'papers' }).then(() => go('facts'));
              }}
              onEmpty={() => {
                void saveSession({ door: 'empty' }).then(() => go('facts'));
              }}
            />
          ) : null}

          {view === 'facts' ? (
            <Facts
              facts={session.facts}
              onChange={(next) => void saveSession({ facts: next })}
              onNext={() => {
                // One number, one source: `hpCount` is read from `answers.houseProperties`, so the
                // count asked here is written into the answers rather than kept as a second answer.
                const house = (session.facts ?? { house: 0 }).house;
                void saveSession({
                  answers: { ...session.answers, houseProperties: house },
                }).then(() => go(session.door === 'papers' ? 'dropHero' : 'questions'));
              }}
            />
          ) : null}

          {view === 'documents' ? (() => {
            const kind = nextDocument(session);
            if (kind === null) {
              // Nothing left to ask for: go and type the figures.
              return null;
            }
            return (
              <Documents
                kind={kind}
                read={(k, file) => readDocument(k, file)}
                onStored={(slot) => {
                  // Form 16 and broker files accumulate (several employers, several brokers). A
                  // prefill is one file, so it replaces rather than grows: an array there would be
                  // stored under a type that says it is a single object. The switch matters: when
                  // batch 2 adds a new kind, it must not fall through into the broker slot.
                  let documents;
                  switch (kind) {
                    case 'prefill':
                      documents = { ...session.documents, prefill: slot as PrefillSlot };
                      break;
                    case 'form16':
                      documents = {
                        ...session.documents,
                        form16: [...(session.documents.form16 ?? []), slot as Form16Slot],
                      };
                      break;
                    case 'broker':
                      documents = {
                        ...session.documents,
                        broker: [...(session.documents.broker ?? []), slot as BrokerSlot],
                      };
                      break;
                    default: {
                      const unreachable: never = kind;
                      throw new Error(`unknown document kind ${String(unreachable)}`);
                    }
                  }
                  void saveSession({ documents });
                }}
                onSkip={(how) => {
                  // "I don't have this" is remembered for good; "not now" only for this pass and
                  // is dropped on reload. Judging this document again is in the person's hands.
                  if (answeredDocument.current.has(kind)) return;
                  answeredDocument.current.add(kind);
                  const next =
                    how === 'absent' ? markSkipped(session, kind) : markDeferred(session, kind);
                  void saveSession({ confirmed: next.confirmed }).then(() => {
                    go(nextDocument(next) === null ? 'questions' : 'documents');
                  });
                }}
                onDone={() => go(nextDocument(getSession()) === null ? 'questions' : 'documents')}
              />
            );
          })() : null}

          {view === 'dropHero' ? (
            <DropHero
              run={(files) => run(files)}
              onNext={() => go(getSession().door === 'empty' ? 'questions' : 'extraction')}
            />
          ) : null}

          {view === 'docGuides' ? (
            <DocGuides guide="prefill" onBack={() => go('dropHero')} />
          ) : null}

          {view === 'extraction' ? <Extraction onGuides={() => go('docGuides')} /> : null}

          {view === 'review' ? (
            <Review
              form={form}
              reasons={session.result?.forms[regime].reasons ?? []}
              chapters={ledger.chapters}
              onEdit={() => go('questions')}
            />
          ) : null}

          {view === 'questions' ? <Questions onCompile={() => void compileAnswers()} /> : null}

          {view === 'section' ? (
            <Section
              spec={loadSection('details')}
              values={session.answers as ManualAnswers}
              onChange={(id, value) => {
                const live = getSession().answers as ManualAnswers;
                void saveSession({ answers: { ...live, [id]: value } });
              }}
              onNext={() => go('questions')}
            />
          ) : null}

          {view === 'regimeCompare' ? <RegimeCompare onNext={() => go('downloadGuide')} /> : null}

          {view === 'downloadGuide' ? <DownloadGuide /> : null}

          {view === 'manualReview' ? (
            <ManualReview
              reasons={shownReasons}
              onBack={() => go('questions')}
              onRestart={() => void restart()}
            />
          ) : null}
        </motion.div>
      </main>

      {canAdvance ? (
        <footer className="spine__forward">
          <button type="button" className="spine__continue" onClick={() => go(forward)}>
            {copy('runner.continue')}
          </button>
        </footer>
      ) : null}
    </div>
  );
}
