// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Facts } from '../../../../src/ui/scenes/facts';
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

describe('the details identity cards', () => {
  it('groups the screen into six foldable cards, each with an icon and a note', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const cards = [...container.querySelectorAll('.details-card')];

    expect(screen.getByRole('heading', { name: /^about you$/i })).toBeTruthy();
    expect(cards.map((card) => card.getAttribute('data-card'))).toEqual([
      'pan',
      'permanent',
      'contact',
      'address',
      'bank',
      'declaration',
    ]);
    for (const card of cards) {
      expect(card.querySelector('.details-card__icon .icon')).toBeTruthy();
      expect(card.querySelector('.details-card__note')?.textContent).toBeTruthy();
      expect(card.querySelector('.details-card__toggle')).toBeTruthy();
      expect(card.querySelector('.details-card__body')?.hasAttribute('hidden')).toBe(true);
    }
    for (const toggle of container.querySelectorAll('.details-card__toggle')) {
      fireEvent.click(toggle);
    }
    expect(screen.getByRole('heading', { name: copy('section.details.card.pan') })).toBeTruthy();
    expect(screen.getByRole('heading', { name: copy('section.details.group.you') })).toBeTruthy();
  });

  it('accepts embedded facts and one disabled continue action', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        intro={<div data-testid="about-facts">Facts</div>}
        continueDisabled
        continueHint="facts.needAnswers"
      />,
    );

    expect(screen.getByTestId('about-facts')).toBeTruthy();
    expect(container.querySelector('.section__next')?.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(copy('facts.needAnswers'))).toBeTruthy();
  });

  it('keeps embedded fact controls interactive', () => {
    const onChange = vi.fn();
    render(
      <Section
        spec={loadSection('details')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        intro={<Facts facts={null} onChange={onChange} onNext={vi.fn()} embedded />}
      />,
    );

    fireEvent.click(screen.getByLabelText(/crypto or virtual assets/i));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ stops: ['crypto'] }));
  });

  it('keeps the PAN input and its helper line inside the PAN card', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const panCard = container.querySelector('[data-card="pan"]');

    expect(panCard?.querySelector('[data-field="pan"] input')).toBeTruthy();
    expect(panCard?.textContent).toContain(copy('section.details.panHelper'));
  });

  it('puts the three name fields in one row under the shared Name label', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const row = container.querySelector('[data-card="permanent"] .details-card__name-row');

    expect(row?.querySelectorAll('input')).toHaveLength(3);
    expect(row?.textContent).toContain(copy('section.details.nameRow'));
    expect(row?.textContent).toContain(copy('section.details.nameHint'));
  });

  it('shows the date-of-birth helper line', () => {
    render(<Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByText(copy('section.details.dobHint'))).toBeTruthy();
  });

  it('shows Details Added only when the card’s required answers are complete', () => {
    const { container, rerender } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    expect(container.querySelectorAll('.details-card__badge')).toHaveLength(0);

    rerender(
      <Section
        spec={loadSection('details')}
        values={{
          firstName: 'Ravi',
          lastName: 'Sharma',
          dob: '1990-01-15',
          fatherName: 'Suresh Sharma',
        }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    const permanent = container.querySelector('[data-card="permanent"]');
    expect(permanent?.querySelector('.details-card__badge')?.textContent).toContain(
      copy('section.details.badge'),
    );
    expect(container.querySelectorAll('.details-card__badge')).toHaveLength(1);
  });

  it('keeps the PAN card incomplete until the revised-return facts are given', () => {
    const { container, rerender } = render(
      <Section
        spec={loadSection('details')}
        values={{ pan: 'ABCPE1234F', revised: 'yes' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-card="pan"] .details-card__badge')).toBeNull();

    rerender(
      <Section
        spec={loadSection('details')}
        values={{
          pan: 'ABCPE1234F',
          revised: 'yes',
          originalAckNumber: '123456789012345',
          originalFiledDate: '2026-07-15',
        }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-card="pan"] .details-card__badge')).toBeTruthy();
  });

  it('never marks the optional bank card as added', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{
          bankRows: [
            {
              bankName: 'HDFC Bank',
              accountNumber: '1234567890',
              ifsc: 'HDFC0001234',
              accountType: 'SB',
            },
          ],
        }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-card="bank"] .details-card__badge')).toBeNull();
  });

  it('folds a card closed and open again', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const card = container.querySelector('[data-card="contact"]') as HTMLElement;
    const toggle = card.querySelector('.details-card__toggle') as HTMLButtonElement;
    const body = card.querySelector('.details-card__body') as HTMLElement;

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(body.hidden).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(body.hidden).toBe(false);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(body.hidden).toBe(true);
  });

  it('opens every card when Continue finds a missing answer', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    expect(
      [...container.querySelectorAll('.details-card__body')].every(
        (body) => (body as HTMLElement).hidden,
      ),
    ).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    expect(
      [...container.querySelectorAll('.details-card__body')].every(
        (body) => !(body as HTMLElement).hidden,
      ),
    ).toBe(true);
  });

  it('renders each bank account in its own card with a header and remove control', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{
          bankRows: [
            { bankName: 'HDFC Bank', accountNumber: '1234567890', ifsc: 'HDFC0001234', accountType: 'SB' },
            { bankName: 'ICICI Bank', accountNumber: '0987654321', ifsc: 'ICIC0001234', accountType: 'CA' },
          ],
        }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    const cards = container.querySelectorAll('.section__bank-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].querySelector('[data-field="bankName"]')).toBeTruthy();
    expect(cards[0].querySelector('[data-field="accountNumber"]')).toBeTruthy();
    expect(cards[0].querySelector('[data-field="ifsc"]')).toBeTruthy();
  });

  it('offers an outlined add-another-account button below the bank cards', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    expect(screen.getByRole('button', { name: /add another bank account/i })).toBeTruthy();
  });
});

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

  it('shows the revised-return fields only after Yes is chosen', () => {
    const { container, rerender } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    expect(container.querySelector('[data-field="originalAckNumber"]')).toBeNull();
    expect(container.querySelector('[data-field="originalFiledDate"]')).toBeNull();

    rerender(
      <Section
        spec={loadSection('details')}
        values={{ revised: 'yes' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-field="originalAckNumber"]')).toBeTruthy();
    expect(container.querySelector('[data-field="originalFiledDate"]')).toBeTruthy();

    rerender(
      <Section
        spec={loadSection('details')}
        values={{ revised: 'no' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(container.querySelector('[data-field="originalAckNumber"]')).toBeNull();
    expect(container.querySelector('[data-field="originalFiledDate"]')).toBeNull();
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
