import { describe, expect, it } from 'vitest';
import { buildManualInputs, type ManualAnswers } from '../../../src/ui/session/answers';
import { sectionIssues } from '../../../src/ui/session/checks';
import type { SectionId } from '../../../src/ui/session/sections';

const base = (over: Partial<ManualAnswers> = {}): ManualAnswers => ({
  pan: 'ABCPE1234F',
  firstName: 'Ravi',
  lastName: 'Sharma',
  employerName: 'Acme Systems',
  grossSalary: 1_200_000_00,
  ...over,
});

function bad(id: SectionId, answers: ManualAnswers, fieldId: string | null, message?: string): void {
  const issues = sectionIssues(id, answers);
  expect(issues.length).toBeGreaterThan(0);
  expect(issues[0].fieldId).toBe(fieldId);
  if (message !== undefined) expect(issues[0].message).toBe(message);
}

function good(id: SectionId, answers: ManualAnswers): void {
  expect(sectionIssues(id, answers)).toEqual([]);
}

const bank = (over: Record<string, unknown> = {}) => ({
  bankName: 'HDFC Bank',
  accountNumber: '12345678901',
  ifsc: 'HDFC0000001',
  accountType: 'SB' as const,
  accountConfirmed: true,
  ...over,
});

describe('details checks', () => {
  it('asks for a 15-digit acknowledgement and a filed date on a revised return', () => {
    bad('details', base({ revised: 'yes' }), 'originalAckNumber',
      'A revised return needs the 15-digit acknowledgement number of the original return.');
    bad('details', base({ revised: 'yes', originalAckNumber: '12345' }), 'originalAckNumber');
    bad('details', base({ revised: 'yes', originalAckNumber: '123456789012345' }), 'originalFiledDate',
      'A revised return needs the date the original return was filed.');
    good('details', base({
      revised: 'yes',
      originalAckNumber: '123456789012345',
      originalFiledDate: '2026-07-01',
    }));
  });

  it('checks every bank row', () => {
    bad('details', base({
      bankRows: [bank(), bank({ accountNumber: '12345678901' })],
    }), 'bankRows.1.accountNumber');
    bad('details', base({ bankRows: [bank({ bankName: undefined })] }), 'bankRows.0.bankName');
    bad('details', base({ bankRows: [bank({ ifsc: undefined })] }), 'bankRows.0.ifsc');
    bad('details', base({ bankRows: [bank({ accountType: undefined })] }), 'bankRows.0.accountType');
    bad('details', base({ bankRows: [bank({ accountConfirmed: false })] }), 'bankRows.0.confirmAccountNumber');
    bad('details', base({ bankRows: [bank({ accountNumber: '00000000000' })] }), 'bankRows.0.accountNumber');
    bad('details', base({ bankRows: [bank({ bankName: 'x'.repeat(126) })] }), 'bankRows.0.bankName');
    bad('details', base({ bankRows: [bank({ accountNumber: 'x'.repeat(21) })] }), 'bankRows.0.accountNumber');
    good('details', base({ bankRows: [bank()] }));
  });
});

