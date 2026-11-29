// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compilePipeline } from '../../../../src/core/orchestrator';
import { ALL_PLUGINS } from '../../../../src/forms/plugins';
import { Facts } from '../../../../src/ui/scenes/facts';
import { Section, detailsAreComplete, detailsCardProgress } from '../../../../src/ui/scenes/section';
import {
  buildManualInputs,
  readyToCompile,
  type ManualAnswers,
} from '../../../../src/ui/session/answers';
import { copy } from '../../../../src/ui/session/copy';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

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

const BANK = {
  bankName: 'HDFC Bank',
  accountNumber: '1234567890',
  ifsc: 'HDFC0001234',
  accountType: 'SB' as const,
  accountConfirmed: true,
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

  it('opens a detail card from anywhere on its header', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const card = container.querySelector('[data-card="contact"]') as HTMLElement;
    const head = card.querySelector('.details-card__head') as HTMLElement;
    const body = card.querySelector('.details-card__body') as HTMLElement;

    expect(head.getAttribute('aria-expanded')).toBeNull();
    fireEvent.click(head);
    expect(body.hidden).toBe(false);
    expect(card.querySelector('.details-card__toggle')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('shows the ITR name limits and makes the middle name optional', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    expect(container.querySelector('[data-field="firstName"] input')?.getAttribute('maxlength')).toBe('25');
    expect(container.querySelector('[data-field="middleName"] input')?.getAttribute('maxlength')).toBe('25');
    expect(container.querySelector('[data-field="lastName"] input')?.getAttribute('maxlength')).toBe('75');
    expect((container.querySelector('#section-middleName') as HTMLInputElement).placeholder).toBe(
      copy('section.details.middleNamePlaceholder'),
    );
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

  it('can use the Personal details heading inside About you', () => {
    render(
      <Section
        spec={loadSection('details')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        onBack={vi.fn()}
        titleKey="about.group.details"
        backLabel="about.back"
      />,
    );

    expect(screen.getByRole('heading', { name: 'Personal details' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to About you' })).toBeTruthy();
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

  it('reports required-card progress and opens only the first missing card', () => {
    expect(detailsCardProgress({}, 'ITR-1')).toEqual({ done: 0, total: 5 });
    expect(detailsCardProgress(COMPLETE, 'ITR-1')).toEqual({ done: 5, total: 5 });
    expect(detailsAreComplete(COMPLETE, 'ITR-1')).toBe(true);
    expect(detailsCardProgress({ ...COMPLETE, pan: 'BAD' }, 'ITR-1')).toEqual({ done: 4, total: 5 });
    expect(detailsAreComplete({ ...COMPLETE, pan: undefined }, 'ITR-1')).toBe(false);
    expect(detailsAreComplete({ ...COMPLETE, pan: 'BAD' }, 'ITR-1')).toBe(false);
    expect(detailsAreComplete({ ...COMPLETE, middleName: 'abcdefghijklmnopqrstuvwxyz' }, 'ITR-1')).toBe(false);
    expect(detailsCardProgress({ ...COMPLETE, middleName: 'abcdefghijklmnopqrstuvwxyz' }, 'ITR-1')).toEqual({ done: 4, total: 5 });
    expect(detailsAreComplete({ ...COMPLETE, bankRows: [{ bankName: 'HDFC Bank' }] }, 'ITR-1')).toBe(false);

    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    expect(container.querySelector('[data-card="pan"]')?.getAttribute('data-open')).toBe('yes');
    expect(container.querySelector('[data-card="permanent"]')?.getAttribute('data-open')).toBe('no');
    expect(screen.getByText(/please fill in these before you continue/i)).toBeTruthy();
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

  it('keeps the date-of-birth row to a label, a DD/MM/YYYY field and a calendar button', () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    const row = container.querySelector('[data-field="dob"]');

    expect(row?.querySelector('.section__help')).toBeNull();
    expect((row?.querySelector('#section-dob') as HTMLInputElement).placeholder).toBe(
      copy('section.datePlaceholder'),
    );
    expect(row?.querySelector('.date-field__pick')?.getAttribute('aria-label')).toBe(
      copy('section.chooseDate'),
    );
  });

  it('shows a stored date as DD/MM/YYYY and stores it back as ISO', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ dob: '1990-01-15' }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    const input = container.querySelector('#section-dob') as HTMLInputElement;

    expect(input.value).toBe('15/01/1990');

    fireEvent.change(input, { target: { value: '29/02/1988' } });

    expect(onChange).toHaveBeenCalledWith('dob', '1988-02-29', 'dob');
  });

  it('refuses a date that does not exist', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={onChange} onNext={vi.fn()} />,
    );

    fireEvent.change(container.querySelector('#section-dob') as HTMLInputElement, {
      target: { value: '31/02/1990' },
    });

    expect(screen.getByText(copy('section.badDate'))).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('offers the return type as a two-pill radio group with its helper', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={onChange} onNext={vi.fn()} />,
    );
    const field = container.querySelector('[data-field="revised"]');
    fireEvent.click(container.querySelector('[data-card="pan"] .details-card__head') as HTMLElement);

    expect(field?.textContent).toContain(copy('section.details.returnType'));
    expect(field?.textContent).toContain(copy('section.details.returnTypeHint'));
    expect(screen.getByRole('radiogroup', { name: copy('section.details.returnType') })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    expect(onChange).toHaveBeenCalledWith('revised', 'yes', 'revised');

    fireEvent.keyDown(screen.getByRole('radio', { name: 'No' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('revised', 'yes', 'revised');
  });

  it('shows Details Added only when the card’s required answers are complete', () => {
    const { container, rerender } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    expect(container.querySelectorAll('.details-card__badge')).toHaveLength(6);
    expect(container.querySelector('[data-card="permanent"] .details-card__badge')?.textContent).toContain(
      copy('section.details.required'),
    );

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
      copy('section.details.complete'),
    );
    expect(container.querySelectorAll('.details-card__badge[data-state="complete"]')).toHaveLength(1);
  });

  it('does not mark a malformed required answer as complete', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ ...COMPLETE, pan: 'BAD' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    expect(container.querySelector('[data-card="pan"] .details-card__badge')?.textContent).toContain(
      copy('section.details.required'),
    );
    expect(container.querySelectorAll('.details-card__badge[data-state="complete"]')).toHaveLength(4);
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
    expect(container.querySelector('[data-card="pan"] .details-card__badge')?.textContent).toContain(
      copy('section.details.required'),
    );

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
    expect(container.querySelector('[data-card="bank"] .details-card__badge')?.textContent).toContain(
      copy('section.details.optional'),
    );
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

  it('opens only the first missing card when Continue finds a missing answer', async () => {
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));

    expect((container.querySelector('[data-card="pan"] .details-card__body') as HTMLElement).hidden).toBe(false);
    expect((container.querySelector('[data-card="permanent"] .details-card__body') as HTMLElement).hidden).toBe(true);
    await waitFor(() => expect(document.activeElement?.id).toBe('section-pan'));
  });

  it('opens only the card that owns a requested focus field', async () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{}}
        onChange={vi.fn()}
        onNext={vi.fn()}
        focusField="email"
      />,
    );

    await waitFor(() =>
      expect(container.querySelector('[data-card="contact"]')?.getAttribute('data-open')).toBe('yes'),
    );
    expect(container.querySelector('[data-card="pan"]')?.getAttribute('data-open')).toBe('no');
    expect(container.querySelector('[data-card="permanent"]')?.getAttribute('data-open')).toBe('no');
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
    expect(cards[0].querySelector('.section__bank-name')?.textContent).toContain('Bank account 1');
    expect(cards[1].querySelector('.section__bank-name')?.textContent).toContain('Another bank account 2');
    expect(cards[0].querySelector('.section__bank-badges')).toBeTruthy();
    expect(cards[1].querySelector('.section__bank-badges')).toBeNull();
    expect(cards[0].querySelector('[data-field="bankName"]')).toBeTruthy();
    expect(cards[0].querySelector('[data-field="accountNumber"]')).toBeTruthy();
    expect(cards[0].querySelector('[data-field="ifsc"]')).toBeTruthy();
  });

  it('tints the bank tags and keeps remove on the summary line', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [BANK] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    const head = container.querySelector('.section__bank-head');
    const badges = head?.querySelectorAll('.section__badge');

    expect(badges).toHaveLength(2);
    expect(badges?.[0].getAttribute('data-tone')).toBe('primary');
    expect(badges?.[1].getAttribute('data-tone')).toBe('refund');
    expect(head?.querySelector('.section__bank-remove')?.getAttribute('aria-label')).toMatch(
      /remove bank account/i,
    );
    expect(container.querySelector('.section__bank-footer')).toBeNull();
  });

  it('starts a new bank account on Savings', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section spec={loadSection('details')} values={{}} onChange={onChange} onNext={vi.fn()} />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /add bank account/i }));

    expect(onChange).toHaveBeenCalledWith('bankRows', [{ accountType: 'SB' }], 'bankRows');
  });

  it('types the bank name and IFSC in capitals', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [{ ...BANK, accountConfirmed: true }] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    fireEvent.click(container.querySelector('.section__bank-head') as HTMLElement);

    fireEvent.change(container.querySelector('#section-bankRows-0-bankName') as HTMLInputElement, {
      target: { value: 'punjab bank' },
    });
    expect(onChange).toHaveBeenCalledWith(
      'bankRows',
      [expect.objectContaining({ bankName: 'PUNJAB BANK' })],
      'bankRows',
    );

    fireEvent.change(container.querySelector('#section-bankRows-0-ifsc') as HTMLInputElement, {
      target: { value: 'hdfc0001234' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      'bankRows',
      [expect.objectContaining({ ifsc: 'HDFC0001234' })],
      'bankRows',
    );
  });

  it('offers add bank account first and add another after one exists', () => {
    const { container, rerender } = render(
      <Section spec={loadSection('details')} values={{}} onChange={vi.fn()} onNext={vi.fn()} />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    expect(screen.getByRole('button', { name: /add bank account/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /add another bank account/i })).toBeNull();

    rerender(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [{ bankName: 'HDFC Bank' }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /add another bank account/i })).toBeTruthy();
  });
  it('collapses a completed bank account into a summary row', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [BANK] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    const card = container.querySelector('.section__bank-card') as HTMLDetailsElement;

    expect(card.open).toBe(false);
    expect(card.querySelector('.section__bank-summary')?.textContent).toContain('HDFC Bank');
    expect(card.querySelector('.section__bank-summary')?.textContent).toContain('••••7890');
    expect(card.querySelector('.section__bank-summary')?.textContent).toContain('HDFC0001234');
  });

  it('marks every added bank field required and enforces CBDT limits', () => {
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [{ ...BANK, accountConfirmed: false }] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    fireEvent.click(container.querySelector('.section__bank-head') as HTMLElement);

    expect(container.querySelectorAll('.section__bank-card .section__need')).toHaveLength(4);
    expect(container.querySelector('[data-field="bankName"] input')?.getAttribute('maxlength')).toBe('125');
    expect(container.querySelector('[data-field="accountNumber"] input')?.getAttribute('maxlength')).toBe('20');
    expect(container.querySelector('[data-field="ifsc"] input')?.getAttribute('maxlength')).toBe('11');
    expect(screen.getByText('IFSC format valid')).toBeTruthy();
    expect(
      container.querySelector('[data-field="ifsc"] .section__ifsc-badge .icon'),
    ).toBeTruthy();
    expect(screen.queryByText('IFSC Verified')).toBeNull();
  });

  it('blocks duplicate, invalid and unconfirmed account numbers', () => {
    const onNext = vi.fn();
    const { container, rerender } = render(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [BANK, { ...BANK, accountNumber: '1234567890' }] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /save details|continue/i }));
    expect(screen.getByText(/each bank account number must be different/i)).toBeTruthy();

    rerender(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [{ ...BANK, accountNumber: '0000', accountConfirmed: false }] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /save details|continue/i }));
    expect(screen.getByText(/enter a valid bank account number/i)).toBeTruthy();

    rerender(
      <Section
        spec={loadSection('details')}
        values={{ ...COMPLETE, bankRows: [{ ...BANK, accountConfirmed: false }] }}
        onChange={vi.fn()}
        onNext={onNext}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /save details|continue/i }));
    expect(screen.getByText(/enter the account number again/i)).toBeTruthy();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('confirms a typed account number and then collapses the row', () => {
    const onChange = vi.fn();
    const values = { bankRows: [{ ...BANK, accountConfirmed: false }] };
    const { container, rerender } = render(
      <Section spec={loadSection('details')} values={values} onChange={onChange} onNext={vi.fn()} />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    fireEvent.change(container.querySelector('#section-bankRows-0-confirmAccountNumber') as HTMLInputElement, {
      target: { value: '1234567890' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      'bankRows',
      [BANK],
      'bankRows.0.accountConfirmed',
    );

    rerender(
      <Section spec={loadSection('details')} values={{ bankRows: [BANK] }} onChange={onChange} onNext={vi.fn()} />,
    );
    expect((container.querySelector('.section__bank-card') as HTMLDetailsElement).open).toBe(false);
  });

  it('uses an icon-only remove button with confirmation', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const onChange = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{ bankRows: [BANK] }}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(container.querySelector('[data-card="bank"] .details-card__toggle') as HTMLElement);
    fireEvent.click(container.querySelector('.section__bank-head') as HTMLElement);
    const remove = container.querySelector('.section__bank-remove') as HTMLButtonElement;
    expect(remove.textContent).toBe('');
    expect(remove.getAttribute('aria-label')).toMatch(/remove bank account/i);

    fireEvent.click(remove);
    expect(onChange).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fireEvent.click(remove);
    expect(onChange).toHaveBeenLastCalledWith('bankRows', [], 'bankRows');
  });

  it('requires a bank account before the details can be saved', () => {
    expect(detailsCardProgress({}, 'ITR-1', true)).toEqual({ done: 0, total: 6 });
    expect(detailsAreComplete({}, 'ITR-1', true)).toBe(false);
    const onNext = vi.fn();
    const { container } = render(
      <Section
        spec={loadSection('details')}
        values={{}}
        onChange={vi.fn()}
        onNext={onNext}
        bankRequired
      />,
    );
    expect(container.querySelector('[data-card="bank"] .details-card__badge')?.textContent).toContain('Required');
    fireEvent.click(screen.getByRole('button', { name: /save details|continue/i }));
    expect(screen.getByText(/add at least one bank account before continuing/i)).toBeTruthy();
    expect(onNext).not.toHaveBeenCalled();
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

  it('refuses duplicate bank account numbers', () => {
    expect(() =>
      buildManualInputs({ ...COMPLETE, bankRows: [BANK, { ...BANK }] }),
    ).toThrow(/different/i);
  });

  it('refuses an unconfirmed bank account number', () => {
    expect(() =>
      buildManualInputs({ ...COMPLETE, bankRows: [{ ...BANK, accountConfirmed: false }] }),
    ).toThrow(/confirm/i);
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

  it('shows the CBDT length error instead of accepting an overlong seeded name', () => {
    render(
      <Section
        spec={loadSection('details')}
        values={{ ...COMPLETE, middleName: 'abcdefghijklmnopqrstuvwxyz' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(screen.getByText(/middle name must be 25 characters or fewer/i)).toBeTruthy();
  });

  it('omits a blank middle name from the filed identity', () => {
    expect(buildManualInputs({ ...COMPLETE, middleName: undefined }).manualIdentity?.name).toEqual({
      first: 'Ravi',
      last: 'Sharma',
    });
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
