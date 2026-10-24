// src/forms/itr2.manifest.ts — composition data only, zero logic (arch §3).
// Task 13 fills: itr1 set + lossoffset (different def names)
export const plugins: string[] = [
  'identity',
  'salary',
  'houseProperty',
  'otherSources',
  'capGains',
  'deductions',
  'tdsTcs',
  'taxes',
  'lossoffset',
];