describe('salary checks', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    employerName: 'Employer 1', grossSalary: 1_200_000_00, tds: 0, ...over,
  });

  it('needs the PAN from Your details when a salary row exists', () => {
    bad('salary', base({ pan: undefined, salaryRows: [row()] }), 'pan',
      'A salary certificate needs the PAN from Your details.');
    good('salary', base({ salaryRows: [row()] }));
  });

  it('leaves an untouched salary section alone', () => {
    good('salary', base({ pan: undefined, employerName: undefined, grossSalary: undefined }));
  });

  it('needs a TAN when tax was deducted and a name and gross salary on each row', () => {
    bad('salary', base({ salaryRows: [row({ tds: 100 })] }), 'salaryRows.0.employerTan');
    bad('salary', base({ salaryRows: [row({ employerName: undefined })] }), 'salaryRows.0.employerName');
    bad('salary', base({ salaryRows: [row({ grossSalary: undefined })] }), 'salaryRows.0.grossSalary');
  });

  it('names the employer and both amounts when retirement exemptions pass the section-10 total', () => {
    const answers = base({ salaryRows: [row({ exemptions: 0, retirementExemptions: 5_000_000_00 })] });
    bad('salary', answers, 'salaryRows.0.retirementExemptions',
      'Employer 1: retirement exemptions (₹50,00,000) are more than the section-10 total (₹0). '
      + 'Raise the section-10 total to at least ₹50,00,000.');
    good('salary', base({ salaryRows: [row({ exemptions: 5_000_000_00, retirementExemptions: 5_000_000_00 })] }));
    const named = base({
      salaryRows: [row({ employerName: 'Acme Systems Pvt Ltd', exemptions: 0, retirementExemptions: 5_000_000_00 })],
    });
    bad('salary', named, 'salaryRows.0.retirementExemptions',
      'Acme Systems Pvt Ltd: retirement exemptions (₹50,00,000) are more than the section-10 total (₹0). '
      + 'Raise the section-10 total to at least ₹50,00,000.');
  });

  it('needs basic plus DA for employer NPS and for a personal NPS answer', () => {
    bad('salary', base({ salaryRows: [row({ employerNps: 100_00 })], basicPlusDa: undefined }), 'basicPlusDa');
    bad('salary', base({ nps: 100_00, basicPlusDa: undefined }), 'basicPlusDa');
    good('salary', base({
      salaryRows: [row({ employerNps: 100_00, natureOfEmployment: 'PE' })],
      nps: 100_00,
      basicPlusDa: 6_000_000_00,
    }));
  });

  it('refuses government and private employer NPS in one return', () => {
    const mixed = base({
      basicPlusDa: 12_000_000_00,
      salaryRows: [
        row({ employerName: 'Gov', employerNps: 100_00, natureOfEmployment: 'CGOV' }),
        row({ employerName: 'Pvt', employerNps: 100_00, natureOfEmployment: 'PE' }),
      ],
    });
    expect(sectionIssues('salary', mixed).map((issue) => issue.message)).toContain(
      'This version cannot mix government and private employer NPS in one return; use the papers path or one employer.',
    );
    good('salary', base({
      basicPlusDa: 12_000_000_00,
      salaryRows: [
        row({ employerName: 'Gov', employerNps: 100_00, natureOfEmployment: 'CGOV' }),
        row({ employerName: 'Gov 2', employerNps: 100_00, natureOfEmployment: 'SGOV' }),
      ],
    }));
  });

  it('treats a missing employer nature on ITR-1 as unknown, not private (old saved rows)', () => {
    good('salary', base({
      salaryRows: [row({ employerNps: 100_00 })],
      nps: 100_00,
      basicPlusDa: 6_000_000_00,
    }));
  });
});

