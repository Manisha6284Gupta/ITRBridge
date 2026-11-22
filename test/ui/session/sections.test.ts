import { describe, expect, it } from 'vitest';
import { ANSWER_KEYS } from '../../../src/ui/session/answers';
import { SECTION_IDS, loadSection, parseSection } from '../../../src/ui/session/sections';

describe('the nine sections', () => {
  it('loads every section the spec names, in order', () => {
    expect(SECTION_IDS).toEqual([
      'details',
      'salary',
      'house',
      'other',
      'shares',
      'savings',
      'paid',
      'losses',
      'business',
    ]);
  });

  it('names only fields the answers actually store', () => {
    for (const id of SECTION_IDS) {
      for (const field of loadSection(id).fields) {
        expect(ANSWER_KEYS, `${id}.${field.id}`).toContain(field.id);
      }
    }
  });

  it('refuses a field the answers do not store', () => {
    // The data names a field nothing keeps, so the person would type and lose it (review focus 1).
    expect(() =>
      parseSection({
        id: 'salary',
        titleKey: 'section.salary.title',
        appliesTo: ['ITR-1'],
        canBeEmpty: true,
        fields: [{ id: 'nope', labelKey: 'q.pan', kind: 'money' }],
      }),
    ).toThrow(/unknown field/i);
  });

  it('refuses a title the copy deck does not have', () => {
    expect(() =>
      parseSection({
        id: 'salary',
        titleKey: 'section.notAKey',
        appliesTo: ['ITR-1'],
        canBeEmpty: true,
        fields: [],
      }),
    ).toThrow(/copy key/i);
  });

  it('refuses the same field twice', () => {
    expect(() =>
      parseSection({
        id: 'salary',
        titleKey: 'section.salary.title',
        appliesTo: ['ITR-1'],
        canBeEmpty: true,
        fields: [
          { id: 'pan', labelKey: 'q.pan', kind: 'text' },
          { id: 'pan', labelKey: 'q.pan', kind: 'text' },
        ],
      }),
    ).toThrow(/twice/i);
  });

  it('refuses a choice with no options', () => {
    // A choice with nothing to choose would render an empty menu that stores nothing.
    expect(() =>
      parseSection({
        id: 'salary',
        titleKey: 'section.salary.title',
        appliesTo: ['ITR-1'],
        canBeEmpty: true,
        fields: [{ id: 'capacity', labelKey: 'q.capacity', kind: 'choice' }],
      }),
    ).toThrow(/options/i);
  });

  it('refuses a section that does not say whether it can be empty', () => {
    expect(() =>
      parseSection({
        id: 'salary',
        titleKey: 'section.salary.title',
        appliesTo: ['ITR-1'],
        fields: [],
      }),
    ).toThrow(/can be empty/i);
  });

  it('lets every section but the details be confirmed empty', () => {
    expect(SECTION_IDS.filter((id) => !loadSection(id).canBeEmpty)).toEqual(['details']);
  });

  it('loads a known format and rejects an unknown one', () => {
    expect(loadSection('details').fields.find((field) => field.id === 'mobile')?.format).toBe('mobile');
    expect(() =>
      parseSection({
        id: 'details',
        titleKey: 'section.details.title',
        appliesTo: ['ITR-1'],
        canBeEmpty: false,
        fields: [{ id: 'mobile', labelKey: 'q.mobile', kind: 'text', format: 'phone' }],
      }),
    ).toThrow(/format/);
  });
});
