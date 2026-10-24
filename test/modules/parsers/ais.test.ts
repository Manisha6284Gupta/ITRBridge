// Task 14C: AIS reader — CSV/JSON shapes, keyword classification, TDS skipped,
// and loud fallbacks. No public filled AIS sample exists (D26); rows are
// confirmed by the user before they reach the plugin.
import { describe, expect, it } from 'vitest';
import { aisFromCsv, aisFromJson, classifyOtherSource } from '../../../src/modules/parsers/ais';

describe('classifyOtherSource', () => {
  it('maps the common descriptions and drops TDS/TCS', () => {
    expect(classifyOtherSource('Interest from savings bank')).toBe('SAV');
    expect(classifyOtherSource('Interest on fixed deposit')).toBe('IFD');
    expect(classifyOtherSource('Dividend from shares')).toBe('DIV');
    expect(classifyOtherSource('Family pension')).toBe('FAP');
    expect(classifyOtherSource('Interest on income tax refund')).toBe('TAX');
    expect(classifyOtherSource('TDS on salary')).toBeNull();
  });
});

describe('aisFromCsv', () => {
  it('reads income rows and skips TDS', () => {
    const csv = [
      'Information Description,Information Value',
      'Interest from savings bank,"5,000"',
      'Interest from fixed deposit,"12,000"',
      'Dividend from shares,"3,000"',
      'Family pension,"9,000"',
      'TDS on salary,"1,000"',
    ].join('\n');
    const result = aisFromCsv(csv);
    expect(result.rows).toEqual([
      { nature: 'SAV', amount: 500_000, description: 'Interest from savings bank', source: 'ais' },
      { nature: 'IFD', amount: 1_200_000, description: 'Interest from fixed deposit', source: 'ais' },
      { nature: 'DIV', amount: 300_000, description: 'Dividend from shares', source: 'ais' },
      { nature: 'FAP', amount: 900_000, description: 'Family pension', source: 'ais' },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it('falls back loudly when the columns are missing', () => {
    const result = aisFromCsv('foo,bar\n1,2');
    expect(result.rows).toEqual([]);
    expect(result.warnings.some((warning) => /columns/i.test(warning))).toBe(true);
  });
});

describe('aisFromJson', () => {
  it('reads description/value records and ignores TDS', () => {
    const result = aisFromJson([
      { description: 'Interest from savings bank', value: 5000 },
      { informationDescription: 'Dividend from shares', informationValue: '3000' },
      { description: 'TDS on salary', value: 1000 },
    ]);
    expect(result.rows.map((row) => row.nature)).toEqual(['SAV', 'DIV']);
    expect(result.rows.map((row) => row.amount)).toEqual([500_000, 300_000]);
  });

  it('warns when no row can be recognised', () => {
    const result = aisFromJson({ hello: 'world' });
    expect(result.rows).toEqual([]);
    expect(result.warnings.some((warning) => /no income rows/i.test(warning))).toBe(true);
  });
});
