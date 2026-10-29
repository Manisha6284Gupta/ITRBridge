import type { CopyKey } from '../../session/copy.types';

/** The four steps. The popup detail lives here, so a new line is data, not markup. */
export interface Step {
  id: 'papers' | 'map' | 'rules' | 'file';
  title: CopyKey;
  why: CopyKey;
  give: CopyKey[];
  read: CopyKey[];
  write: CopyKey[];
  refuse: CopyKey[];
}

export const STEPS: readonly Step[] = [
  {
    id: 'papers',
    title: 'land.steps.title.1',
    why: 'land.steps.why.1',
    give: ['land.popup.1.give.1', 'land.popup.1.give.2', 'land.popup.1.give.3'],
    read: ['land.popup.1.read.1', 'land.popup.1.read.2', 'land.popup.1.read.3'],
    write: ['land.popup.1.write.1', 'land.popup.1.write.2'],
    refuse: ['land.popup.1.refuse.1', 'land.popup.1.refuse.2'],
  },
  {
    id: 'map',
    title: 'land.steps.title.2',
    why: 'land.steps.why.2',
    give: ['land.popup.2.give.1', 'land.popup.2.give.2'],
    read: ['land.popup.2.read.1', 'land.popup.2.read.2', 'land.popup.2.read.3'],
    write: ['land.popup.2.write.1', 'land.popup.2.write.2'],
    refuse: ['land.popup.2.refuse.1', 'land.popup.2.refuse.2'],
  },
  {
    id: 'rules',
    title: 'land.steps.title.3',
    why: 'land.steps.why.3',
    give: ['land.popup.3.give.1', 'land.popup.3.give.2'],
    read: ['land.popup.3.read.1', 'land.popup.3.read.2', 'land.popup.3.read.3'],
    write: ['land.popup.3.write.1', 'land.popup.3.write.2'],
    refuse: ['land.popup.3.refuse.1', 'land.popup.3.refuse.2'],
  },
  {
    id: 'file',
    title: 'land.steps.title.4',
    why: 'land.steps.why.4',
    give: ['land.popup.4.give.1', 'land.popup.4.give.2'],
    read: ['land.popup.4.read.1', 'land.popup.4.read.2'],
    write: ['land.popup.4.write.1', 'land.popup.4.write.2'],
    refuse: ['land.popup.4.refuse.1', 'land.popup.4.refuse.2'],
  },
];

/** Which step the pinned stage shows for a scroll progress in 0..1. */
export function stepAt(progress: number, count = STEPS.length): number {
  if (!Number.isFinite(progress) || progress <= 0) return 0;
  if (progress >= 1) return count - 1;
  const index = Math.floor(progress * count);
  return Math.min(count - 1, Math.max(0, index));
}

// --- the source strip and the schedule band: lists of copy keys ---------------

export const MARQUEE: readonly CopyKey[] = [
  'land.marquee.form16',
  'land.marquee.portal',
  'land.marquee.salary',
  'land.marquee.capital',
  'land.marquee.other',
  'land.marquee.house',
  'land.marquee.business',
  'land.marquee.tds',
  'land.marquee.advance',
  'land.marquee.bank',
  'land.marquee.forms',
];

export const SCHEDULES: readonly CopyKey[] = [
  'land.band.chip.salary',
  'land.band.chip.house',
  'land.band.chip.capital',
  'land.band.chip.business',
  'land.band.chip.vda',
  'land.band.chip.foreign',
  'land.band.chip.other',
  'land.band.chip.setoff',
  'land.band.chip.80c',
  'land.band.chip.tds',
  'land.band.chip.advance',
  'land.band.chip.bank',
  'land.band.chip.donations',
  'land.band.chip.exempt',
];

export const STATS: ReadonlyArray<{ value: CopyKey; cap: CopyKey }> = [
  { value: 'land.band.stat.forms', cap: 'land.band.stat.formsCap' },
  { value: 'land.band.stat.rules', cap: 'land.band.stat.rulesCap' },
  { value: 'land.band.stat.workspace', cap: 'land.band.stat.workspaceCap' },
];

// --- the form picker (port of the design's decision table) -------------------

export const SOURCES = [
  'salary',
  'other',
  'house',
  'capital',
  'presumptive',
  'business',
  'crypto',
  'foreign',
  'director',
  'unlisted',
  'agri',
] as const;

