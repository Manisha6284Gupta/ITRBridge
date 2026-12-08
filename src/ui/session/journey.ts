import journeyJson from '../../../data/ui/journey.en.json';
import type { PipelineResult, RegimeSide } from '../../core/orchestrator';
import type { SceneId } from '../scenes/_contract';
import { bankRowsFromFlat, challanRowsFromFlat, salaryRowsFromFlat, type ManualAnswers } from './answers';
import { copy } from './copy';
import type { CopyKey } from './copy.types';
import { nextDocument } from './documents';
import { BOTH_INCOME_STOP, factsStop } from './facts';
import { ifscReady, validIfsc } from './ifsc';
import { loadSection, SECTION_IDS, type SectionField, type SectionId } from './sections';
import { sectionSummary } from './summaries';
import type { SessionState } from './store';

export type JourneyPointId =
  | 'start'
  | 'about'
  | 'income'
  | 'deductions'
  | 'tax'
  | 'regime'
  | 'fix'
  | 'file';

export type JourneyChapterId = 'you' | 'income' | 'deductions' | 'summary';

export type JourneySectionState =
  | 'open'
  | 'done'
  | 'locked'
  | 'paused'
  | 'needsLook'
  | 'stopped';

export type JourneyPointState = 'done' | 'active' | 'locked' | 'todo';

export interface JourneySectionData {
  id: SectionId;
  point: JourneyPointId;
  icon: string;
  order: number;
  whyKey: CopyKey;
  sourcePrefixes: string[];
}

export interface JourneyPointData {
  id: JourneyPointId;
  chapter: JourneyChapterId;
  labelKey: CopyKey;
  icon: string;
  scenes: string[];
}

export interface JourneyData {
  chapters: Array<{ id: JourneyChapterId; labelKey: CopyKey }>;
  points: JourneyPointData[];
  sections: JourneySectionData[];
}

export interface JourneySection {
  id: SectionId;
  titleKey: CopyKey;
  whyKey: CopyKey;
  point: JourneyPointId;
  icon: string;
  order: number;
  planIndex: number;
  state: JourneySectionState;
  /** One plain line of what the person already answered, when there is something to say. */
  summary?: string;
  source?: 'papers';
  reasonKey?: CopyKey;
}

export interface JourneyPoint {
  id: JourneyPointId;
  chapter: JourneyChapterId;
  labelKey: CopyKey;
  icon: string;
  state: JourneyPointState;
  sections: JourneySection[];
  reasonKey?: CopyKey;
}

/** The answers under one point that count: done out of open. */
export function partProgress(point: JourneyPoint): { done: number; open: number } | undefined {
  const open = point.sections.filter(
    (section) =>
      section.state !== 'locked' && section.state !== 'paused' && section.state !== 'stopped',
  );
  if (open.length === 0) return undefined;
  return {
    done: open.filter((section) => section.state === 'done').length,
    open: open.length,
  };
}

export interface JourneyPlan {
  points: JourneyPoint[];
  sections: JourneySection[];
  readiness: { done: number; open: number };
  stopped: { id: string; key: CopyKey } | null;
  /** The point the current scene belongs to, or null on a screen outside the journey. */
  current: JourneyPointId | null;
}

const POINT_IDS: readonly JourneyPointId[] = [
  'start',
  'about',
  'income',
  'deductions',
  'tax',
  'regime',
  'fix',
  'file',
];
const CHAPTER_IDS: readonly JourneyChapterId[] = ['you', 'income', 'deductions', 'summary'];

function record(value: unknown, what: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${what} must be an object`);
  }
  return value as Record<string, unknown>;
}

function word(value: unknown, what: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${what} must be a non-empty word`);
  }
  return value;
}

