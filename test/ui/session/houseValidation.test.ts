import { describe, expect, it } from 'vitest';
import { houseProblem } from '../../../src/ui/session/houseValidation';

const property = {
  type: 'let_out' as const,
  rent: 1_000_000,
  municipalTaxes: 0,
  addrDetail: 'Flat 1',
  city: 'Pune',
  state: 'Maharashtra',
  share: 100,
};

const loan = {
  property: 1,
  lenderType: 'B' as const,
  lenderName: 'HDFC Bank',
  accountNo: 'HL-1',
  date: '2020-01-01',
  totalLoan: 5_000_000,
  outstanding: 4_000_000,
  interest: 1_000_000,
  qualifiesFor2L: 'yes' as const,
};

describe('house page validation', () => {
  it('accepts a complete property and decimal ownership shares', () => {
    expect(houseProblem({ house: [property] })).toBeNull();
    expect(houseProblem({
      house: [{ ...property, share: 33.33 }],
      houseCoOwners: [{ property: 1, name: 'Spouse', share: 66.67 }],
    })).toBeNull();
  });

  it('refuses a missing property type instead of treating it as let-out', () => {
    expect(houseProblem({ house: [{ ...property, type: undefined }] })?.message).toMatch(/choose whether/i);
  });

  it('checks own and co-owner shares on the page', () => {
    expect(houseProblem({
      house: [{ ...property, share: 50 }],
      houseCoOwners: [{ property: 1, name: 'Spouse', share: 40 }],
    })?.message).toMatch(/add to 100/i);
    expect(houseProblem({
      house: [{ ...property, share: 50 }],
    })?.message).toMatch(/add the other co-owner/i);
  });

  it('checks property references and CBDT field limits', () => {
    expect(houseProblem({
      house: [property],
      houseLoans: [{ ...loan, property: 2 }],
    })?.message).toMatch(/choose a property/i);
    expect(houseProblem({
      house: [{ ...property, addrDetail: 'x'.repeat(51) }],
    })?.message).toMatch(/50 characters/i);
    expect(houseProblem({
      house: [property],
      houseLoans: [{ ...loan, accountNo: '0000' }],
    })?.message).toMatch(/valid loan account number/i);
  });

  it('checks loan totals and the property interest total', () => {
    expect(houseProblem({
      house: [property],
      houseLoans: [{ ...loan, outstanding: 6_000_000 }],
    })?.message).toMatch(/outstanding amount/i);
    expect(houseProblem({
      house: [{ ...property, interestPaid: 2_000_000 }],
      houseLoans: [loan],
    })?.message).toMatch(/disagree/i);
  });

  it('requires a self-occupied loan purpose and rejects mixed cap categories', () => {
    expect(houseProblem({
      house: [{ ...property, type: 'self_occupied', rent: 0, interestPaid: 1_000_000 }],
    })?.message).toMatch(/buying or building/i);
    expect(houseProblem({
      house: [
        { ...property, type: 'self_occupied', rent: 0, interestPaid: 1_000_000, loanPurpose: 'buy' },
        { ...property, type: 'self_occupied', rent: 0, interestPaid: 1_000_000, loanPurpose: 'other' },
      ],
    })?.message).toMatch(/mix purchase/i);
    expect(houseProblem({
      house: [{ ...property, type: 'self_occupied', rent: 0, interestPaid: 2_000_000 }],
      houseLoans: [loan, { ...loan, accountNo: 'HL2', qualifiesFor2L: 'no' }],
    })?.message).toMatch(/home loans mix/i);
  });

  it('does not demand the self-occupied cap question for a let-out loan', () => {
    expect(houseProblem({
      house: [property],
      houseLoans: [{ ...loan, qualifiesFor2L: undefined }],
    })).toBeNull();
  });
});