export type SourceId = (typeof SOURCES)[number];
export type FormKey = 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4';

export interface FormPick {
  form: FormKey | null;
  reasons: CopyKey[];
}

/** Forms that rule out ITR-1/4 whichever way they are combined. */
const HARD: readonly SourceId[] = ['house', 'capital', 'crypto', 'foreign', 'director', 'unlisted', 'agri'];

export function pickForm(selected: readonly SourceId[]): FormPick {
  const has = (id: SourceId): boolean => selected.includes(id);
  const hard = HARD.filter(has);
  const reasons: CopyKey[] = [];
  let form: FormKey | null = null;

  if (has('business')) {
    form = 'ITR-3';
    reasons.push('land.form.reason.business');
  } else if (has('presumptive') && hard.length > 0) {
    form = 'ITR-3';
    reasons.push('land.form.reason.presumptiveMixed');
  } else if (has('presumptive')) {
    form = 'ITR-4';
    reasons.push('land.form.reason.presumptiveOnly');
  } else if (hard.length > 0) {
    form = 'ITR-2';
    reasons.push('land.form.reason.capital');
  } else if (has('salary') || has('other')) {
    form = 'ITR-1';
    reasons.push('land.form.reason.salaryOnly');
  }

  if (has('capital')) reasons.push('land.form.reason.capitalExtra');
  if (has('crypto')) reasons.push('land.form.reason.cryptoExtra');
  if (has('foreign')) reasons.push('land.form.reason.foreignExtra');
  if (has('agri')) reasons.push('land.form.reason.agri');

  return { form, reasons: reasons.slice(0, 3) };
}

export const FORM_COPY: Record<FormKey, { name: CopyKey; desc: CopyKey; needs: CopyKey[] }> = {
  'ITR-1': {
    name: 'land.form.name.itr1',
    desc: 'land.form.desc.itr1',
    needs: ['land.form.needs.itr1.1', 'land.form.needs.itr1.2', 'land.form.needs.itr1.3'],
  },
  'ITR-2': {
    name: 'land.form.name.itr2',
    desc: 'land.form.desc.itr2',
    needs: ['land.form.needs.itr2.1', 'land.form.needs.itr2.2', 'land.form.needs.itr2.3'],
  },
  'ITR-3': {
    name: 'land.form.name.itr3',
    desc: 'land.form.desc.itr3',
    needs: ['land.form.needs.itr3.1', 'land.form.needs.itr3.2', 'land.form.needs.itr3.3'],
  },
  'ITR-4': {
    name: 'land.form.name.itr4',
    desc: 'land.form.desc.itr4',
    needs: ['land.form.needs.itr4.1', 'land.form.needs.itr4.2', 'land.form.needs.itr4.3'],
  },
};

// --- the income tabs ---------------------------------------------------------

export interface IncomeTab {
  id: 'salaried' | 'capital' | 'freelance' | 'business';
  label: CopyKey;
  title: CopyKey;
  body: CopyKey;
  ticks: CopyKey[];
  cardHead: CopyKey;
  rows: ReadonlyArray<{ value: string; soft: boolean }>;
  foot: CopyKey;
  form: CopyKey;
}