describe('house property checks', () => {
  const house = (over: Record<string, unknown> = {}) => ({
    type: 'self_occupied' as const, addrDetail: '12 Main Road', city: 'Pune', state: 'Maharashtra', share: 100, ...over,
  });

  it('points a co-owner or loan row at a real property', () => {
    bad('house', base({ house: [house()], houseCoOwners: [{ property: 2 }] }), 'houseCoOwners.0.property');
    bad('house', base({ house: [house()], houseLoans: [{ property: 2 }] }), 'houseLoans.0.property');
  });

  it('checks co-owner name, share and PAN', () => {
    bad('house', base({ house: [house({ share: 60 })], houseCoOwners: [{ property: 1, share: 40 }] }),
      'houseCoOwners.0.name');
    bad('house', base({ house: [house({ share: 60 })], houseCoOwners: [{ property: 1, name: 'A', share: 100 }] }),
      'houseCoOwners.0.share');
    bad('house', base({ house: [house({ share: 60 })], houseCoOwners: [{ property: 1, name: 'A', share: 0 }] }),
      'houseCoOwners.0.share');
    bad('house', base({ house: [house()], houseCoOwners: [{ property: 0 }] }), 'houseCoOwners.0.property');
    bad('house', base({ house: [house({ share: 60 })], houseCoOwners: [{ property: 1, name: 'A', share: 40, pan: 'BAD' }] }),
      'houseCoOwners.0.pan');
  });

  it('checks the own share and the 100% total', () => {
    bad('house', base({ house: [house({ share: undefined })], houseCoOwners: [{ property: 1, name: 'A', share: 40 }] }),
      'house.0.share');
    bad('house', base({ house: [house({ share: 0 })] }), 'house.0.share');
    bad('house', base({ house: [house({ share: 60 })] }), 'house.0.share');
    bad('house', base({ house: [house({ share: 50 })], houseCoOwners: [{ property: 1, name: 'A', share: 30 }] }),
      'house.0.share');
    good('house', base({ house: [house({ share: 60 })], houseCoOwners: [{ property: 1, name: 'A', share: 40 }] }));
  });

  it('checks loan fields, amounts and the interest total', () => {
    bad('house', base({ house: [house()], houseLoans: [{ property: 1 }] }), 'houseLoans.0.lenderType');
    bad('house', base({ house: [house()], houseLoans: [{
      property: 1, lenderType: 'B', lenderName: 'Bank', accountNo: 'A1', date: '2020-01-01',
    }] }), 'houseLoans.0', 'Property 1, home loan 1: enter the total loan, outstanding amount and interest.');
    bad('house', base({ house: [house({ interestPaid: 100 })], houseLoans: [{
      property: 1, lenderType: 'B', lenderName: 'Bank', accountNo: 'A1', date: '2020-01-01',
      totalLoan: 1_000_000_00, outstanding: 500_000_00, interest: 200_00, qualifiesFor2L: 'yes',
    }] }), 'house.0.interestPaid');
  });

  it('keeps the message houseProblem already refuses', () => {
    bad('house', base({ house: [{ addrDetail: '12 Main Road', city: 'Pune', state: 'Maharashtra', share: 100 }] }),
      'house.0.type', 'Property 1: choose whether this is the home you live in or a let-out property.');
  });

  it('keeps the stricter houseProblem message for a three-decimal share', () => {
    const issues = sectionIssues('house', base({
      house: [house({ share: 33.333 })],
      houseCoOwners: [{ property: 1, name: 'A', share: 66.667 }],
    }));
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('house.0.share');
    expect(issues[0].message).toMatch(/two decimals/);
  });

  it('shows one message when a loan amount is missing', () => {
    const issues = sectionIssues('house', base({
      house: [house()],
      houseLoans: [{ property: 1, lenderType: 'B', lenderName: 'Bank', accountNo: 'A1', date: '2020-01-01' }],
    }));
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('houseLoans.0');
    expect(issues[0].message).toMatch(/total loan/);
  });
});

describe('other source checks', () => {
  it('needs a kind before an amount', () => {
    bad('other', base({ otherRows: [{ amount: 100_00 }] }), 'otherRows.0.kind',
      'Other income needs a kind before it can be written.');
    good('other', base({ otherRows: [{ kind: 'savings', amount: 100_00 }] }));
  });

  it('needs basic plus DA for personal NPS', () => {
    bad('other', base({ nps: 100_00, basicPlusDa: undefined }), 'basicPlusDa');
    good('other', base({ nps: 100_00, basicPlusDa: 6_000_000_00 }));
  });

  it('refuses a zero or negative amount on an other-income row, and keeps a positive one', () => {
    bad('other', base({ otherRows: [{ kind: 'savings', amount: 0 }] }), 'otherRows.0.amount',
      'Other income row 1: the amount must be more than zero. Enter an amount or remove the row.');
    bad('other', base({ otherRows: [{ kind: 'savings', amount: -5 }] }), 'otherRows.0.amount',
      'Other income row 1: the amount must be more than zero. Enter an amount or remove the row.');
    good('other', base({ otherRows: [{ kind: 'savings', amount: 100_00 }] }));
  });

  it('needs the name and a known ISIN on a share sale', () => {
    bad('shares', base({ shareSales: [{ sellValue: 100_00 }] }), 'shareSales.0.name');
    bad('shares', base({ shareSales: [{ name: 'Unknown Company', sellValue: 100_00 }] }), 'shareSales.0.name');
    good('shares', base({ shareSales: [{ name: 'Infosys Limited', sellValue: 100_00 }] }));
  });
});

