// Task 13: identity plugin rules — scoped to the identity block only.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSkeleton } from '../../../src/core/skeleton';
import { rules } from '../../../src/sections/identity/rules';

const HERE = dirname(fileURLToPath(import.meta.url));
const itr1Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'));
const itr2Schema = JSON.parse(readFileSync(join(HERE, '../../../data/cbdt/ITR-2_2026_Main_V1.2.json'), 'utf8'));

const rule = rules.find((entry) => entry.id === 'identity.pan-and-name')!;

const personalOf = (skeleton: Record<string, Record<string, Record<string, unknown>>>): Record<string, any> => {
  const form = Object.values(skeleton.ITR)[0];
  const personal = form.PersonalInfo ?? (form.PartA_GEN1 as Record<string, unknown>)?.PersonalInfo;
  return personal as Record<string, any>;
};

describe('identity rules', () => {
  it('fails on a skeleton with blank PAN and surname', () => {
    const skeleton = buildSkeleton(itr1Schema, 'ITR-1') as Record<string, Record<string, Record<string, unknown>>>;
    expect(rule.check(skeleton)).toMatch(/PAN/i);
  });

  it('passes once PAN and surname are filled (ITR-1 family)', () => {
    const skeleton = buildSkeleton(itr1Schema, 'ITR-1') as Record<string, Record<string, Record<string, unknown>>>;
    const personal = personalOf(skeleton);
    personal.PAN = 'ABCDE1234F';
    (personal.AssesseeName as Record<string, unknown>).SurNameOrOrgName = 'SHARMA';
    expect(rule.check(skeleton)).toBeNull();
  });

  it('finds the identity block inside PartA_GEN1 for ITR-2', () => {
    const skeleton = buildSkeleton(itr2Schema, 'ITR-2') as Record<string, Record<string, Record<string, unknown>>>;
    const personal = personalOf(skeleton);
    personal.PAN = 'ABCDE1234F';
    (personal.AssesseeName as Record<string, unknown>).SurNameOrOrgName = 'SHARMA';
    expect(rule.check(skeleton)).toBeNull();
  });
});