function key(value: unknown, what: string): CopyKey {
  const resolved = word(value, what);
  copy(resolved as CopyKey);
  return resolved as CopyKey;
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${what} must be a list`);
  return value;
}

/**
 * The journey is data, but a typo is a load error rather than a blank label or a card that belongs
 * to nobody. The Icon test separately checks that every name here can be drawn.
 */
export function parseJourney(raw: unknown): JourneyData {
  const data = record(raw, 'journey');
  const chapters = list(data.chapters, 'journey chapters').map((entry, index) => {
    const chapter = record(entry, `journey chapter ${index}`);
    const id = word(chapter.id, `journey chapter ${index} id`) as JourneyChapterId;
    if (!CHAPTER_IDS.includes(id)) throw new Error(`unknown journey chapter "${id}"`);
    return { id, labelKey: key(chapter.labelKey, `journey chapter ${id} label`) };
  });

  const points = list(data.points, 'journey points').map((entry, index) => {
    const point = record(entry, `journey point ${index}`);
    const id = word(point.id, `journey point ${index} id`) as JourneyPointId;
    if (!POINT_IDS.includes(id)) throw new Error(`unknown journey point "${id}"`);
    const chapter = word(point.chapter, `journey point ${id} chapter`) as JourneyChapterId;
    if (!CHAPTER_IDS.includes(chapter)) throw new Error(`journey point ${id} has unknown chapter "${chapter}"`);
    return {
      id,
      chapter,
      labelKey: key(point.labelKey, `journey point ${id} label`),
      icon: word(point.icon, `journey point ${id} icon`),
      scenes: list(point.scenes, `journey point ${id} scenes`).map((scene) =>
        word(scene, `journey point ${id} scene`),
      ),
    };
  });

  const seenPoints = new Set<JourneyPointId>();
  for (const point of points) {
    if (seenPoints.has(point.id)) throw new Error(`journey point "${point.id}" appears twice`);
    seenPoints.add(point.id);
  }

  const seenSections = new Set<SectionId>();
  const sections = list(data.sections, 'journey sections').map((entry, index) => {
    const section = record(entry, `journey section ${index}`);
    const id = word(section.id, `journey section ${index} id`) as SectionId;
    if (!SECTION_IDS.includes(id)) throw new Error(`unknown journey section "${id}"`);
    if (seenSections.has(id)) throw new Error(`journey section "${id}" appears twice`);
    seenSections.add(id);
    const point = word(section.point, `journey section ${id} point`) as JourneyPointId;
    if (!POINT_IDS.includes(point)) throw new Error(`journey section ${id} has unknown point "${point}"`);
    const order = section.order;
    if (typeof order !== 'number' || !Number.isInteger(order) || order < 1) {
      throw new Error(`journey section ${id} order must be a positive whole number`);
    }
    return {
      id,
      point,
      icon: word(section.icon, `journey section ${id} icon`),
      order,
      whyKey: key(section.whyKey, `journey section ${id} why`),
      sourcePrefixes: list(section.sourcePrefixes, `journey section ${id} source prefixes`).map(
        (prefix) => word(prefix, `journey section ${id} source prefix`),
      ),
    };
  });

  return { chapters, points, sections };
}

export const journeyData = parseJourney(journeyJson);

const POINT_RANK = new Map(journeyData.points.map((point, index) => [point.id, index]));

function orderedSections(): JourneySectionData[] {
  return [...journeyData.sections].sort(
    (left, right) =>
      (POINT_RANK.get(left.point) ?? 0) - (POINT_RANK.get(right.point) ?? 0) ||
      left.order - right.order,
  );
}

/** The manual walk: only the sections the facts call for, in point then card order. */
export function sectionPlan(session: SessionState): SectionId[] {
  const facts = session.facts;
  return orderedSections()
    .filter((section) => {
      if (loadSection(section.id).fields.length === 0) return false;
      if (facts === null) return true;
      if (section.id === 'house') return facts.house > 0;
      if (section.id === 'shares') return facts.shares !== false;
      if (section.id === 'losses') return facts.carriedLoss !== false;
      if (section.id === 'business') {
        return facts.business !== false || facts.professional === true;
      }
      return true;
    })
    .map((section) => section.id);
}

function blank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

export function sectionHasAnswers(session: SessionState, id: SectionId): boolean {
  if (id === 'salary' && salaryRowsFromFlat(session.answers as ManualAnswers).length > 0) {
    return true;
  }
  if (
    id === 'paid'
    && (challanRowsFromFlat(session.answers as ManualAnswers, 'advance').length > 0
      || challanRowsFromFlat(session.answers as ManualAnswers, 'selfAssessment').length > 0)
  ) {
    return true;
  }
  return loadSection(id).fields.some((field) => !blank(session.answers[field.id]));
}

/** Answers from before a row shape: a pause or remove must clear both shapes. */
const LEGACY_SECTION_KEYS: Partial<Record<SectionId, readonly string[]>> = {
  details: ['bankName', 'bankAccountNumber', 'bankIfsc', 'bankAccountType'],
  salary: [
    'employerName',
    'employerTan',
    'grossSalary',
    'tds',
    'salary17_1',
    'basicSalary',
    'perquisites17_2',
    'profits17_3',
    'exemptions',
    'retirementExemptions',
    'professionalTax',
    'entertainmentAllowance',
    'employerNps',
    'employerAddress',
    'employerCity',
    'employerState',
    'natureOfEmployment',
  ],
  paid: [
    'advanceTax',
    'advanceTaxBsr',
    'advanceTaxSerial',
    'advanceTaxDate',
    'selfAssessmentTax',
    'selfAssessmentTaxBsr',
    'selfAssessmentTaxSerial',
    'selfAssessmentTaxDate',
  ],
};

function required(field: SectionField, answers: Record<string, unknown>): boolean {
  if (field.required === true) return true;
  if (field.requiredWhen === undefined) return false;
  const current = answers[field.requiredWhen.field];
  const equals = field.requiredWhen.equals;
  return Array.isArray(equals) ? equals.includes(String(current ?? '')) : current === equals;
}

function requiredMissing(field: SectionField, answers: Record<string, unknown>): boolean {
  if (field.kind === 'rows') {
    const rows = Array.isArray(answers[field.id])
      ? (answers[field.id] as Array<Record<string, unknown>>)
      : [];
    if (field.required === true && rows.length === 0) return true;
    for (const row of rows) {
      for (const nested of field.fields ?? []) {
        if (required(nested, row) && blank(row[nested.id])) return true;
      }
    }
    return false;
  }
  return required(field, answers) && blank(answers[field.id]);
}

function sectionComplete(session: SessionState, id: SectionId): boolean {
  const spec = loadSection(id);
  if (spec.fields.length === 0) return true;
  if (session.confirmed.skipped.includes(id) && spec.canBeEmpty) return true;
  if (!session.confirmed.savedSections.includes(id)) return false;
  const detailsReady = id !== 'details' || bankRowsFromFlat(session.answers as ManualAnswers).every((row) => {
    const code = typeof row.ifsc === 'string' ? row.ifsc : '';
    return row.accountConfirmed !== false && validIfsc(code) && ifscReady(code);
  }) && bankRowsFromFlat(session.answers as ManualAnswers).length > 0;
  return detailsReady && !spec.fields.some((field) => requiredMissing(field, session.answers));
}

/** About you counts as done only with the questions answered and the details finished. */
function aboutComplete(session: SessionState): boolean {
  return session.facts !== null
    && session.confirmed.factsAnswered
    && sectionComplete(session, 'details');
}

export function sectionSource(session: SessionState, id: SectionId): 'papers' | undefined {
  if (id === 'salary' && (session.documents.form16?.length ?? 0) > 0) return 'papers';
  if (id === 'other' && session.documents.prefill !== undefined) return 'papers';
  if (id === 'shares' && (session.documents.broker?.length ?? 0) > 0) return 'papers';
  return undefined;
}

/**
 * The compile input, without the sections the facts paused. The rows go with their top-level key;
 * the facts-screen house count is the one answer the section data does not own, so it goes too.
 */
export function withoutPausedSections(
  answers: ManualAnswers,
  paused: SectionId[],
): ManualAnswers {
  const next = { ...answers } as Record<string, unknown>;
  for (const id of paused) {
    for (const field of loadSection(id).fields) delete next[field.id];
    for (const key of LEGACY_SECTION_KEYS[id] ?? []) delete next[key];
    if (id === 'house') delete next.houseProperties;
  }
  return next as ManualAnswers;
}

export function removeSectionAnswers(answers: ManualAnswers, id: SectionId): ManualAnswers {
  return withoutPausedSections(answers, [id]);
}

function lockedByFacts(session: SessionState, id: SectionId): boolean {
  const facts = session.facts;
  if (id === 'salary') return facts === null || facts.salary !== true;
  if (id === 'business') {
    return facts === null || !(facts.business === true || facts.professional === true);
  }
  if (facts === null) return false;
  if (id === 'house') return facts.house === 0;
  if (id === 'shares') return facts.shares === false;
  if (id === 'losses') return facts.carriedLoss === false;
  return false;
}

export function sectionStates(session: SessionState): JourneySection[] {
  const plan = sectionPlan(session);
  const stop = session.facts === null ? null : factsStop(session.facts);
  return journeyData.sections.map((section) => {
    const hasAnswers = sectionHasAnswers(session, section.id);
    const alerted =
      session.result?.alerts.some((alert) =>
        section.sourcePrefixes.some((prefix) => alert.path.startsWith(prefix)),
      ) ?? false;
    let state: JourneySectionState;
    // Both income heads: the Business screen's single 44AD/44ADA choice cannot carry them both,
    // so it is stopped, never opened and silently narrowed to one.
    if (stop !== null && stop.stop === BOTH_INCOME_STOP && section.id === 'business') {
      state = 'stopped';
    }
    // Nothing after About you opens before About you is finished, even if an answer already exists.
    else if (!aboutComplete(session) && section.id !== 'details') state = 'locked';
    else if (lockedByFacts(session, section.id)) state = hasAnswers ? 'paused' : 'locked';
    else if (alerted) state = 'needsLook';
    else if (sectionComplete(session, section.id)) state = 'done';
    else state = 'open';

    const source = sectionSource(session, section.id);
    const summary = sectionSummary(session, section.id);
    return {
      id: section.id,
      titleKey: loadSection(section.id).titleKey,
      whyKey: section.whyKey,
      point: section.point,
      icon: section.icon,
      order: section.order,
      planIndex: plan.indexOf(section.id),
      state,
      ...(summary === undefined ? {} : { summary }),
      ...(source === undefined ? {} : { source }),
    };
  });
}

function bankCount(side: RegimeSide): number {
  const root = side.json as { ITR?: Record<string, Record<string, unknown>> };
  const formRoot = root.ITR?.[side.form.replace('-', '')] ?? (root as Record<string, unknown>);
  const refund = side.form === 'ITR-2' || side.form === 'ITR-3'
    ? (formRoot as { PartB_TTI?: { Refund?: { BankAccountDtls?: { AddtnlBankDetails?: unknown[] } } } })
        .PartB_TTI?.Refund
    : (formRoot as { Refund?: { BankAccountDtls?: { AddtnlBankDetails?: unknown[] } } }).Refund;
  const banks = refund?.BankAccountDtls?.AddtnlBankDetails;
  return Array.isArray(banks) ? banks.length : 0;
}

export function fixClassification(
  result: PipelineResult,
  regime: 'old' | 'new',
): { mustFix: string[]; pleaseCheck: string[] } {
  const side = result.forms[regime];
  const mustFix = [
    ...new Set(
      [side.runs.L1, side.runs.L2, side.runs.L3].flatMap((run) => (run.pass ? [] : run.errors)),
    ),
  ];
  if ((side.paid?.refundOrPayable ?? 0) > 0 && bankCount(side) === 0) {
    mustFix.push(copy('fix.refundBank'));
  }
  const pleaseCheck = [
    ...new Set([
      ...side.warnings,
      ...result.warnings,
      ...result.alerts.map((alert) => alert.path),
    ]),
  ];
  return { mustFix, pleaseCheck };
}

function activePoint(
  scene: SceneId,
  currentSectionId: SectionId | null,
  menuPoint: JourneyPointId | null,
): JourneyPointId | null {
  if (scene === 'section') {
    if (currentSectionId !== null) {
      return journeyData.sections.find((section) => section.id === currentSectionId)?.point ?? 'about';
    }
    return menuPoint === 'income' || menuPoint === 'deductions' ? menuPoint : 'about';
  }
  const byScene: Partial<Record<SceneId, JourneyPointId>> = {
    start: 'start',
    documents: 'start',
    facts: 'about',
    review: 'tax',
    regimeCompare: 'regime',
    fixThese: 'fix',
    manualReview: 'tax',
    downloadGuide: 'file',
  };
  return byScene[scene] ?? null;
}

export function journeyPlan(
  session: SessionState,
  currentScene: SceneId,
  currentSectionId: SectionId | null,
  currentPoint?: JourneyPointId,
): JourneyPlan {
  const sections = sectionStates(session);
  const stopped = session.facts === null ? null : factsStop(session.facts);
  const active = activePoint(currentScene, currentSectionId, currentPoint ?? session.sectionPoint);
  const aboutBlocked = !aboutComplete(session);
  const result = session.result;
  const regime = session.chosenRegime;
  const fix = result !== null && regime !== null ? fixClassification(result, regime) : null;
  const fixDone =
    fix !== null &&
    fix.mustFix.length === 0 &&
    fix.pleaseCheck.every((item) => session.acknowledgedWarnings.includes(item));

  const points: JourneyPoint[] = journeyData.points.map((data) => {
    const own = sections.filter((section) => section.point === data.id);
    const visible = own.filter(
      (section) =>
        section.state !== 'locked' && section.state !== 'paused' && section.state !== 'stopped',
    );
    const allLocked = own.length > 0 && own.every((section) => section.state === 'locked');

    let state: JourneyPointState = 'todo';
    let reasonKey: CopyKey | undefined;

    if (data.id === 'start') {
      const finished =
        session.door !== null && (session.door === 'empty' || nextDocument(session) === null);
      state = finished ? 'done' : 'todo';
    } else if (data.id === 'about') {
      state = aboutComplete(session) ? 'done' : 'todo';
    } else if (data.id === 'income' || data.id === 'deductions') {
      state = visible.length > 0 && visible.every((section) => section.state === 'done') ? 'done' : 'todo';
      if (aboutBlocked) {
        state = 'locked';
        reasonKey = 'journey.locked.about';
      } else if (allLocked) {
        state = 'locked';
        reasonKey = 'journey.locked.facts';
      }
    } else if (data.id === 'tax') {
      state = session.confirmed.reviewed ? 'done' : 'todo';
      if (result === null) {
        state = 'locked';
        reasonKey = 'journey.locked.result';
      }
    } else if (data.id === 'regime') {
      state = regime !== null ? 'done' : 'todo';
      if (result === null) {
        state = 'locked';
        reasonKey = 'journey.locked.result';
      }
    } else if (data.id === 'fix') {
      state = fixDone ? 'done' : 'todo';
      if (result === null || regime === null) {
        state = 'locked';
        reasonKey = regime === null ? 'journey.locked.regime' : 'journey.locked.result';
      }
    } else {
      state = session.confirmed.downloaded ? 'done' : 'todo';
      if (!fixDone) {
        state = 'locked';
        reasonKey = 'journey.locked.fix';
      }
    }

    // A finished point stays done in the rail; the current marker must not take its readiness away.
    // Active still wins over locked and todo, but never over the early About-you lock, which only
    // covers Income and Deductions.
    const earlyLocked = data.id === 'income' || data.id === 'deductions';
    if (data.id === active && state !== 'done' && !(aboutBlocked && earlyLocked)) state = 'active';

    return {
      id: data.id,
      chapter: data.chapter,
      labelKey: data.labelKey,
      icon: data.icon,
      state,
      sections: own,
      ...(reasonKey === undefined ? {} : { reasonKey }),
    };
  });

  return {
    points,
    sections,
    readiness: {
      done: points.filter((point) => point.state === 'done').length,
      open: points.filter((point) => point.state !== 'locked').length,
    },
    stopped: stopped === null ? null : { id: stopped.stop, key: stopped.key },
    current: active,
  };
}