describe('savings checks', () => {
  it('needs who was treated and which disease for 80DDB', () => {
    bad('savings', base({ savings80DdbAmount: 100_00 }), 'savings80DdbUserType');
    bad('savings', base({ savings80DdbAmount: 100_00, savings80DdbUserType: '1' }), 'savings80DdbDisease');
    good('savings', base({
      savings80DdbAmount: 100_00, savings80DdbUserType: '1', savings80DdbDisease: 'a',
    }));
  });

  it('needs the donee fields and a six-digit PIN on a donation', () => {
    bad('savings', base({ donations: [{ cash: 100_00 }] }), 'donations.0.doneeName');
    bad('savings', base({ donations: [{
      doneeName: 'Trust', doneePan: 'ABCDE1234F', addrDetail: '1 Road', city: 'Pune',
      state: 'Maharashtra', category: '100', cash: 100_00,
    }] }), 'donations.0.pinCode');
    good('savings', base({ donations: [{
      doneeName: 'Trust', doneePan: 'ABCDE1234F', addrDetail: '1 Road', city: 'Pune',
      state: 'Maharashtra', pinCode: '411038', category: '100', cash: 100_00,
    }] }));
  });
});

describe('business checks', () => {
  const business = {
    businessKind: '44AD' as const,
    businessName: 'Shop',
    businessNature: '02003',
    businessTurnover: 10_000_000_00,
    businessProfit: 900_000_00,
  };

  it('refuses books and both-zero facts', () => {
    bad('business', base({ ...business, businessKind: 'books' }), 'businessKind');
    bad('business', base({ businessKind: '44AD' }), 'businessTurnover');
    bad('business', base({ businessKind: '44AD', businessTurnover: 0, businessProfit: 0 }), 'businessTurnover');
    bad('business', base({ ...business, businessTurnover: 0, businessProfit: 0 }), 'businessTurnover');
  });

  it('keeps cash within turnover and names both amounts', () => {
    const answers = base({ ...business, businessCash: 11_000_000_00 });
    bad('business', answers, 'businessCash',
      'Cash receipts (₹1,10,00,000) cannot be more than the money received in total (₹1,00,00,000).');
    good('business', base({ ...business, businessCash: 100_00 }));
  });

  it('refuses profit above turnover and names both amounts', () => {
    // 44AD: ₹10,000 received, ₹11,000 declared profit.
    bad('business', base({ ...business, businessTurnover: 1_000_000, businessProfit: 1_100_000 }),
      'businessProfit',
      'The profit you are declaring (₹11,000) cannot be more than the money received (₹10,000).');
    // Equal is allowed.
    good('business', base({ ...business, businessTurnover: 1_000_000, businessProfit: 1_000_000 }));
    // 44ADA: the same maximum applies.
    bad('business', base({
      ...business, businessKind: '44ADA', businessNature: '14001',
      businessTurnover: 1_000_000, businessProfit: 1_100_000,
    }), 'businessProfit',
    'The profit you are declaring (₹11,000) cannot be more than the money received (₹10,000).');
    good('business', base({
      ...business, businessKind: '44ADA', businessNature: '14001',
      businessTurnover: 1_000_000, businessProfit: 1_000_000,
    }));
    // One paise above the turnover is refused.
    bad('business', base({
      ...business, businessTurnover: 1_000_000, businessProfit: 1_000_001,
    }), 'businessProfit');
  });

  it('checks the name, nature, profit floor and turnover cap', () => {
    bad('business', base({ ...business, businessName: '' }), 'businessName');
    bad('business', base({ ...business, businessNature: undefined }), 'businessNature');
    bad('business', base({ ...business, businessNature: 'MANUFACTURING' }), 'businessNature');
    bad('business', base({ ...business, businessProfit: 100_00 }), 'businessProfit');
    bad('business', base({ ...business, businessTurnover: 500_000_000_00, businessProfit: 40_000_000_00 }),
      'businessTurnover');
  });

  it('names the entered receipts and the applicable cap when above the presumptive limit', () => {
    const capMessage = (entered: string, limit: string) =>
      `The receipts you entered (${entered}) are above the 44AD/44ADA presumptive limit (${limit}). That case needs the full business return, and this version does not build it yet. Nothing was built.`;
    // 44AD, cash within the 5% share → ₹3 crore cap.
    bad('business', base({ ...business, businessTurnover: 4_000_000_000, businessProfit: 2_400_000_00 }),
      'businessTurnover', capMessage('₹4,00,00,000', '₹3,00,00,000'));
    // 44AD, cash above the 5% share → ₹2 crore cap.
    bad('business', base({
      ...business, businessTurnover: 3_000_000_000, businessCash: 1_000_000_000, businessProfit: 2_000_000_00,
    }), 'businessTurnover', capMessage('₹3,00,00,000', '₹2,00,00,000'));
    // 44ADA, cash 0 → ₹75 lakh cap.
    bad('business', base({
      ...business, businessKind: '44ADA', businessNature: '14001', businessTurnover: 1_000_000_000,
      businessProfit: 5_000_000_00,
    }), 'businessTurnover', capMessage('₹1,00,00,000', '₹75,00,000'));
  });
});