export const INCOME_TABS: readonly IncomeTab[] = [
  {
    id: 'salaried',
    label: 'land.income.tab.salaried',
    title: 'land.income.salaried.h3',
    body: 'land.income.salaried.body',
    ticks: ['land.income.salaried.t1', 'land.income.salaried.t2', 'land.income.salaried.t3', 'land.income.salaried.t4'],
    cardHead: 'land.tabs.card.salaried.head',
    rows: [
      { value: '12,40,000', soft: false },
      { value: '1,80,000', soft: true },
      { value: '75,000', soft: true },
      { value: '9,85,000', soft: false },
    ],
    foot: 'land.tabs.card.salaried.foot',
    form: 'land.tabs.card.salaried.form',
  },
  {
    id: 'capital',
    label: 'land.income.tab.capital',
    title: 'land.income.capital.h3',
    body: 'land.income.capital.body',
    ticks: ['land.income.capital.t1', 'land.income.capital.t2', 'land.income.capital.t3', 'land.income.capital.t4'],
    cardHead: 'land.tabs.card.capital.head',
    rows: [
      { value: '1,82,000', soft: false },
      { value: '1,25,000', soft: true },
      { value: '46,500', soft: false },
      { value: '1,03,500', soft: false },
    ],
    foot: 'land.tabs.card.capital.foot',
    form: 'land.tabs.card.capital.form',
  },
  {
    id: 'freelance',
    label: 'land.income.tab.freelance',
    title: 'land.income.freelance.h3',
    body: 'land.income.freelance.body',
    ticks: ['land.income.freelance.t1', 'land.income.freelance.t2', 'land.income.freelance.t3', 'land.income.freelance.t4'],
    cardHead: 'land.tabs.card.freelance.head',
    rows: [
      { value: '18,00,000', soft: false },
      { value: '9,00,000', soft: false },
      { value: '90,000', soft: true },
      { value: '94%', soft: false },
    ],
    foot: 'land.tabs.card.freelance.foot',
    form: 'land.tabs.card.freelance.form',
  },
  {
    id: 'business',
    label: 'land.income.tab.business',
    title: 'land.income.business.h3',
    body: 'land.income.business.body',
    ticks: ['land.income.business.t1', 'land.income.business.t2', 'land.income.business.t3', 'land.income.business.t4'],
    cardHead: 'land.tabs.card.business.head',
    rows: [
      { value: '46,80,000', soft: false },
      { value: '7,40,000', soft: false },
      { value: '1,12,000', soft: true },
      { value: '6,28,000', soft: false },
    ],
    foot: 'land.tabs.card.business.foot',
    form: 'land.tabs.card.business.form',
  },
];

/** The example card's row labels, kept out of the table above so they read as one list. */
export const TAB_ROWS: readonly CopyKey[] = [
  'land.tabs.row.1',
  'land.tabs.row.2',
  'land.tabs.row.3',
  'land.tabs.row.4',
];

// --- the four mistakes -------------------------------------------------------

export const MISTAKES: ReadonlyArray<{ num: string; title: CopyKey; body: CopyKey; fix: CopyKey }> = [
  { num: '01', title: 'land.mistakes.title.1', body: 'land.mistakes.body.1', fix: 'land.mistakes.fix.1' },
  { num: '02', title: 'land.mistakes.title.2', body: 'land.mistakes.body.2', fix: 'land.mistakes.fix.2' },
  { num: '03', title: 'land.mistakes.title.3', body: 'land.mistakes.body.3', fix: 'land.mistakes.fix.3' },
  { num: '04', title: 'land.mistakes.title.4', body: 'land.mistakes.body.4', fix: 'land.mistakes.fix.4' },
];

// --- the FAQ ----------------------------------------------------------------

export const FAQ: ReadonlyArray<{ q: CopyKey; a: CopyKey }> = [
  { q: 'land.faq.q1', a: 'land.faq.a1' },
  { q: 'land.faq.q2', a: 'land.faq.a2' },
  { q: 'land.faq.q3', a: 'land.faq.a3' },
  { q: 'land.faq.q4', a: 'land.faq.a4' },
  { q: 'land.faq.q5', a: 'land.faq.a5' },
  { q: 'land.faq.q6', a: 'land.faq.a6' },
];

// --- the demo card ----------------------------------------------------------

export const DEMO_ROWS: ReadonlyArray<{ title: CopyKey; sub: CopyKey; state: CopyKey; tone: string }> = [
  { title: 'land.demo.row.bank.title', sub: 'land.demo.row.bank.sub', state: 'land.demo.row.bank.state', tone: 'done' },
  { title: 'land.demo.row.salary.title', sub: 'land.demo.row.salary.sub', state: 'land.demo.row.salary.state', tone: 'done' },
  { title: 'land.demo.row.capital.title', sub: 'land.demo.row.capital.sub', state: 'land.demo.row.capital.state', tone: 'done' },
  { title: 'land.demo.row.deductions.title', sub: 'land.demo.row.deductions.sub', state: 'land.demo.row.deductions.state', tone: 'warn' },
  { title: 'land.demo.row.review.title', sub: 'land.demo.row.review.sub', state: 'land.demo.row.review.state', tone: 'idle' },
];

export const DEMO_STEPS: readonly CopyKey[] = [
  'land.demo.step.bank',
  'land.demo.step.income',
  'land.demo.step.savings',
  'land.demo.step.review',
  'land.demo.step.file',
];

/** The example dashboard is a picture of a return; these are its two numbers. */
export const DEMO_READY = 76;
export const DEMO_REFUND_PAISE = 18420_00;
