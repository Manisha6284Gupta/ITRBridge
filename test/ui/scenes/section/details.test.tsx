// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Section } from '../../../../src/ui/scenes/section';
import {
  buildManualInputs,
  readyToCompile,
  type ManualAnswers,
} from '../../../../src/ui/session/answers';
import { copy } from '../../../../src/ui/session/copy';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

const COMPLETE: ManualAnswers = {
  pan: 'ABCPE1234F',
  revised: 'no',
  firstName: 'Ravi',
  middleName: 'K',
  lastName: 'Sharma',
  dob: '1990-01-15',
  email: 'ravi@example.com',
  mobile: '9876543210',
  residenceNo: '12',
  localityOrArea: 'Kothrud',
  cityOrTownOrDistrict: 'Pune',
  state: 'Maharashtra',
  pinCode: '411038',
  bankName: 'HDFC Bank',
  bankAccountNumber: '1234567890',
  bankIfsc: 'HDFC0001234',
  bankAccountType: 'SB',
  fatherName: 'Suresh Sharma',
  capacity: 'S',
  place: 'Pune',
  employerName: 'Acme Systems Pvt Ltd',
  grossSalary: 120000000,
};

describe('the details section', () => {
  it('writes the mobile it was given, not a zero', () => {
    expect(buildManualInputs(COMPLETE).manualIdentity?.mobile).toBe('9876543210');
  });

  it('leaves the return unbuildable when the mobile is missing, rather than writing 0', () => {
    expect(readyToCompile(COMPLETE)).toBe(true);
    expect(readyToCompile({ ...COMPLETE, mobile: undefined })).toBe(false);
  });

  it('offers the states as names, never codes', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const state = container.querySelector('[data-field="state"] select') as HTMLSelectElement;

    expect([...state.options].map((option) => option.value)).toContain('Maharashtra');
    expect([...state.options].map((option) => option.value)).not.toContain('27');
  });

  it('turns the chosen state into the code the form expects', () => {
    expect(buildManualInputs(COMPLETE).manualIdentity?.address?.stateCode).toBe('19');
  });

  it('writes the PIN and the bank the person typed', () => {
    const identity = buildManualInputs(COMPLETE).manualIdentity;

    expect(identity?.address?.pinCode).toBe('411038');
    expect(identity?.banks?.[0]).toMatchObject({
      accountNumber: '1234567890',
      ifsc: 'HDFC0001234',
      accountType: 'SB',
      useForRefund: true,
    });
  });

  it('writes several bank accounts and marks the first for the refund', () => {
    const identity = buildManualInputs({
      ...COMPLETE,
      bankRows: [
        { bankName: 'HDFC Bank', accountNumber: '1234567890', ifsc: 'HDFC0001234', accountType: 'SB' },
        { bankName: 'ICICI Bank', accountNumber: '0987654321', ifsc: 'ICIC0001234', accountType: 'CA' },
      ],
    }).manualIdentity;

    expect(identity?.banks).toHaveLength(2);
    expect(identity?.banks?.[0].useForRefund).toBe(true);
    expect(identity?.banks?.[1].useForRefund).toBe(false);
  });

  it('refuses a partial bank row instead of dropping it', () => {
    expect(() =>
      buildManualInputs({ ...COMPLETE, bankRows: [{ bankName: 'HDFC Bank' }] }),
    ).toThrow(/Bank account/);
  });

  it('blocks a partial bank row on the screen', () => {
    render(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [{ bankName: 'HDFC Bank' }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/please fill in/i).textContent).toContain(
      copy('q.bankAccountNumber'),
    );
  });

  it('writes the middle name when it was given', () => {
    expect(buildManualInputs(COMPLETE).manualIdentity?.name).toEqual({
      first: 'Ravi',
      middle: 'K',
      last: 'Sharma',
    });
  });

  it('refuses a state that is not on the list instead of writing a wrong code', () => {
    expect(() => buildManualInputs({ ...COMPLETE, state: 'Atlantis' })).toThrow(/unknown state/i);
  });

  it('writes the mobile and the PIN into the file, not a placeholder', async () => {
    const result = await compilePipeline(buildManualInputs(COMPLETE, '2026-07-01'), ALL_PLUGINS);
    const root = (result.forms.new.json as { ITR: { ITR1: Record<string, any> } }).ITR.ITR1;

    expect(root.PersonalInfo.Address.MobileNo).toBe(9876543210);
    expect(root.PersonalInfo.Address.PinCode).toBe(411038);
  });

  it('asks for the declaration date only an ITR-3 carries', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const input = container.querySelector(
      '[data-field="declarationDate"] input',
    ) as HTMLInputElement | null;

    expect(input?.type).toBe('date');
    expect(loadSection('details').fields.find((field) => field.id === 'declarationDate')?.appliesTo).toEqual([
      'ITR-3',
    ]);
  });

  it('passes the typed declaration date to the declaration block', () => {
    expect(
      buildManualInputs({ ...COMPLETE, declarationDate: '2026-08-15' }).verification,
    ).toMatchObject({ date: '2026-08-15' });
  });

  it('blocks a revised return until the acknowledgement and date are given', () => {
    expect(readyToCompile({ ...COMPLETE, revised: 'yes' })).toBe(false);
    expect(readyToCompile({
      ...COMPLETE,
      revised: 'yes',
      originalAckNumber: '123456789012345',
      originalFiledDate: '2026-07-15',
    })).toBe(true);
    expect(readyToCompile({ ...COMPLETE, revised: 'yes', originalAckNumber: '123' })).toBe(false);
  });

  it('passes the revised-return facts to the engine', () => {
    const inputs = buildManualInputs({
      ...COMPLETE,
      revised: 'yes',
      originalAckNumber: '123456789012345',
      originalFiledDate: '2026-07-15',
    });
    expect(inputs.revisedReturn).toEqual({
      originalAckNumber: '123456789012345',
      originalFiledOn: '2026-07-15',
    });
  });

  it('names the missing revised-return facts on the screen', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ ...COMPLETE, revised: 'yes' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector('.section__next') as HTMLButtonElement);
    expect(container.querySelector('.section__hint')?.textContent).toMatch(/Acknowledgement number of the original return/i);
  });
});
