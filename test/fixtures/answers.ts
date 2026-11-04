import type { ManualAnswers } from '../../src/ui/session/answers';

/** Every answer a manual return needs before it can compile; tests add the section under test. */
export const COMPLETE_ANSWERS: ManualAnswers = {
  pan: 'ABCPE1234F',
  firstName: 'Ravi',
  lastName: 'Sharma',
  dob: '1990-01-15',
  email: 'ravi@example.com',
  mobile: '9876543210',
  residenceNo: '12',
  localityOrArea: 'Kothrud',
  cityOrTownOrDistrict: 'Pune',
  state: 'Maharashtra',
  pinCode: '411038',
  fatherName: 'Suresh Sharma',
  capacity: 'S',
  place: 'Pune',
  employerName: 'Acme Systems',
  grossSalary: 120_000_000,
  salary17_1: 120_000_000,
  perquisites17_2: 0,
  profits17_3: 0,
  employerAddress: 'Acme House',
  employerCity: 'Pune',
  employerState: 'Maharashtra',
  natureOfEmployment: 'OTH',
};
