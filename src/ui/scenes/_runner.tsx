import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppHeader } from '../components/AppHeader';
import { ContextRail } from '../components/ContextRail';
import { Icon } from '../components/Icon';
import { LedgerPanel } from '../components/LedgerPanel';
import { useMotionPrefs } from '../motion/reduced';
import { chapterTransition } from '../motion/variants';
import {
  bankRowsFromFlat,
  buildManualInputs,
  challanRowsFromFlat,
  clearCurrentYearTenIea,
  otherRowsFromFlat,
  remapHouseReferences,
  salaryRowsFromFlat,
  syncHouseInterestTotals,
  trimHouseRows,
  type ManualAnswers,
  type SalaryRowAnswer,
} from '../session/answers';
import { sectionIssues } from '../session/checks';
import { copy } from '../session/copy';
import type { CopyKey } from '../session/copy.types';
import { toReviewLedger, toReviewSummary } from '../session/ledger';
import { addedDocuments, nextDocument, readDocument, withoutSeededPapers } from '../session/documents';
import { commitSlot } from '../session/docWorkspace';
import type { DocumentRead } from '../session/documents';
import { likelyForm } from '../session/form';
import { ifscRevision, lookupIfsc, subscribeIfsc, validIfsc } from '../session/ifsc';
import {
  seedFrom26as,
  seedFromAis,
  seedFromBankInterest,
  seedFromBroker,
  seedFromDeductions,
  seedFromForm12bb,
  seedFromForm16,
  seedFromPrefill,
} from '../session/seed';
import { markDeferred, markSkipped } from '../session/record';
import {
  fixClassification,
  journeyData,
  journeyPlan,
  partProgress,
  removeSectionAnswers,
  sectionHasAnswers,
  sectionPlan,
  sectionStates,
  withoutPausedSections,
  type JourneyPointId,
  type JourneySection,
} from '../session/journey';
import { loadSection, type SectionId } from '../session/sections';
import type {
  AisSlot,
  BankInterestSlot,
  BrokerSlot,
  DeductionsSlot,
  DocumentKind,
  DocumentSlots,
  FilingFacts,
  Form12bbSlot,
  Form16Slot,
  PrefillSlot,
  Statement26asSlot,
} from '../session/record';
import type { FilingOutcome, FilingFile } from '../session/runFiling';
import {
  clearSession,
  getSession,
  loadSession,
  saveSession,
  saveStatus,
  useSession,
  type SessionState,
} from '../session/store';
import { toIslandVM, type Regime, type ReviewLedgerVM } from '../session/vm';
import { AboutYou, type AboutView } from '../components/AboutYou';
import { loadStory } from './_manifest';
import type { SceneId, Story } from './_contract';
import { DocGuides } from './docGuides';
import { DownloadGuide } from './downloadGuide';
import { DropHero } from './dropHero';
import { Documents } from './documents';
import { Extraction } from './extraction';
import { BOTH_INCOME_STOP, factsStop } from '../session/facts';
import { Facts, factsProgress } from './facts';
import { proposalFor } from './facts/contract';
import { FixThese } from './fixThese';
import { ManualReview } from './manualReview';
import { RegimeCompare } from './regimeCompare';
import { Resume, summarise } from './resume';
import { Review } from './review';
import { Section, detailsAreComplete, detailsCardProgress } from './section';
import { SectionMenu } from './section/SectionMenu';
import { Start } from './start';

/**
 * Read one file and commit it with the answers it carries.
 *
 * The paper and its figures are stored in one write. Saving the figures first and the paper on
 * Continue used to leave answers whose source named a paper that was never stored.
 */
async function readAndSeed(
  kind: DocumentKind,
  file: FilingFile,
  session: SessionState,
): Promise<DocumentRead> {
  const receipt = await readDocument(kind, file);
  if (!receipt.ok) return receipt;
  try {
    const commit = commitSlot(session, kind, receipt.slot);
    await saveSession(commit);
    return {
      ...receipt,
      seeded: commit.seeded,
      warnings: [...receipt.warnings, ...commit.warnings],
    };
  } catch (error) {
    return {
      ok: false as const,
      code: 'seed_refused',
      reasons: [(error as Error).message],
    };
  }
}

const PAPER_FOR_SECTION: Partial<Record<SectionId, DocumentKind>> = {
  salary: 'form16',
  house: 'form12bb',
  other: 'ais',
  shares: 'broker',
  savings: 'deductions',
  paid: '26as',
};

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
  fixThese: 'scene.fixThese',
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
const NEEDS_RESULT: readonly SceneId[] = ['review', 'regimeCompare', 'fixThese', 'downloadGuide'];

/** The data-entry sections an About-you answer opens: each must be filled before the build. */
const BUILD_SECTIONS: readonly SectionId[] = ['salary', 'house', 'business', 'shares', 'losses'];

const EMPTY_FACTS: FilingFacts = {
  business: false,
  professional: false,
  salary: false,
  house: 0,
  shares: false,
  carriedLoss: false,
  stops: [],
};

/** Both income heads at once: the derived refusal that closes the About-you Continue. */
function bothIncomeStopped(facts: FilingFacts | null): boolean {
  if (facts === null) return false;
  const stop = factsStop(facts);
  return stop !== null && stop.stop === BOTH_INCOME_STOP;
}

function SaveStatus({ session }: { session: SessionState }) {
  const status = saveStatus(session);
  const key: CopyKey =
    status === 'saving'
      ? 'shell.save.saving'
      : status === 'memory'
        ? 'shell.save.memory'
        : status === 'saved'
          ? 'shell.save.saved'
          : 'shell.save.stored';
  const label = copy(key);
  return (
    <span className="spine__save" data-save={status} role="status" title={label}>
      <Icon name={status === 'saved' || status === 'stored' ? 'check' : 'save'} />
      <span className="spine__save-text">{label}</span>
    </span>
  );
}

