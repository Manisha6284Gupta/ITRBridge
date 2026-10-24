// src/forms/itr4.manifest.ts — composition data only, zero logic (arch §3).
// Task 13 fills: base set + businessPresumptive (no lossoffset: B/F loss → not ITR-4)
export const plugins: string[] = [
  'identity',
  'salary',
  'houseProperty',
  'otherSources',
  'capGains',
  'deductions',
  'tdsTcs',
  'taxes',
  'businessPresumptive',
];
