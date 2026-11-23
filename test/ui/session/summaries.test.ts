import { describe, expect, it } from 'vitest';
import { sectionSummary } from '../../../src/ui/session/summaries';
import { emptySession, type SessionState } from '../../../src/ui/session/store';

const session = (answers: SessionState['answers']): SessionState => ({
  ...emptySession(),
  answers,
});

describe('sectionSummary', () => {
  it('names the employer and the salary', () => {
    expect(
      sectionSummary(
        session({
          salaryRows: [{ employerName: 'Acme Systems', grossSalary: 120_000_000 }],
        }),
        'salary',
      ),
    ).toBe('Acme Systems · ₹12,00,000');
  });

  it('counts several employers', () => {
    expect(
      sectionSummary(
        session({
          salaryRows: [
            { employerName: 'Acme', grossSalary: 60_000_000 },
            { employerName: 'Beta', grossSalary: 60_000_000 },
          ],
        }),
        'salary',
      ),
    ).toBe('2 employers · ₹12,00,000');
  });

  it('says nothing for a section with no answers', () => {
    expect(sectionSummary(emptySession(), 'salary')).toBeUndefined();
    expect(sectionSummary(emptySession(), 'savings')).toBeUndefined();
  });

  it('shows the person, the PAN and the bank count on Details', () => {
    expect(
      sectionSummary(
        session({
          firstName: 'Ravi',
          lastName: 'Sharma',
          pan: 'ABCPE1234F',
          bankRows: [{ bankName: 'HDFC', accountNumber: '1234', ifsc: 'HDFC0001234' }],
        }),
        'details',
      ),
    ).toBe('Ravi Sharma · ABCPE1234F · 1 account');
  });
});
