import type { CopyKey } from '../../session/copy.types';
import type { ManualAnswers } from '../../session/answers';
import { STATE_OPTIONS } from '../../session/states';

export type FieldKind = 'text' | 'date' | 'money' | 'number' | 'choice';

export interface AnswerOption {
  value: string;
  labelKey?: CopyKey;
  /** A word that is itself the data, like a state name. */
  label?: string;
}

export interface AnswerField {
  id: keyof ManualAnswers;
  labelKey: CopyKey;
  kind: FieldKind;
  /** Declaration facts: never prefilled, and the return cannot be built without them. */
  declaration?: boolean;
  options?: AnswerOption[];
}

export const FIELDS: AnswerField[] = [
  { id: 'pan', labelKey: 'q.pan', kind: 'text' },
  { id: 'firstName', labelKey: 'q.firstName', kind: 'text' },
  { id: 'middleName', labelKey: 'q.middleName', kind: 'text' },
  { id: 'lastName', labelKey: 'q.lastName', kind: 'text' },
  { id: 'dob', labelKey: 'q.dob', kind: 'date' },
  { id: 'email', labelKey: 'q.email', kind: 'text' },
  { id: 'mobile', labelKey: 'q.mobile', kind: 'text' },
  { id: 'residenceNo', labelKey: 'q.residenceNo', kind: 'text' },
  { id: 'localityOrArea', labelKey: 'q.localityOrArea', kind: 'text' },
  { id: 'cityOrTownOrDistrict', labelKey: 'q.cityOrTownOrDistrict', kind: 'text' },
  { id: 'state', labelKey: 'q.state', kind: 'choice', options: STATE_OPTIONS },
  { id: 'pinCode', labelKey: 'q.pinCode', kind: 'text' },
  { id: 'employerName', labelKey: 'q.employerName', kind: 'text' },
  { id: 'grossSalary', labelKey: 'q.grossSalary', kind: 'money' },
  { id: 'exemptions', labelKey: 'q.exemptions', kind: 'money' },
  { id: 'retirementExemptions', labelKey: 'q.retirementExemptions', kind: 'money' },
  { id: 'otherIncome', labelKey: 'q.otherIncome', kind: 'money' },
  { id: 'dividend', labelKey: 'q.dividend', kind: 'money' },
  { id: 'nps', labelKey: 'q.nps', kind: 'money' },
  { id: 'basicPlusDa', labelKey: 'q.basicPlusDa', kind: 'money' },
  { id: 'advanceTax', labelKey: 'q.advanceTax', kind: 'money' },
  { id: 'selfAssessmentTax', labelKey: 'q.selfAssessmentTax', kind: 'money' },
  { id: 'otherTds', labelKey: 'q.otherTds', kind: 'money' },
  { id: 'houseProperties', labelKey: 'q.houseProperties', kind: 'number' },
  {
    id: 'tenIea',
    labelKey: 'q.tenIea',
    kind: 'choice',
    options: [
      { value: 'Y', labelKey: 'q.tenIea.yes' },
      { value: 'N', labelKey: 'q.tenIea.no' },
      { value: 'NA', labelKey: 'q.tenIea.na' },
    ],
  },
  { id: 'fatherName', labelKey: 'q.fatherName', kind: 'text', declaration: true },
  {
    id: 'capacity',
    labelKey: 'q.capacity',
    kind: 'choice',
    declaration: true,
    options: [
      { value: 'S', labelKey: 'q.capacity.self' },
      { value: 'R', labelKey: 'q.capacity.representative' },
      { value: 'K', labelKey: 'q.capacity.karta' },
      { value: 'A', labelKey: 'q.capacity.authorised' },
      { value: 'P', labelKey: 'q.capacity.partner' },
    ],
  },
  { id: 'place', labelKey: 'q.place', kind: 'text', declaration: true },
];

/** Every declaration fact the schema demands; the missing ones are named, never assumed. */
export function missingDeclaration(answers: ManualAnswers): AnswerField[] {
  return FIELDS.filter((field) => {
    if (field.declaration !== true) return false;
    const value = answers[field.id];
    return value === undefined || (typeof value === 'string' && value.trim() === '');
  });
}

export interface QuestionsProps {
  /** The runner starts a filing with these answers; the scene never compiles by itself. */
  onCompile: () => void;
}
