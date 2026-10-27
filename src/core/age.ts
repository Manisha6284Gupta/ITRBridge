import { isRealDate } from '../modules/validation/patterns';

/** Statutory age band as of `onDate` (ISO). "At any time during the previous year". */
export function ageFromDob(dob: string, onDate: string): 18 | 60 | 80 {
  if (!isRealDate(dob)) throw new Error(`DOB "${dob}" is not a real ISO date.`);
  if (!isRealDate(onDate)) throw new Error(`reference date "${onDate}" is not a real ISO date.`);
  if (dob > onDate) throw new Error(`DOB "${dob}" is after the reference date "${onDate}".`);
  const [dy, dm, dd] = dob.split('-').map(Number);
  const [ry, rm, rd] = onDate.split('-').map(Number);
  let years = ry - dy;
  if (rm < dm || (rm === dm && rd < dd)) years -= 1;
  if (years >= 80) return 80;
  if (years >= 60) return 60;
  return 18;
}
