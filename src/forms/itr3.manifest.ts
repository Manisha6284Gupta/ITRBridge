// src/forms/itr3.manifest.ts — composition data only, zero logic (arch §3).
// Task 13 fills: itr2 set + businessPresumptive, businessBooks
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
  'businessPresumptive',
  'businessBooks',
];
