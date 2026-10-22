// Contract-layer types (arch §3 home). Placeholders — refined by Task 5 (NormalizedIncome),
// Task 11 (fragment carriers), Task 13 (plugin contract types). Engine-internal types stay in modules/engine.
export interface NormalizedIncome {
  [key: string]: unknown;
}

export interface Fragments {
  [key: string]: unknown;
}

export interface SectionTotals {
  [key: string]: unknown;
}
