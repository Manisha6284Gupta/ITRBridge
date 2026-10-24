// Task 13: identity rules — scoped to the identity block only (L2 batch later).
import type { Rule } from '../_contract';

type AnyRec = Record<string, any>;

/**
 * PAN and assessee surname must be present before filing. Locates the identity
 * block per form family: PersonalInfo (ITR-1/4) or PartA_GEN1.PersonalInfo (2/3).
 */
const panAndName: Rule = {
  id: 'identity.pan-and-name',
  check(json) {
    const envelope = (json as AnyRec)?.ITR as AnyRec | undefined;
    if (!envelope) return 'Identity: the ITR envelope is missing.';
    const formObject = Object.values(envelope)[0] as AnyRec | undefined;
    if (!formObject) return 'Identity: the form object is missing.';
    const personal = (formObject.PersonalInfo
      ?? (formObject.PartA_GEN1 as AnyRec | undefined)?.PersonalInfo) as AnyRec | undefined;
    if (!personal) return 'Identity: the PersonalInfo block is missing.';
    const pan = personal.PAN;
    const surname = (personal.AssesseeName as AnyRec | undefined)?.SurNameOrOrgName;
    if (typeof pan !== 'string' || pan.trim() === '') {
      return 'Identity: PAN is required before filing.';
    }
    if (typeof surname !== 'string' || surname.trim() === '') {
      return 'Identity: the assessee surname is required before filing.';
    }
    return null;
  },
};

export const rules: Rule[] = [panAndName];