function MobileSteps({
  plan,
  current,
  onSelect,
  onLocked,
}: {
  plan: ReturnType<typeof journeyPlan>;
  current: JourneyPointId | null;
  onSelect: (id: JourneyPointId) => void;
  onLocked: (id: JourneyPointId) => void;
}) {
  const steps = useRef<HTMLDetailsElement>(null);
  const index = Math.max(
    plan.points.findIndex((point) => point.id === current),
    0,
  );
  // A chosen step closes the list first, so it cannot cover the screen it opens.
  const choose = (act: () => void): void => {
    if (steps.current !== null) steps.current.open = false;
    act();
  };
  return (
    <details className="spine__steps" ref={steps}>
      <summary>{copy('shell.steps', { step: index + 1, total: plan.points.length })}</summary>
      <ol className="spine__steps-list" aria-label={copy('runner.journey')}>
        {plan.points.map((point) => {
          const progress = partProgress(point);
          const showCount =
            progress !== undefined &&
            progress.open > 1 &&
            point.state !== 'done' &&
            (point.state === 'active' || progress.done > 0);
          const label = (
            <>
              {point.state === 'done' ? (
                <span className="spine__steps-tick" aria-hidden="true">
                  ✓{' '}
                </span>
              ) : null}
              {copy(point.labelKey)}
              {showCount ? (
                <span className="spine__steps-count" aria-hidden="true">
                  {progress.done}/{progress.open}
                </span>
              ) : null}
            </>
          );
          return (
            <li className="spine__steps-point" key={point.id} data-state={point.state}>
              {point.state === 'locked' ? (
                <button type="button" onClick={() => choose(() => onLocked(point.id))}>
                  {label}
                </button>
              ) : point.state === 'todo' ? (
                <span>{label}</span>
              ) : (
                <button type="button" onClick={() => choose(() => onSelect(point.id))}>
                  {label}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

// The walk order lives with the journey map now. Re-export it so the runner tests keep their import.
export { sectionPlan };

/**
 * The first screen of the chosen branch: the one question, the facts, then the papers loop or the
 * manual sections. Used for a fresh mount with no saved screen and for a record saved on a screen
 * the two flows no longer open.
 */
function firstScreen(session: SessionState): SceneId {
  if (session.door === null) return 'start';
  if (session.facts === null) return 'facts';
  if (session.door === 'papers') return nextDocument(session) === null ? 'facts' : 'documents';
  return 'section';
}

function sessionDetailsComplete(session: SessionState): boolean {
  return detailsAreComplete(
    { ...(session.answers as ManualAnswers), bankRows: bankRowsFromFlat(session.answers as ManualAnswers) },
    likelyForm(session.facts, session.documents, session.answers as ManualAnswers),
    true,
  );
}

/**
 * The screen to actually open, once the person has chosen to continue. A screen that needs a result
 * falls back to the sections when the record holds none: showing an empty ledger would be a claim
 * about a return that was never built. The old one-page form is the sections now; a record saved on
 * it still holds its answers, so it opens there.
 */
export function nextAfterRestore(screen: SceneId, session: SessionState): SceneId {
  if (session.facts !== null && factsStop(session.facts) !== null) {
    if (screen === 'review' || screen === 'regimeCompare' || screen === 'fixThese' || screen === 'downloadGuide') {
      return 'facts';
    }
  }
  if (screen === 'questions') return 'section';
  if (screen === 'fixThese' && session.result !== null && session.chosenRegime === null) {
    return 'regimeCompare';
  }
  if (screen === 'downloadGuide' && session.result !== null && session.chosenRegime !== null) {
    const fix = fixClassification(session.result, session.chosenRegime);
    if (
      fix.mustFix.length > 0 ||
      !fix.pleaseCheck.every((item) => session.acknowledgedWarnings.includes(item))
    ) {
      return 'fixThese';
    }
  }
  // The old drop and guide screens are not part of either flow now; a saved record opens at the
  // branch's first screen instead of a screen no button can reach.
  if (screen === 'dropHero' || screen === 'docGuides') return firstScreen(session);
  if (screen === 'extraction') return session.result === null ? firstScreen(session) : 'review';
  if (NEEDS_RESULT.includes(screen) && session.result === null) return 'section';
  // F9: the document loop with nothing left to ask for renders an empty stage with no way out.
  // Both entry paths — first paint and Continue — go through this function.
  if (screen === 'documents' && nextDocument(session) === null) return 'facts';
  return screen;
}

/**
 * Which screen a fresh mount opens on. Work left behind goes through the resume screen first, so the
 * person chooses; a document screen opens on its list: the file is gone, so a receipt would be a
 * claim about bytes that no longer exist (§5.5).
 */
export function openOn(session: SessionState): SceneId {
  // A stop is the end of the filing, not a recovered work screen. The facts page is its home.
  if (session.facts !== null && factsStop(session.facts) !== null) return 'facts';
  const saved = session.screen;
  // The record is stored as JSON in IndexedDB, so an older or hand-edited build can hand back a name
  // this build does not know. Rendering it would paint an empty stage with no way out.
  const known = saved !== null && Object.hasOwn(STOP_KEYS, saved);
  if (summarise(session) !== null && known) return 'resume';
  // Nobody has chosen a door yet, or the saved screen cannot be trusted: ask the one question.
  // A person who did choose a door keeps the branch they were in rather than being asked again.
  if (!known) return firstScreen(session);
  return nextAfterRestore(saved, session);
}

export function Runner({ run = lazyRun, story = loadStory() }: RunnerProps) {
  const session = useSession();
  useSyncExternalStore(subscribeIfsc, ifscRevision, ifscRevision);
  const { reduced } = useMotionPrefs();
  const [scene, setScene] = useState<SceneId>('start');
  const [aboutView, setAboutView] = useState<AboutView>('overview');
  const [questionProgress, setQuestionProgress] = useState(() =>
    factsProgress(session.facts, session.reaskIncome, session.factAnswers),
  );
  const [documentKind, setDocumentKind] = useState<DocumentKind | null>(null);
  const [fixField, setFixField] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [railNote, setRailNote] = useState<{ id: JourneyPointId; key: CopyKey } | null>(null);
  const [taxChange, setTaxChange] = useState<number | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const booted = useRef(false);
  const moved = useRef(false);
  const lastTax = useRef<number | null>(null);
  const factsBack = useRef<'income' | 'deductions' | null>(null);
  const spine = useRef<HTMLDivElement>(null);

  const door = session.door;

  // The record is read once, before the first paint of a scene. Without this call a reload always
  // starts at the beginning, which is the defect §5.5 exists to close.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void loadSession().then((loaded) => {
      // A reload empties the IFSC cache, so a stored bank code would read as incomplete until it
      // is checked again. This is the same local directory check the bank card makes; an unknown
      // code still leaves the row incomplete.
      for (const row of bankRowsFromFlat(loaded.answers as ManualAnswers)) {
        if (row.ifsc !== undefined && validIfsc(row.ifsc)) void lookupIfsc(row.ifsc);
      }
      // F15: if the person has already answered before the read resolves, the read must not drag
      // them back to whatever the stored record says. `go` records every move they make.
      if (!moved.current) {
        const loadedDetails = {
          ...(loaded.answers as ManualAnswers),
          bankRows: bankRowsFromFlat(loaded.answers as ManualAnswers),
        };
        if (
          detailsAreComplete(
            loadedDetails,
            likelyForm(loaded.facts, loaded.documents, loaded.answers as ManualAnswers),
            true,
          ) &&
          (!loaded.confirmed.savedSections.includes('details') ||
            loaded.confirmed.skipped.includes('details'))
        ) {
          void saveSession({
            confirmed: {
              ...loaded.confirmed,
              savedSections: [...new Set([...loaded.confirmed.savedSections, 'details'])],
              skipped: loaded.confirmed.skipped.filter((id) => id !== 'details'),
            },
          });
        }
        setQuestionProgress(factsProgress(loaded.facts, loaded.reaskIncome, loaded.factAnswers));
        setScene(openOn(loaded));
      }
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
    if (next !== 'documents') setDocumentKind(null);
    // A refused build leaves no result in the record. A screen that means nothing without
    // one returns to the refusal, where its reasons are still on the page.
    if (NEEDS_RESULT.includes(next) && getSession().result === null) next = 'manualReview';
    setScene(next);
    void saveSession({ screen: next });
  }

  /**
   * Opens the section screens at a chosen one. The index is published before the screen moves, and
   * both writes are queued in that order, so the section render never reads a stale index.
   */
  function openSections(index = 0): void {
    void saveSession({ sectionIndex: index }).then(() => go('section'));
  }

  function pointOf(id: SectionId): JourneyPointId {
    return journeyData.sections.find((section) => section.id === id)?.point ?? 'about';
  }

  function openSection(id: SectionId): void {
    const point = pointOf(id);
    const index = sectionPlan(getSession()).indexOf(id);
    void saveSession({
      screen: 'section',
      sectionId: id,
      sectionPoint: point === 'income' || point === 'deductions' ? point : null,
      sectionIndex: index < 0 ? 0 : index,
    }).then(() => go('section'));
  }

  function openAboutYou(
    back: 'income' | 'deductions' | null = null,
    view: AboutView = 'overview',
  ): void {
    factsBack.current = back;
    setAboutView(view);
    void saveSession({
      screen: 'section',
      sectionId: 'details',
      sectionPoint: null,
      sectionIndex: 0,
    }).then(() => go('section'));
  }

  function openFix(id: SectionId, field?: string): void {
    setFixField(field ?? null);
    openSection(id);
  }

  /** A paper value the person chose to use: write it on the answer path and clear the proposal. */
  function applyProposal(path: string, value: unknown): void {
    const now = getSession();
    const proposal = now.answerProposals.find((entry) => entry.path === path);
    if (proposal === undefined) return;
    const live = now.answers as ManualAnswers;
    const parts = path.split('.');
    let answers: ManualAnswers;
    if (parts[0] === 'salaryRows' && parts.length === 3) {
      const index = Number(parts[1]);
      const field = parts[2] as keyof SalaryRowAnswer;
      const rows = [...(live.salaryRows ?? [])];
      rows[index] = { ...(rows[index] ?? {}), [field]: value } as SalaryRowAnswer;
      answers = { ...live, salaryRows: rows };
    } else {
      answers = { ...live, [path]: value } as ManualAnswers;
    }
    void saveSession({
      answers: answers as Record<string, unknown>,
      answerSources: { ...now.answerSources, [path]: proposal.source },
      answerProposals: now.answerProposals.filter((entry) => entry.path !== path),
      result: null,
      stopReasons: [],
      confirmed: { ...now.confirmed, reviewed: false, downloaded: false },
    });
  }

  function dismissProposal(path: string): void {
    const now = getSession();
    void saveSession({
      answerProposals: now.answerProposals.filter((entry) => entry.path !== path),
    });
  }

  function openMenu(point: 'income' | 'deductions'): void {
    void saveSession({
      screen: 'section',
      sectionId: null,
      sectionPoint: point,
      sectionIndex: -1,
    }).then(() => go('section'));
  }

  function pauseSection(section: JourneySection, action: 'keep' | 'remove'): void {
    if (action === 'keep') return;
    setTaxChange(null);
    const now = getSession();
    void saveSession({
      answers: removeSectionAnswers(now.answers as ManualAnswers, section.id) as Record<
        string,
        unknown
      >,
      result: null,
      stopReasons: [],
      confirmed: {
        ...now.confirmed,
        reviewed: false,
        downloaded: false,
        savedSections: now.confirmed.savedSections.filter((id) => id !== section.id),
        skipped: now.confirmed.skipped.filter((id) => id !== section.id),
      },
    });
  }

  async function finishQuestions(): Promise<void> {
    const now = getSession();
    if (!now.confirmed.factsAnswered) return;
    const back = factsBack.current;
    factsBack.current = null;
    await saveSession({ confirmed: { ...now.confirmed, factsAnswered: true } });
    if (back !== null) openMenu(back);
    else setAboutView('overview');
  }

  async function saveDetails(): Promise<void> {
    const now = getSession();
    await saveSession({
      confirmed: {
        ...now.confirmed,
        savedSections: [...new Set([...now.confirmed.savedSections, 'details'])],
        skipped: now.confirmed.skipped.filter((entry) => entry !== 'details'),
      },
    });
    setAboutView('overview');
  }

  function exitAboutYou(): void {
    const back = factsBack.current;
    factsBack.current = null;
    if (back === null) go('start');
    else openMenu(back);
  }

  async function advanceAboutYou(): Promise<void> {
    const now = getSession();
    // Both heads is a refusal, not a question to move past: never open the sections from here.
    if (bothIncomeStopped(now.facts) || !questionsComplete || !sessionDetailsComplete(now)) return;
    const house = (now.facts ?? { house: 0 }).house;
    const answers = trimHouseRows(now.answers as ManualAnswers, house);
    await saveSession({
      answers: { ...answers, houseProperties: house },
      confirmed: {
        ...now.confirmed,
        factsAnswered: true,
        savedSections: [...new Set([...now.confirmed.savedSections, 'details'])],
        skipped: now.confirmed.skipped.filter((entry) => entry !== 'details'),
      },
    });
    openMenu('income');
  }

  async function advanceSection(id: SectionId): Promise<void> {
    const now = getSession();
    const spec = loadSection(id);
    const skip = spec.canBeEmpty && !sectionHasAnswers(now, id);
    const confirmed = {
      ...now.confirmed,
      savedSections: skip
        ? now.confirmed.savedSections.filter((entry) => entry !== id)
        : [...new Set([...now.confirmed.savedSections, id])],
      skipped: skip
        ? [...new Set([...now.confirmed.skipped, id])]
        : now.confirmed.skipped.filter((entry) => entry !== id),
    };
    await saveSession({ confirmed });

    const point = pointOf(id);
    const own = journeyPlan(getSession(), 'section', id).sections.filter(
      (section) => section.point === point,
    );
    const at = own.findIndex((section) => section.id === id);
    const next = own
      .slice(at + 1)
      .find((section) => section.state === 'open' || section.state === 'needsLook');
    if (next !== undefined) {
      openSection(next.id);
      return;
    }
    if (point === 'about') {
      openMenu('income');
      return;
    }
    if (point === 'income') {
      openMenu('deductions');
      return;
    }
    await compileAnswers();
  }

  function backSection(id: SectionId): void {
    const point = pointOf(id);
    if (point === 'about') {
      go('facts');
      return;
    }
    const own = journeyPlan(getSession(), 'section', id).sections.filter(
      (section) => section.point === point,
    );
    const at = own.findIndex((section) => section.id === id);
    const previous = own
      .slice(0, at)
      .reverse()
      .find(
        (section) =>
          section.state !== 'locked' &&
          section.state !== 'paused' &&
          section.state !== 'stopped',
      );
    if (previous !== undefined) {
      openSection(previous.id);
      return;
    }
    openMenu(point === 'income' ? 'income' : 'deductions');
  }

  function menuNext(point: 'income' | 'deductions'): void {
    const own = journeyPlan(getSession(), 'section', null, point).sections.filter(
      (section) => section.point === point,
    );
    const first = own.find(
      (section) => section.state === 'open' || section.state === 'needsLook',
    );
    if (first !== undefined) {
      openSection(first.id);
      return;
    }
    if (point === 'income') {
      openMenu('deductions');
      return;
    }
    void compileAnswers();
  }

  function menuBack(point: 'income' | 'deductions'): void {
    if (point === 'income') {
      openSection('details');
      return;
    }
    openMenu('income');
  }

  /** A visited rail point: the first screen that point owns, not an invented one. */
  function openPoint(id: JourneyPointId): void {
    setRailNote(null);
    if (id === 'start') {
      go(session.door === 'papers' && nextDocument(session) !== null ? 'documents' : 'start');
      return;
    }
    if (id === 'about') {
      openAboutYou();
      return;
    }
    if (id === 'income' || id === 'deductions') {
      openMenu(id);
      return;
    }
    if (id === 'tax') {
      go('review');
      return;
    }
    if (id === 'regime') {
      go('regimeCompare');
      return;
    }
    if (id === 'fix') {
      go('fixThese');
      return;
    }
    go('downloadGuide');
  }

  /** A locked point explains itself; it never opens a screen with nothing behind it. */
  function explainPoint(id: JourneyPointId): void {
    const point = railPlan.points.find((entry) => entry.id === id);
    setRailNote({ id, key: point?.reasonKey ?? 'shell.locked' });
  }

  /**
   * Kinds already answered in this pass. A double press in the same position would otherwise land
   * on the next document — which sits in exactly the same place on screen — and mark it absent
   * without the person having seen it.
   */
  const answeredDocument = useRef<Set<DocumentKind>>(new Set());

  const regime: Regime = session.chosenRegime ?? session.result?.recommended.regime ?? 'new';

  // Same guard as the ledger: a record saved before the totals were read back has
  // no `paid` block, and the rail must refuse loudly, never blank the app.
  const rail = useMemo(() => {
    if (!session.result) return { taxPaise: 0, error: null as string | null };
    try {
      return { taxPaise: toIslandVM(session.result, regime).taxPaise, error: null };
    } catch (error) {
      return { taxPaise: 0, error: (error as Error).message };
    }
  }, [session.result, regime]);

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
      // A fresh compile always carries the read-back totals; a record that does
      // not would already have been refused by the rail memo below.
      const nextTax = toIslandVM(outcome.result, regime).taxPaise;
      setTaxChange(lastTax.current === null ? null : nextTax - lastTax.current);
      lastTax.current = nextTax;
      await saveSession({ result: outcome.result, warnings: outcome.warnings });
      // The result is stored before the move: `go` queues its write behind this one, so a reload
      // between the two finds a result, never a review screen with nothing behind it.
      go('review');
      return;
    }
    if (outcome.status === 'error') {
      if (outcome.code === 'runner_failed') {
        console.error(outcome.reasons.join('\n'));
        setTaxChange(null);
        const failed = [copy('stuck.loadFailed')];
        await saveSession({ result: null, warnings: outcome.warnings, stopReasons: failed });
        setReasons(failed);
        setLoadFailed(true);
      } else {
        await saveSession({ warnings: outcome.warnings, stopReasons: outcome.reasons });
        setReasons(outcome.reasons);
        setLoadFailed(false);
      }
      go('manualReview');
    }
  }

  async function compileAnswers() {
    setLoadFailed(false);
    try {
      const live = getSession();
      // The stop is a refusal at the end of the flow, after the person has seen and filled the
      // details, income and deduction steps. `shownReasons` carries its sentence to the page.
      if (live.facts !== null && factsStop(live.facts) !== null) {
        go('manualReview');
        return;
      }
      const paused = sectionStates(live)
        .filter((section) => section.state === 'paused')
        .map((section) => section.id);
      const answers = withoutPausedSections(live.answers as ManualAnswers, paused);
      // A "yes" in About you is an answer, not a hint. A section it opened that was left empty is
      // refused here with the same words its own Continue shows. A skipped one can count as done.
      for (const section of sectionStates(live)) {
        if (!BUILD_SECTIONS.includes(section.id) || section.planIndex < 0) continue;
        if (
          section.state === 'locked'
          || section.state === 'paused'
          || section.state === 'stopped'
        ) {
          continue;
        }
        const issue = sectionIssues(section.id, answers, live.facts ?? undefined)[0];
        if (issue !== undefined) throw new Error(issue.message);
      }
      const manualInputs = buildManualInputs(answers, undefined, withoutSeededPapers(live.documents));
      let outcome: FilingOutcome;
      try {
        outcome = await run([], manualInputs);
      } catch (error) {
        // A module that failed to load is not a reason the person can act on. Keep the raw text
        // in the console and offer Reload, which is the only thing that can fetch it again.
        console.error(error);
        setTaxChange(null);
        const failed = [copy('stuck.loadFailed')];
        await saveSession({ result: null, stopReasons: failed });
        setReasons(failed);
        setLoadFailed(true);
        go('manualReview');
        return;
      }
      await apply(outcome);
    } catch (error) {
      // `buildManualInputs` refuses a row it cannot map — a share name the list does not have, a
      // donation with no address, a presumptive profit outside 44AD/44ADA. That is a reason the
      // person can act on, not a crash.
      setTaxChange(null);
      const reason = (error as Error).message;
      await saveSession({ result: null, stopReasons: [reason] });
      setReasons([reason]);
      go('manualReview');
    }
  }

  const view: SceneId = ledger.error === null ? scene : 'manualReview';
  const aboutOpen = view === 'facts' || (view === 'section' && session.sectionId === 'details');

  // A new scene starts at its own top, and so does the next section: the savings screen is long
  // enough that a Continue would otherwise land the next screen halfway down.
  useEffect(() => {
    spine.current?.scrollIntoView?.({ block: 'start' });
  }, [view, session.sectionIndex]);

  useEffect(() => {
    if (aboutOpen) {
      spine.current?.scrollIntoView?.({ block: 'start' });
    }
  }, [aboutView, aboutOpen]);

  const stopSentence = session.facts === null ? null : factsStop(session.facts);
  const shownReasons =
    ledger.error !== null
      ? [ledger.error]
      : stopSentence !== null
        ? [copy(stopSentence.key)]
        : reasons.length > 0
          ? reasons
          : (session.stopReasons ?? []);
  const form = session.result?.forms[regime].form ?? 'ITR-1';
  const factsPlan = journeyPlan(session, 'facts', null);
  const factsProposal = proposalFor(session.documents, session.facts ?? EMPTY_FACTS);
  const currentSectionId = session.sectionId ?? sectionPlan(session)[session.sectionIndex] ?? null;
  const ledgerSectionId = view === 'section' && session.sectionId !== null ? currentSectionId : null;
  const railPlan = journeyPlan(session, view, currentSectionId, session.sectionPoint ?? undefined);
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
    setLoadFailed(false);
    await clearSession();
  }

  /** What one section’s line should say about where its answers came from. */
  function answerSource(state: SessionState, id: SectionId): string {
    const fields = loadSection(id).fields.map((field) => String(field.id));
    const found = Object.entries(state.answerSources)
      .filter(([path]) => fields.some((name) => path === name || path.startsWith(`${name}.`)))
      .map(([, source]) => source);
    const kind = (['form16', 'prefill', 'broker', 'edited'] as const).find((entry) =>
      found.includes(entry),
    );
    return copy(
      kind === undefined ? 'review.source.manual' : (`review.source.${kind}` as CopyKey),
    );
  }

  /** What the resume screen has to show, or null when the record has nothing left. */
  const resume = summarise(session);
  const currentPoint = railPlan.points.find((point) => point.id === railPlan.current) ?? null;
  const pointLabel = copy(currentPoint?.labelKey ?? 'app.name');
  const chapterLabel = copy(
    journeyData.chapters.find((chapter) => chapter.id === currentPoint?.chapter)?.labelKey ??
      'app.name',
  );
  const sectionLabel = aboutOpen
    ? aboutView === 'overview'
      ? null
      : copy(aboutView === 'questions' ? 'about.group.questions' : 'about.group.details')
    : view === 'section' && currentSectionId !== null
      ? copy(loadSection(currentSectionId).titleKey)
      : null;
  const aboutSection = journeyPlan(session, 'section', 'details').sections.find(
    (section) => section.id === 'details',
  );
  const detailsValues = {
    ...(session.answers as ManualAnswers),
    bankRows: bankRowsFromFlat(session.answers as ManualAnswers),
  };
  const aboutForm = likelyForm(session.facts, session.documents, session.answers as ManualAnswers);
  const detailsProgress = detailsCardProgress(detailsValues, aboutForm, true);
  const questionsComplete =
    session.confirmed.factsAnswered &&
    questionProgress.answered === questionProgress.total &&
    questionProgress.unsure === 0 &&
    // The stored flag can lag behind a changed answer (a reload between two saves), so the
    // refusal is re-derived from the facts, never trusted from the record alone.
    !bothIncomeStopped(session.facts);
  const detailsComplete = detailsAreComplete(detailsValues, aboutForm, true);
  const questionsPanel = (
    <Facts
      facts={session.facts}
      sections={factsPlan.sections.filter(
        (section) => section.point === 'income' || section.point === 'deductions',
      )}
      proposals={factsProposal === null ? [] : [factsProposal]}
      embedded
      answeredFacts={session.factAnswers}
      reaskIncome={session.reaskIncome}
      onChange={(next, factAnswers) => {
        setTaxChange(null);
        const now = getSession();
        const answered = factAnswers ?? now.factAnswers;
        const splitDone = answered.includes('business') && answered.includes('professional');
        const answers = trimHouseRows(now.answers as ManualAnswers, next.house);
        void saveSession({
          facts: next,
          factAnswers: answered,
          answers: { ...answers, houseProperties: next.house },
          result: null,
          stopReasons: [],
          confirmed: { ...now.confirmed, reviewed: false, downloaded: false },
          ...(splitDone ? { reaskIncome: false } : {}),
        });
      }}
      onAnsweredChange={(fields) => {
        const now = getSession();
        void saveSession({ factAnswers: fields });
      }}
      onCompleteChange={(complete) => {
        const now = getSession();
        if (now.confirmed.factsAnswered === complete) return;
        void saveSession({
          confirmed: { ...now.confirmed, factsAnswered: complete },
          ...(complete ? { reaskIncome: false } : {}),
        });
      }}
      onProgressChange={setQuestionProgress}
      onPause={pauseSection}
      onNext={() => undefined}
    />
  );
  const detailsPanel = (
    <Section
      spec={loadSection('details')}
      titleKey="about.group.details"
      backLabel="about.back"
      continueLabel="about.details.save"
      values={detailsValues}
      checkIssues={() => sectionIssues('details', session.answers as ManualAnswers, session.facts ?? undefined)}
      status={
        <p className="about-details__status" data-complete={detailsProgress.done === detailsProgress.total ? 'yes' : 'no'}>
          {copy('about.details.progress', { done: detailsProgress.done, total: detailsProgress.total })}
        </p>
      }
      onChange={(id, value, path) => {
        setTaxChange(null);
        const now = getSession();
        const live = now.answers as ManualAnswers;
        const key = path ?? String(id);
        const nextValues = { ...detailsValues, [id]: value };
        const complete = detailsAreComplete(nextValues, aboutForm, true);
        const sources = { ...now.answerSources };
        if (sources[key] !== undefined) sources[key] = 'edited';
        void saveSession({
          answers: { ...live, [id]: value },
          answerSources: sources,
          answerProposals: now.answerProposals.filter((entry) => entry.path !== key),
          result: null,
          stopReasons: [],
          confirmed: {
            ...now.confirmed,
            reviewed: false,
            downloaded: false,
            savedSections: complete
              ? [...new Set([...now.confirmed.savedSections, 'details'])]
              : now.confirmed.savedSections.filter((entry) => entry !== 'details'),
            skipped: complete
              ? now.confirmed.skipped.filter((entry) => entry !== 'details')
              : now.confirmed.skipped,
          },
        });
      }}
      onNext={() => void saveDetails()}
      onBack={() => setAboutView('overview')}
      icon={aboutSection?.icon}
      whyKey={aboutSection?.whyKey}
      source={aboutSection?.source}
      form={aboutForm}
      bankRequired
      sources={session.answerSources}
      proposals={session.answerProposals}
      onUseProposal={applyProposal}
      onDismissProposal={dismissProposal}
      focusField={fixField ?? undefined}
    />
  );
  const aboutYou = (
    <AboutYou
      view={aboutView}
      onViewChange={setAboutView}
      questions={questionsPanel}
      details={detailsPanel}
      questionsComplete={questionsComplete}
      detailsComplete={detailsComplete}
      questionsAnswered={questionProgress.answered}
      questionsTotal={questionProgress.total}
      questionsUnsure={questionProgress.unsure}
      detailsDone={detailsProgress.done}
      detailsTotal={detailsProgress.total}
      stoppedHint={
        bothIncomeStopped(session.facts) && stopSentence !== null
          ? copy(stopSentence.key)
          : undefined
      }
      onQuestionsContinue={() => void finishQuestions()}
      onContinue={() => void advanceAboutYou()}
      onExit={exitAboutYou}
    />
  );
  return (
    <div
      className="spine"
      data-view={view}
      data-about={aboutOpen ? 'yes' : 'no'}
      ref={spine}
    >
      <header className="spine__chrome">
        <AppHeader
          saveState={saveStatus(session)}
          currentPoint={currentPoint?.id ?? null}
          pointLabel={pointLabel}
          chapterLabel={chapterLabel}
          sectionLabel={sectionLabel}
        />
        {view === 'resume' ? null : (
          <>
            <MobileSteps
              plan={railPlan}
              current={railPlan.current}
              onSelect={openPoint}
              onLocked={explainPoint}
            />
            {railNote === null ? null : (
              <p className="spine__rail-note" role="status">
                {copy(railNote.key)}
              </p>
            )}
          </>
        )}
      </header>

      {lost ? (
        <p className="spine__lost" data-lost="yes">
          {copy('runner.lost')}
        </p>
      ) : null}

      <main className="spine__scene">
        {view === 'resume' ? null : (
          <LedgerPanel
            points={railPlan.points.map((point) => {
              const progress = partProgress(point);
              return { ...point, ...(progress === undefined ? {} : { progress }) };
            })}
            chapters={journeyData.chapters}
            readiness={railPlan.readiness}
            current={railPlan.current ?? 'start'}
            onSelect={openPoint}
            onLocked={explainPoint}
            onSelectSection={openSection}
            currentSectionId={ledgerSectionId}
            aboutView={aboutView}
            onAboutView={(group) => {
              factsBack.current = null;
              setAboutView(group);
            }}
            questionsComplete={questionsComplete}
            detailsComplete={detailsComplete}
          />
        )}
        <motion.div
          className="spine__stage"
          key={view}
          data-stage={reduced ? 'static' : 'enter'}
          {...(reduced ? {} : { variants: chapterTransition, initial: 'hidden', animate: 'visible' })}
        >
          {view === 'resume' && resume !== null ? (
            <Resume
              saved={resume}
              readiness={railPlan.readiness}
              rows={railPlan.points.slice(0, 4).map((point) => ({
                labelKey: point.labelKey,
                state: point.state,
              }))}
              onContinue={() => go(nextAfterRestore(session.screen ?? firstScreen(session), session))}
              onStartNew={() => void restart()}
            />
          ) : null}

          {view === 'start' ? (
            <Start
              onPapers={() => {
                // The papers come first; the facts follow the last paper. The door is written before
                // the scene moves, so the journey line is built from a real record for that frame.
                void saveSession({ door: 'papers' }).then(() =>
                  go(nextDocument(getSession()) === null ? 'facts' : 'documents'),
                );
              }}
              onEmpty={() => {
                void saveSession({ door: 'empty' }).then(() => openAboutYou());
              }}
              added={addedDocuments(session.documents)}
              allowDirectUpload={session.facts !== null || Object.keys(session.answers).length > 0}
              onRead={() => {
                void saveSession({ door: 'papers' }).then(() => openAboutYou());
              }}
              onUpload={async (kind, file) =>
                // readAndSeed stores the paper and its figures together, in one write.
                readAndSeed(
                  kind,
                  { name: file.name, bytes: await file.arrayBuffer() },
                  getSession(),
                )
              }
            />
          ) : null}

          {view === 'facts' ? aboutYou : null}

          {view === 'documents' ? (() => {
            const kind = documentKind ?? nextDocument(session);
            if (kind === null) {
              // Nothing left to ask for: go and type the figures.
              return null;
            }
            return (
              <Documents
                kind={kind}
                read={(k, file) => readAndSeed(k, file, getSession())}
                onStored={(slot) => {
                  // The paper and its figures were stored together when the file was read, so this
                  // only clears a result the new paper has outdated.
                  void saveSession({
                    result: null,
                    stopReasons: [],
                    confirmed: { ...session.confirmed, reviewed: false, downloaded: false },
                  });
                }}
                onSkip={(how) => {
                  setDocumentKind(null);
                  // "I don't have this" is remembered for good; "not now" only for this pass and
                  // is dropped on reload. Judging this document again is in the person's hands.
                  if (answeredDocument.current.has(kind)) return;
                  answeredDocument.current.add(kind);
                  const next =
                    how === 'absent' ? markSkipped(session, kind) : markDeferred(session, kind);
                  void saveSession({ confirmed: next.confirmed }).then(() => {
                    if (nextDocument(next) === null) openAboutYou();
                    else go('documents');
                  });
                }}
                onDone={() => {
                  setDocumentKind(null);
                  if (nextDocument(getSession()) === null) openAboutYou();
                  else go('documents');
                }}
              />
            );
          })() : null}

          {view === 'dropHero' ? (
            <DropHero
              run={(files) => run(files)}
              onNext={() => {
                if (getSession().door === 'empty') openSections();
                else go('extraction');
              }}
            />
          ) : null}

          {view === 'docGuides' ? (
            <DocGuides guide="prefill" onBack={() => go(firstScreen(session))} />
          ) : null}

          {view === 'extraction' ? <Extraction onGuides={() => go('docGuides')} /> : null}

          {view === 'review' ? (
            <Review
              form={form}
              reasons={session.result?.forms[regime].reasons ?? []}
              chapters={ledger.chapters}
              paused={railPlan.sections
                .filter((section) => section.state === 'paused')
                .map((section) => ({ id: section.id, labelKey: section.titleKey }))}
              summaries={railPlan.sections
                .filter((section) => section.summary !== undefined)
                .map((section) => ({
                  id: section.id,
                  label: `${copy(section.titleKey)}: ${section.summary as string}`,
                  source: answerSource(session, section.id),
                  onEdit: (id) => openSection(id),
                }))}
              onOpenSection={(id) => openSection(id)}
              onBack={() => openMenu('deductions')}
              taxChangePaise={taxChange}
              summary={session.result === null ? undefined : toReviewSummary(session.result, regime, ledger.chapters)}
              onCompare={() => go('regimeCompare')}
              onEdit={() => openSections()}
            />
          ) : null}

          {view === 'section' ? (() => {
            const sectionId =
              session.sectionId ?? (session.sectionPoint === null ? 'details' : null);
            if (sectionId !== null) {
              if (sectionId === 'details') return aboutYou;
              const sectionPlanNow = journeyPlan(session, 'section', sectionId);
              const journeySection = sectionPlanNow.sections.find(
                (section) => section.id === sectionId,
              );
              const point = pointOf(sectionId);
              const own = sectionPlanNow.sections.filter((section) => section.point === point);
              const pointData = journeyData.points.find((entry) => entry.id === point);
              return (
                <Section
                  spec={loadSection(sectionId)}
                  checkIssues={() => sectionIssues(sectionId, session.answers as ManualAnswers, session.facts ?? undefined)}
                  focusField={fixField ?? undefined}
                  icon={journeySection?.icon}
                  whyKey={journeySection?.whyKey}
                  source={journeySection?.source}
                  form={likelyForm(session.facts, session.documents, session.answers as ManualAnswers)}
                  steps={
                    (point === 'income' || point === 'deductions') && pointData !== undefined
                      ? {
                          labelKey: pointData.labelKey,
                          items: own
                            .filter(
                              (section) =>
                                section.state !== 'locked' &&
                                section.state !== 'paused' &&
                                section.state !== 'stopped',
                            )
                            .map((section) => ({
                              id: section.id,
                              labelKey: section.titleKey,
                              state: section.state,
                              current: section.id === sectionId,
                            })),
                          onOpen: (id) => openSection(id),
                        }
                      : undefined
                  }
                  values={
                    sectionId === 'salary'
                      ? {
                          ...(session.answers as ManualAnswers),
                          salaryRows: salaryRowsFromFlat(session.answers as ManualAnswers),
                        }
                      : sectionId === 'paid'
                          ? {
                              ...(session.answers as ManualAnswers),
                              advanceRows: challanRowsFromFlat(session.answers as ManualAnswers, 'advance'),
                              selfAssessmentRows: challanRowsFromFlat(
                                session.answers as ManualAnswers,
                                'selfAssessment',
                              ),
                            }
                          : sectionId === 'other'
                            ? {
                                ...(session.answers as ManualAnswers),
                                otherRows: otherRowsFromFlat(session.answers as ManualAnswers),
                              }
                            : (session.answers as ManualAnswers)
                  }
                  sources={session.answerSources}
                  proposals={session.answerProposals}
                  onUseProposal={applyProposal}
                  onDismissProposal={dismissProposal}
                  onChange={(id, value, path) => {
                    setTaxChange(null);
                    const now = getSession();
                    const live = now.answers as ManualAnswers;
                    const key = path ?? String(id);
                    const sources = { ...now.answerSources };
                    if (sources[key] !== undefined) sources[key] = 'edited';
                    let answers = { ...live, [id]: value } as ManualAnswers;
                    if (id === 'houseLoans') answers = syncHouseInterestTotals(answers);
                    if (id === 'tenIea') answers = clearCurrentYearTenIea(answers);
                    if (sectionId === 'house' && Array.isArray(value)) {
                      answers = remapHouseReferences(live.house, value as ManualAnswers['house'], answers);
                    }
                    void saveSession({
                      answers: answers as Record<string, unknown>,
                      answerSources: sources,
                      answerProposals: now.answerProposals.filter((entry) => entry.path !== key),
                      result: null,
                      stopReasons: [],
                      confirmed: { ...now.confirmed, reviewed: false, downloaded: false },
                    });
                  }}
                  onNext={() => void advanceSection(sectionId)}
                  onBack={() => backSection(sectionId)}
                  onEditHouses={
                    sectionId === 'house'
                      ? () => openAboutYou('income', 'questions')
                      : undefined
                  }
                />
              );
            }

            const menuPoint = session.sectionPoint;
            if (menuPoint === null) return null;
            const own = journeyPlan(session, 'section', null, menuPoint).sections.filter(
              (section) => section.point === menuPoint,
            );
            return (
              <SectionMenu
                point={menuPoint}
                sections={own}
                onOpen={(section) => openSection(section.id)}
                onPause={pauseSection}
                onFacts={() => openAboutYou(menuPoint, 'questions')}
                onNext={() => menuNext(menuPoint)}
                onBack={() => menuBack(menuPoint)}
                onUpload={(section) => {
                  const kind = PAPER_FOR_SECTION[section.id];
                  if (kind === undefined) return;
                  setDocumentKind(kind);
                  go('documents');
                }}
              />
            );
          })() : null}

          {view === 'regimeCompare' ? (
            <RegimeCompare onNext={() => go('fixThese')} onBack={() => go('review')} />
          ) : null}

          {view === 'fixThese' && session.result !== null && session.chosenRegime !== null
            ? (() => {
                const fix = fixClassification(session.result, session.chosenRegime);
                return (
                  <FixThese
                    mustFix={fix.mustFix}
                    pleaseCheck={fix.pleaseCheck}
                    acknowledged={session.acknowledgedWarnings}
                    onAcknowledge={(item) =>
                      void saveSession({
                        acknowledgedWarnings: [...new Set([...session.acknowledgedWarnings, item])],
                      })
                    }
                    onNext={() => go('downloadGuide')}
                    onBack={() => go('regimeCompare')}
                    onFix={openFix}
                    onOpenDetails={() => openSection('details')}
                  />
                );
              })()
            : null}

          {view === 'downloadGuide' ? (
            <DownloadGuide onBack={() => go('fixThese')} onDeleted={() => setScene('start')} />
          ) : null}

          {view === 'manualReview' ? (
            <ManualReview
              reasons={shownReasons}
              onBack={() => {
                // Leaving the refusal drops its saved reasons, so a later visit cannot show them stale.
                void saveSession({ stopReasons: [] });
                go(
                  session.facts !== null && factsStop(session.facts) !== null ? 'facts' : 'section',
                );
              }}
              onRestart={() => void restart()}
              onReload={loadFailed ? () => window.location.reload() : undefined}
            />
          ) : null}
        </motion.div>
        {session.result ? (
          <ContextRail
            regime={regime}
            taxPaise={rail.taxPaise}
            regimeLabel={copy(regime === 'old' ? 'island.regime.old' : 'island.regime.new')}
            onSwap={() => go('regimeCompare')}
          />
        ) : null}
      </main>

      {canAdvance ? (
        <footer className="spine__forward">
          <button
            type="button"
            className="spine__continue"
            onClick={() => {
              setSavedNotice(true);
              go(forward);
            }}
          >
            <Icon name="check" />
            {copy('runner.continue')}
          </button>
          {savedNotice ? (
            <p className="spine__toast" role="status">
              <Icon name="save" />
              {copy('shell.save.confirm')}
            </p>
          ) : null}
        </footer>
      ) : null}
    </div>
  );
}
