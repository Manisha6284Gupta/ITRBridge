// AY 2026-27 (FY 2025-26) rate card for resident individuals. Every yearly
// number lives here; engine code consumes these values and never hardcodes
// them. Money is integer paise; rates are integer basis-points (10,000 = 100%).
// Verified against itr-wala references/rates-fy2025-26.md — the oracle wins on
// any disagreement. A future year is a new card plus new data/cbdt/ schemas,
// never a fork of the engine logic.

export type Slab = { upto: number | null; rateBp: number };
export type OldRegimeAge = 18 | 60 | 80;

export const NEW_REGIME_SLABS_AY26: Slab[] = [
  { upto: 40_000_000, rateBp: 0 },
  { upto: 80_000_000, rateBp: 500 },
  { upto: 120_000_000, rateBp: 1000 },
  { upto: 160_000_000, rateBp: 1500 },
  { upto: 200_000_000, rateBp: 2000 },
  { upto: 240_000_000, rateBp: 2500 },
  { upto: null, rateBp: 3000 },
];

export const OLD_REGIME_SLABS: Record<OldRegimeAge, Slab[]> = {
  18: [
    { upto: 25_000_000, rateBp: 0 },
    { upto: 50_000_000, rateBp: 500 },
    { upto: 100_000_000, rateBp: 2000 },
    { upto: null, rateBp: 3000 },
  ],
  60: [
    { upto: 30_000_000, rateBp: 0 },
    { upto: 50_000_000, rateBp: 500 },
    { upto: 100_000_000, rateBp: 2000 },
    { upto: null, rateBp: 3000 },
  ],
  80: [
    { upto: 50_000_000, rateBp: 0 },
    { upto: 100_000_000, rateBp: 2000 },
    { upto: null, rateBp: 3000 },
  ],
};

export const STD_DED_NEW = 7_500_000;
export const STD_DED_OLD = 5_000_000;

export const REBATE87A_NEW = { incomeLe: 120_000_000, max: 6_000_000 } as const;
export const REBATE87A_OLD = { incomeLe: 50_000_000, max: 1_250_000 } as const;

// Thresholds test total income (10%/15%) or total income excluding
// dividend/CG (25%/37%) per First Schedule clauses (c)/(d); the engine
// applies that split in Task 5.
export const SURCHARGE_NEW: [thresholdPaise: number, rateBp: number][] = [
  [500_000_000, 1000],
  [1_000_000_000, 1500],
  [2_000_000_000, 2500],
];

export const SURCHARGE_OLD: [thresholdPaise: number, rateBp: number][] = [
  ...SURCHARGE_NEW,
  [5_000_000_000, 3700],
];

export const CESS_BP = 400;

export const CG = {
  LTCG112A_EXEMPT: 12_500_000,
  LTCG112A_BP: 1250,
  STCG111A_BP: 2000,
  LTCG112_BP: 1250,
} as const;