describe('loss checks', () => {
  it('needs every row field and a positive amount', () => {
    bad('losses', base({ losses: [{}] }), 'losses.0.head');
    bad('losses', base({ losses: [{ head: 'HP', fromAy: '2024-25', amount: 0, filedOn: '2025-07-01' }] }),
      'losses.0.amount');
  });

  it('needs a business for a carried-forward business loss', () => {
    bad('losses', base({ losses: [{
      head: 'BusProfExclSpecProf', fromAy: '2024-25', amount: 100_00, filedOn: '2025-07-01',
    }] }), 'businessKind');
    good('losses', base({ businessKind: '44AD', losses: [{
      head: 'BusProfExclSpecProf', fromAy: '2024-25', amount: 100_00, filedOn: '2025-07-01',
    }] }));
  });
});

describe('TDS and TCS checks', () => {
  it('needs the TDS row fields and refuses a bare other-TDS amount', () => {
    bad('paid', base({ tdsRows: [{ deductorName: 'Bank' }] }), 'tdsRows.0.deductorTan');
    bad('paid', base({ otherTds: 100_00 }), 'otherTds');
    good('paid', base({ tdsRows: [{
      deductorName: 'Bank', deductorTan: 'MUMA12345B', section: '94A',
      grossAmount: 100_00, tdsAmount: 10_00, year: '2025-26',
    }] }));
  });

  it('needs the TCS row fields and refuses a bare TCS amount', () => {
    bad('paid', base({ tcsRows: [{ collectorName: 'Bank' }] }), 'tcsRows.0.collectorTan');
    bad('paid', base({ tcs: 100_00 }), 'tcs');
  });

  it('needs the advance and self-assessment challan fields', () => {
    bad('paid', base({ advanceRows: [{ amount: 10_000_00 }] }), 'advanceRows.0.bsrCode');
    bad('paid', base({ selfAssessmentRows: [{ amount: 10_000_00, bsrCode: '1234567' }] }),
      'selfAssessmentRows.0.serial');
    good('paid', base({
      advanceRows: [{ amount: 10_000_00, bsrCode: '1234567', serial: '1', date: '2026-01-15' }],
      selfAssessmentRows: [{ amount: 5_000_00, bsrCode: '7654321', serial: '2', date: '2026-03-01' }],
    }));
  });
});

