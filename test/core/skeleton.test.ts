// Task 12: schema-driven full skeleton. The walker instantiates every property
// under the ITR envelope: object → {}, array → [], enum → first member,
// numbers → 0, strings → "", booleans → false; required keys are added (null
// when the schema omits their definition). The ITR-1 snapshot is frozen after
// a founder spot-check against the utility's upload template.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSkeleton } from '../../src/core/skeleton';

const HERE = dirname(fileURLToPath(import.meta.url));

const miniSchema = {
  properties: { ITR: { $ref: '#/definitions/ITR' } },
  definitions: {
    ITR: {
      type: 'object',
      additionalProperties: false,
      properties: { ITR1: { $ref: '#/definitions/Form' } },
      required: ['ITR1'],
    },
    Form: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        count: { type: 'integer' },
        flag: { type: 'boolean' },
        list: { type: 'array', items: { type: 'string' } },
        choice: { type: 'string', enum: ['A', 'B'] },
        nested: { $ref: '#/definitions/Nested' },
        wrapped: { allOf: [{ $ref: '#/definitions/NonEmpty' }] },
        cycle: { $ref: '#/definitions/Loop' },
      },
      required: ['name', 'count', 'ghost'],
    },
    Nested: { type: 'object', properties: { inner: { type: 'number' } } },
    NonEmpty: { type: 'string', minLength: 1 },
    Loop: { type: 'object', properties: { next: { $ref: '#/definitions/Loop' } } },
  },
};

describe('buildSkeleton — traversal rules', () => {
  it('instantiates objects, arrays, enums and primitives, and adds required keys', () => {
    const skeleton = buildSkeleton(miniSchema as Record<string, unknown>, 'ITR-1') as Record<string, unknown>;
    expect(skeleton).toEqual({
      ITR: {
        ITR1: {
          name: '',
          count: 0,
          flag: false,
          list: [],
          choice: '',
          nested: { inner: 0 },
          wrapped: '',
          cycle: { next: {} },
          ghost: null,
        },
      },
    });
  });

  it('refuses a form the schema does not carry', () => {
    expect(() => buildSkeleton(miniSchema as Record<string, unknown>, 'ITR-2')).toThrow(/ITR2/);
  });

  it('does not mutate the schema', () => {
    const before = JSON.stringify(miniSchema);
    buildSkeleton(miniSchema as Record<string, unknown>, 'ITR-1');
    expect(JSON.stringify(miniSchema)).toBe(before);
  });
});

describe('buildSkeleton — official ITR-1 schema', () => {
  const schema = JSON.parse(
    readFileSync(join(HERE, '../../data/cbdt/ITR-1_2026_Main_V1.1.json'), 'utf8'),
  ) as Record<string, unknown>;
  const goldenPath = join(HERE, '../golden/itr1-skeleton.json');

  it('matches the frozen skeleton snapshot (first run writes it for founder review)', () => {
    const skeleton = buildSkeleton(schema, 'ITR-1');
    if (!existsSync(goldenPath)) {
      writeFileSync(goldenPath, `${JSON.stringify(skeleton, null, 2)}\n`);
    }
    const frozen = JSON.parse(readFileSync(goldenPath, 'utf8')) as unknown;
    expect(skeleton).toEqual(frozen);
  });

  it('carries the full ITR envelope and the required form nodes', () => {
    const skeleton = buildSkeleton(schema, 'ITR-1') as Record<string, Record<string, Record<string, unknown>>>;
    expect(Object.keys(skeleton)).toEqual(['ITR']);
    expect(Object.keys(skeleton.ITR)).toEqual(['ITR1']);
    for (const key of [
      'CreationInfo',
      'Form_ITR1',
      'PersonalInfo',
      'FilingStatus',
      'ITR1_IncomeDeductions',
      'ITR1_TaxComputation',
      'TaxPaid',
      'Refund',
      'Verification',
    ]) {
      expect(skeleton.ITR.ITR1).toHaveProperty(key);
    }
    // Neutral enum policy (no statutory claims): Y/N -> N, no NA/N -> empty.
    const personal = skeleton.ITR.ITR1.PersonalInfo as Record<string, unknown>;
    expect(personal.SecondaryAdd).toBe('N');
    expect(personal.EmployerCategory).toBe('NA');
    for (const key of ['AssesseeName', 'PAN', 'Address', 'DOB', 'EmployerCategory']) {
      expect(personal).toHaveProperty(key);
    }
  });
});
