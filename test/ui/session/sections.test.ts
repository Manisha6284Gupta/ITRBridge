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

  it('parses visibleWhen, requiredWhenPositive and rowRequired only against an earlier field', () => {
    const raw = {
      id: 'details',
      titleKey: 'section.details.title',
      appliesTo: ['ITR-1'],
      canBeEmpty: false,
      fields: [
        { id: 'revised', labelKey: 'q.revised', kind: 'choice', options: [{ value: 'yes', labelKey: 'q.revised.yes' }] },
        { id: 'pan', labelKey: 'q.pan', kind: 'text', visibleWhen: { field: 'revised', equals: 'yes' } },
        { id: 'email', labelKey: 'q.email', kind: 'text', requiredWhenPositive: 'revised' },
        {
          id: 'tdsRows',
          labelKey: 'q.otherTds',
          kind: 'rows',
          rowTitleKey: 'section.paid.anotherTds',
          rowRequired: ['deductorTan'],
          fields: [{ id: 'deductorTan', labelKey: 'q.deductorTan', kind: 'text' }],
        },
      ],
    };
    const spec = parseSection(raw);
    expect(spec.fields[1].visibleWhen).toEqual({ field: 'revised', equals: 'yes' });
    expect(spec.fields[2].requiredWhenPositive).toBe('revised');
    expect(spec.fields[3].rowRequired).toEqual(['deductorTan']);
    expect(() =>
      parseSection({
        ...raw,
        fields: [{ id: 'pan', labelKey: 'q.pan', kind: 'text', visibleWhen: { field: 'email', equals: 'x' } }],
      }),
    ).toThrow(/earlier/);
  });

  it('loads the CBDT name length limits and keeps the middle name optional', () => {
    const fields = loadSection('details').fields;
    expect(fields.find((field) => field.id === 'firstName')?.maxLength).toBe(25);
    const middle = fields.find((field) => field.id === 'middleName');
    expect(middle?.maxLength).toBe(25);
    expect(middle?.required).not.toBe(true);
    expect(fields.find((field) => field.id === 'lastName')?.maxLength).toBe(75);
  });

  it('refuses an invalid maxLength', () => {
    expect(() =>
      parseSection({
        id: 'details',
        titleKey: 'section.details.title',
        appliesTo: ['ITR-1'],
        canBeEmpty: false,
        fields: [{ id: 'pan', labelKey: 'q.pan', kind: 'text', maxLength: 0 }],
      }),
    ).toThrow(/maxLength/);
  });

  it('loads optional empty row groups, decimal shares and property choices', () => {
    const fields = loadSection('house').fields;
    expect(fields.find((field) => field.id === 'houseCoOwners')?.startEmpty).toBe(true);
    expect(fields.find((field) => field.id === 'houseLoans')?.startEmpty).toBe(true);
    expect(
      fields.find((field) => field.id === 'house')?.fields?.find((field) => String(field.id) === 'share')?.decimal,
    ).toBe(true);
    expect(
      fields.find((field) => field.id === 'houseLoans')?.fields?.find((field) => String(field.id) === 'property')?.optionsFrom,
    ).toBe('properties');
  });

  it('starts every tax-paid row group empty so no placeholder row opens', () => {
    const fields = loadSection('paid').fields;
    for (const id of ['tdsRows', 'tcsRows', 'advanceRows', 'selfAssessmentRows']) {
      expect(fields.find((field) => field.id === id)?.startEmpty, id).toBe(true);
    }
  });

  it('loads the known formats and rejects an unknown one', () => {
    expect(loadSection('details').fields.find((field) => field.id === 'mobile')?.format).toBe('mobile');
    expect(loadSection('details').fields.find((field) => field.id === 'pinCode')?.format).toBe('pin');
    expect(
      loadSection('details')
        .fields.find((field) => field.id === 'bankRows')
        ?.fields?.find((field) => String(field.id) === 'ifsc')?.format,
    ).toBe('ifsc');
    expect(
      loadSection('paid')
        .fields.find((field) => field.id === 'tdsRows')
        ?.fields?.find((field) => String(field.id) === 'deductorTan')?.format,
    ).toBe('tan');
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