describe('one rule, two places', () => {
  function thrown(answers: ManualAnswers): string {
    try {
      buildManualInputs(answers, '2026-07-01');
    } catch (error) {
      return (error as Error).message;
    }
    throw new Error('buildManualInputs did not refuse the bad answer set');
  }

  it('throws the same first message as the salary retirement check', () => {
    const answers = base({ salaryRows: [{
      employerName: 'Employer 1', grossSalary: 1_200_000_00, tds: 0,
      exemptions: 0, retirementExemptions: 5_000_000_00,
    }] });
    expect(thrown(answers)).toBe(sectionIssues('salary', answers)[0].message);
  });

  it('throws the same first message as the business check', () => {
    const answers = base({ businessKind: 'books' });
    expect(thrown(answers)).toBe(sectionIssues('business', answers)[0].message);
  });
});

const FACTS = {
  business: false,
  professional: false,
  salary: false,
  house: 0,
  shares: false,
  carriedLoss: false,
} as const;

describe('facts that require a section', () => {
  it('refuses an empty business section when the facts say there is business income', () => {
    const issues = sectionIssues('business', base(), { ...FACTS, business: true });
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('businessKind');
    expect(issues[0].message).toBe(
      'You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.',
    );
    expect(sectionIssues('business', base(), FACTS)).toEqual([]);
  });

  it('refuses an empty business section for a professional too', () => {
    const issues = sectionIssues('business', base(), { ...FACTS, professional: true });
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('businessKind');
    expect(issues[0].message).toBe(
      'You said you have business or professional income, but the business screen has no answer. Fill it in, or go back and change that fact.',
    );
    expect(sectionIssues('business', base(), { ...FACTS, business: 'unsure' })).toEqual([]);
  });

  it('refuses an empty salary screen when the facts say there is a salary', () => {
    const empty: ManualAnswers = { pan: 'ABCPE1234F' };
    const issues = sectionIssues('salary', empty, { ...FACTS, salary: true });
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('salaryRows');
    expect(issues[0].message).toBe(
      'You said you have a salary or a pension, but the salary screen has no employer. Add one, or go back and change that fact.',
    );
    expect(sectionIssues('salary', empty, FACTS)).toEqual([]);
  });

  it('refuses an empty house screen when About you says how many homes', () => {
    const issues = sectionIssues('house', {}, { ...FACTS, house: 2 });
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('houseProperties');
    expect(issues[0].message).toBe('Fill all 2 property cards, or change the number in About you.');
    expect(sectionIssues('house', {}, FACTS)).toEqual([]);
  });

  it('refuses an empty shares screen when the facts say shares were sold', () => {
    const issues = sectionIssues('shares', {}, { ...FACTS, shares: true });
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('shareSales');
    expect(issues[0].message).toBe(
      'You said you sold shares or mutual funds, but the shares screen has no sale. Add it, or go back and change that fact.',
    );
    expect(sectionIssues('shares', {}, FACTS)).toEqual([]);
    expect(sectionIssues('other', {}, { ...FACTS, shares: true })).toEqual([]);
  });

  it('refuses an empty losses section when the facts say a loss was carried forward', () => {
    const issues = sectionIssues('losses', base(), { ...FACTS, carriedLoss: true });
    expect(issues).toHaveLength(1);
    expect(issues[0].fieldId).toBe('losses');
    expect(issues[0].message).toBe(
      'You said you have a loss carried forward, but the losses screen has no row. Add it, or go back and change that fact.',
    );
    expect(sectionIssues('losses', base(), FACTS)).toEqual([]);
  });
});
