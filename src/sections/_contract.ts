// src/sections/_contract.ts — the SectionPlugin contract (architecture §4).
// Plugin folders arrive in Tasks 13–19; nothing registers yet.
import type {
  Fragments,
  HpLossSetOffByHead,
  LossFrag,
  NormalizedIncome,
  RevisedReturnFrag,
  SectionTotals,
} from '../modules/types';

export type FormKey = 'ITR-1' | 'ITR-2' | 'ITR-3' | 'ITR-4';

/** A rule may name the exact form path it found; L2 refuses a path outside the plugin permit. */
export type RuleFinding = string | { path: string; message: string };

export interface Rule {
  id: string;
  check(json: object): RuleFinding | null;
}

/** The regime side being built. Required: a default would silently pick a side. */
export interface PluginContext {
  regime: 'old' | 'new';
  /** 18/60/80 for the old-regime slabs and the 80TTA/80TTB split. */
  age?: 18 | 60 | 80;
  /** Loss facts already fed to the engine; cross-schedule writers may consume them. */
  loss?: LossFrag;
  /** Original-return facts when this filing revises an earlier return (s.139(5)). */
  revisedReturn?: RevisedReturnFrag;
  /** Task 9's `deriveTurnover` over the broker rows, paise — supplied by the orchestrator. */
  businessTurnover?: { fno: number; intraday: number };
  engine?: {
    /** BF HP loss absorbed against current-year HP income (Schedule BFLA). */
    hpBfLossSetOff?: { old: number; new: number };
    /** Current-year HP loss set off (Schedule CYLA total + per-head split). */
    hpCurLossSetOff?: { old: number; new: number };
    hpCurLossSetOffByHead?: { old: HpLossSetOffByHead; new: HpLossSetOffByHead };
    /** Selected regime's allowed s.80CCD(1), paise — the engine owns the tax base. */
    ccd1Allowed?: number;
  };
}

export interface SectionPlugin {
  id: string;
  forms: FormKey[]; // verified at build time vs schemas (per form)
  // Per-form write permit — same plugin owns differently-named defs in different forms (§5).
  // Entries are node paths — a def name or dotted path inside the form object (e.g. `PartB_TTI.Refund`).
  schemaRef: Partial<Record<FormKey, string[]>>;
  map(
    form: FormKey,
    income: NormalizedIncome & { fragments: Fragments },
    into: object,
    ctx: PluginContext,
  ): { sectionTotals: SectionTotals; leftovers: string[] };
  rules?: Rule[]; // scoped ONLY to this plugin's own block
}
