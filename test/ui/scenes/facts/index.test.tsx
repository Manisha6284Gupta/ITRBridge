// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Facts, factsProgress } from '../../../../src/ui/scenes/facts';
import { factsStop, formHints } from '../../../../src/ui/scenes/facts/contract';
import type { FilingFacts } from '../../../../src/ui/session/record';
import { copy } from '../../../../src/ui/session/copy';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const empty: FilingFacts = { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] };

describe('facts — the horizontal fact cards', () => {
  it('shows the About-you icon beside the title', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(container.querySelector('.facts__title .icon')).toBeTruthy();
  });

  it('embeds without a second page heading or duplicate actions', () => {
    const onCompleteChange = vi.fn();
    const { container } = render(
      <Facts
        facts={empty}
        onChange={vi.fn()}
        onNext={vi.fn()}
        embedded
        onCompleteChange={onCompleteChange}
      />,
    );

    expect(container.querySelector('.facts__title')).toBeNull();
    expect(container.querySelector('.facts__actions')).toBeNull();
    expect(container.querySelector('.facts__progress')).toBeNull();
    expect(container.querySelector('.facts__stops-continue')).toBeNull();
    const stops = container.querySelector('.facts__stops') as HTMLDetailsElement;
    expect(stops.open).toBe(true);
    expect(screen.getByRole('checkbox', { name: /none of the above/i })).toHaveProperty('checked', true);
    fireEvent.click(container.querySelector('.facts__stops-summary') as HTMLElement);
    expect(stops.open).toBe(false);
    fireEvent.click(container.querySelector('.facts__stops-summary') as HTMLElement);
    expect(screen.getByRole('checkbox', { name: /none of the above/i })).toHaveProperty('checked', true);
    expect(onCompleteChange).toHaveBeenCalledWith(true);
  });

  it('starts special situations closed on a phone', () => {
    vi.stubGlobal('innerWidth', 390);
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} embedded />);

    expect((container.querySelector('.facts__stops') as HTMLDetailsElement).open).toBe(false);
    fireEvent.click(container.querySelector('.facts__stops-summary') as HTMLElement);
    expect(screen.getByRole('checkbox', { name: /none of the above/i })).toHaveProperty('checked', true);
  });

  it('remembers only the cards actually answered', () => {
    const onAnsweredChange = vi.fn();
    const { container } = render(
      <Facts
        facts={empty}
        answeredFacts={['business', 'professional', 'house']}
        onChange={vi.fn()}
        onNext={vi.fn()}
        onAnsweredChange={onAnsweredChange}
      />,
    );

    expect(screen.getByText('2 of 4 answered')).toBeTruthy();
    expect(container.querySelector('[data-fact="income"]')?.getAttribute('data-state')).toBe('answered');
    expect(container.querySelector('[data-fact="shares"]')?.getAttribute('data-state')).toBe('open');
    fireEvent.click(container.querySelector('[data-fact="income"] .facts__change') as HTMLElement);
    expect(onAnsweredChange).toHaveBeenLastCalledWith(['house']);
  });

  it('reports restored progress before the questions group is opened', () => {
    expect(factsProgress(null)).toEqual({ answered: 0, total: 4, unsure: 0 });
    expect(factsProgress(empty)).toEqual({ answered: 4, total: 4, unsure: 0 });
    expect(factsProgress(empty, false, ['business'])).toEqual({ answered: 0, total: 4, unsure: 0 });
    expect(factsProgress(empty, false, ['business', 'professional'])).toEqual({
      answered: 1,
      total: 4,
      unsure: 0,
    });
    expect(
      factsProgress({ ...empty, business: 'unsure', professional: 'unsure' }, true),
    ).toEqual({ answered: 3, total: 4, unsure: 1 });
  });

  it('re-asks the combined income question for an older saved record', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Facts
        facts={{ ...empty, business: 'unsure', professional: 'unsure' }}
        onChange={onChange}
        onNext={vi.fn()}
        reaskIncome
      />,
    );

    expect(screen.getByText(/3 of 4 answered · 1 to confirm/i)).toBeTruthy();
    const income = container.querySelector('[data-fact="income"]') as HTMLElement;
    expect(income.tagName).toBe('FIELDSET');
    expect(within(income).getAllByRole('radio')).toHaveLength(5);
    expect(
      (screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled,
    ).toBe(true);

    fireEvent.click(within(income).getByRole('radio', { name: /^business$/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ business: true, professional: false }),
      expect.arrayContaining(['business', 'professional']),
    );
  });

  it('shows a muted subtitle under the heading', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(
      screen.getByText(/quick details that aren't always obvious from tax forms or statements/i),
    ).toBeTruthy();
  });

  it('renders each settled fact as a horizontal row: statement, status, Change', () => {
    const { container } = render(
      <Facts
        facts={{ ...empty, business: true, shares: false }}
        answeredFacts={['business', 'professional', 'salary', 'house', 'shares', 'carriedLoss']}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    const income = container.querySelector('[data-fact="income"]') as HTMLElement;
    expect(income).toBeTruthy();
    expect(screen.getByText('You earn from business.')).toBeTruthy();
    expect(screen.getByText(/^business$/i)).toBeTruthy();
    expect(within(income).getByRole('button', { name: /change/i })).toBeTruthy();

    const shares = container.querySelector('[data-fact="shares"]') as HTMLElement;
    expect(screen.getByText(/did not sell any shares or mutual funds this year/i)).toBeTruthy();
    expect(within(shares).getByText(/^no$/i)).toBeTruthy();
  });
});

describe('facts — what is asked', () => {
  it('uses icon-led tiles and shows a quiet progress count', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByText('0 of 4 answered')).toBeTruthy();
    for (const card of container.querySelectorAll('[data-fact]')) {
      expect(card.querySelector('.facts__card-icon .icon')).toBeTruthy();
    }
  });

  it('does not show display defaults as selected on untouched questions', () => {
    const { container } = render(
      <Facts
        facts={empty}
        answeredFacts={['business']}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );

    const income = container.querySelector('[data-fact="income"]') as HTMLElement;
    expect(income.getAttribute('data-state')).toBe('open');
    for (const choice of income.querySelectorAll('.facts__checklist-box')) {
      expect((choice as HTMLInputElement).checked).toBe(false);
    }
    for (const field of ['house', 'shares', 'carriedLoss']) {
      const choices = container.querySelectorAll(`[data-fact="${field}"] .facts__choice`);
      expect(choices.length).toBeGreaterThan(0);
      for (const choice of choices) {
        expect(choice.getAttribute('aria-pressed')).toBe('false');
        expect(choice.getAttribute('data-selected')).toBe('false');
      }
    }
  });

  it('marks the chosen income option and writes the income facts', () => {
    const onChange = vi.fn();
    const { container } = render(<Facts facts={empty} onChange={onChange} onNext={vi.fn()} />);
    const card = container.querySelector('[data-fact="income"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /change/i }));
    const reopened = container.querySelector('[data-fact="income"]') as HTMLElement;
    const none = within(reopened).getByRole('radio', { name: /no source of income/i }) as HTMLInputElement;
    expect(none.checked).toBe(true);

    fireEvent.click(within(reopened).getByRole('radio', { name: /^business$/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ business: true, professional: false }),
      expect.arrayContaining(['business', 'professional']),
    );
  });

  it('names a form only after all four answers and no refusal', () => {
    const { rerender } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.queryByText(/we will prepare/i)).toBeNull();
    rerender(<Facts key="answered" facts={empty} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByText(/we will prepare ITR-1/i)).toBeTruthy();
    rerender(<Facts facts={{ ...empty, shares: true }} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByText(/we will prepare ITR-2/i)).toBeTruthy();
    rerender(
      <Facts
        key="business"
        facts={{ ...empty, business: true }}
        answeredFacts={['business', 'professional', 'salary', 'house', 'shares', 'carriedLoss']}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    // The business kind is asked later, so ITR-3 here is only a preliminary guess (UI-14).
    expect(screen.getByText(/we expect ITR-3/i)).toBeTruthy();
    expect(screen.getByText(/business details may change the final form/i)).toBeTruthy();
  });

  it('shows the refusal instead of naming a form', () => {
    render(<Facts facts={{ ...empty, stops: ['crypto'] }} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByText(/needs its own schedule/i)).toBeTruthy();
    expect(screen.queryByText(/we will prepare/i)).toBeNull();
  });

  it('asks one combined income question, then the other three facts', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(
      [...container.querySelectorAll('[data-fact]')].map((node) => node.getAttribute('data-fact')),
    ).toEqual(['income', 'house', 'shares', 'carriedLoss']);
    const income = container.querySelector('[data-fact="income"]') as HTMLElement;
    expect(screen.getByRole('group', { name: /what do you earn from/i })).toBeTruthy();
    for (const name of [/^professional$/i, /^business$/i, /^business and professional$/i, /^salary or pension$/i, /retired or no source of income/i]) {
      expect(within(income).getByRole('radio', { name })).toBeTruthy();
    }
    expect(screen.getByRole('group', { name: /rent out|home loan/i })).toBeTruthy();
    expect(screen.getByText(/a home you live in with no loan is not counted/i)).toBeTruthy();
    expect(screen.getByRole('group', { name: /sell any shares or mutual funds/i })).toBeTruthy();
    expect(screen.getByRole('group', { name: /loss carried forward/i })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: /not sure/i })).toHaveLength(0);
    expect(income.getAttribute('data-active')).toBe('yes');
    expect(container.querySelector('[data-fact="house"]')?.getAttribute('data-active')).toBe('no');
  });

  it('offers Yes and No only on Shares and Carried loss', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    for (const field of ['shares', 'carriedLoss']) {
      const card = container.querySelector(`[data-fact="${field}"]`) as HTMLElement;
      expect(within(card).getAllByRole('button').map((button) => button.textContent)).toEqual([
        'Yes',
        'No',
      ]);
    }
    expect(screen.queryByRole('button', { name: /not sure/i })).toBeNull();
  });

  it('shows the refusals under the checklist', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByLabelText(/resident of india/i)).toBeTruthy();
    expect(screen.getByLabelText(/crypto or virtual assets/i)).toBeTruthy();
    expect(screen.getByLabelText(/lottery or game show/i)).toBeTruthy();
    expect(screen.getByLabelText(/farm income above/i)).toBeTruthy();
  });

  it('settles an answered card into a sentence with a Change control', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Facts
        facts={{ ...empty, business: true }}
        answeredFacts={['business', 'professional', 'salary', 'house', 'shares', 'carriedLoss']}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    expect(screen.getByText('You earn from business.')).toBeTruthy();
    expect(
      screen.getByText(/we will ask about business; salary questions stay closed/i),
    ).toBeTruthy();

    const card = container.querySelector('[data-fact="income"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /change/i }));
    const reopened = container.querySelector('[data-fact="income"]') as HTMLElement;
    expect(within(reopened).queryByText('You earn from business.')).toBeNull();
    fireEvent.click(within(reopened).getByRole('radio', { name: /^professional$/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ business: false, professional: true }),
      expect.arrayContaining(['business', 'professional']),
    );
  });

  it('passes the count through as a number, never a boolean', () => {
    const onChange = vi.fn();
    function Harness() {
      const [facts, setFacts] = useState<FilingFacts | null>(null);
      return (
        <Facts
          facts={facts}
          onChange={(next, answered) => {
            setFacts(next);
            onChange(next, answered);
          }}
          onNext={vi.fn()}
        />
      );
    }
    const { container } = render(<Harness />);
    const house = () => container.querySelector('[data-fact="house"]') as HTMLElement;

    fireEvent.click(within(house()).getByRole('button', { name: /more than two/i }));

    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ house: 3 }), []);

    const input = within(house()).getByLabelText(copy('facts.house.count')) as HTMLInputElement;
    expect(input.value).toBe('3');
    fireEvent.change(input, { target: { value: '5' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ house: 5 }), undefined);
    expect(
      (within(house()).getByLabelText(copy('facts.house.count')) as HTMLInputElement).value,
    ).toBe('5');

    fireEvent.click(within(house()).getByRole('button', { name: /use this number/i }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ house: 5 }), ['house']);
  });

  it('moves focus to the answered card Change button after an answer', () => {
    function Harness() {
      const [facts, setFacts] = useState<FilingFacts | null>(null);
      return <Facts facts={facts} onChange={(next) => setFacts(next)} onNext={vi.fn()} />;
    }
    const { container } = render(<Harness />);
    const shares = container.querySelector('[data-fact="shares"]') as HTMLElement;
    const no = within(shares).getByRole('button', { name: /^no$/i });
    no.focus();
    fireEvent.click(no);

    const answered = container.querySelector('[data-fact="shares"]') as HTMLElement;
    expect(document.activeElement).toBe(
      within(answered).getByRole('button', { name: /change/i }),
    );
  });

  it('holds Continue until all four are answered', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect((screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.getByText(/your ITR form will appear here after the four questions/i)).toBeTruthy();
  });

  it('offers Continue once all four are answered', () => {
    const answered: FilingFacts = {
      ...empty,
      business: false,
      salary: false,
      house: 0,
      shares: false,
      carriedLoss: false,
    };
    render(<Facts facts={answered} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^continue$/i })).toBeTruthy();
  });

  it('keeps a restored Not sure income answer visible and blocks Continue until it is resolved', () => {
    const onProgressChange = vi.fn();
    const { container } = render(
      <Facts
        facts={{ ...empty, business: 'unsure' }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        onProgressChange={onProgressChange}
      />,
    );

    const income = container.querySelector('[data-fact="income"]') as HTMLElement;
    expect(within(income).getByText('Not sure')).toBeTruthy();
    expect(income.getAttribute('data-status')).toBe('unsure');
    expect((screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(onProgressChange).toHaveBeenCalledWith({ answered: 4, total: 4, unsure: 1 });
  });

  it('keeps the bottom buttons and shows the refusal sentence when a stop is ticked', () => {
    const stopped: FilingFacts = { ...empty, stops: ['crypto'] };
    render(<Facts facts={stopped} onChange={vi.fn()} onNext={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^back$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^continue$/i })).toBeTruthy();
    expect(screen.getByText(/needs its own schedule/i)).toBeTruthy();
  });

  it('offers Back beside Continue', () => {
    const onBack = vi.fn();
    render(<Facts facts={empty} onChange={vi.fn()} onNext={vi.fn()} onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: /^back$/i }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('ticks a refusal into the list, and unticks it out again', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Facts facts={null} onChange={onChange} onNext={vi.fn()} />);

    fireEvent.click(screen.getByLabelText(/crypto or virtual assets/i));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ stops: ['crypto'] }));

    const ticked: FilingFacts = { ...empty, stops: ['crypto'] };
    rerender(<Facts facts={ticked} onChange={onChange} onNext={vi.fn()} />);
    fireEvent.click(screen.getByLabelText(/crypto or virtual assets/i));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ stops: [] }));
  });
});

describe('facts — the five income choices', () => {
  const incomeCard = (container: HTMLElement) =>
    container.querySelector('[data-fact="income"]') as HTMLElement;

  it('offers five choices with the professional and business examples', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    const income = incomeCard(container);
    expect(within(income).getAllByRole('radio')).toHaveLength(5);
    for (const name of [/^professional$/i, /^business$/i, /^business and professional$/i, /^salary or pension$/i, /retired or no source of income/i]) {
      expect(within(income).getByRole('radio', { name })).toBeTruthy();
    }
    expect(within(income).getByText(/consultant, architect/i)).toBeTruthy();
    expect(within(income).getByText(/shop, trading/i)).toBeTruthy();
  });

  it('says the Salary choice covers a pension, and the Retired one has none', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    const income = incomeCard(container);

    const salary = within(income).getByRole('radio', { name: /^salary or pension$/i });
    expect(salary.getAttribute('aria-label')).toBe('Salary or pension');

    const retired = within(income).getByRole('radio', { name: /retired or no source of income/i });
    expect(retired.getAttribute('aria-describedby') === null).toBe(true);
    expect(copy('facts.answer.income.retired')).toBe(
      'You have no salary, pension, business or professional income.',
    );
  });

  // Business/Professional patches deliberately omit `salary` (UI-18): the follow-up writes it.
  const CHOICES: Array<[RegExp, Partial<FilingFacts>]> = [
    [/^professional$/i, { business: false, professional: true }],
    [/^business$/i, { business: true, professional: false }],
    [/^business and professional$/i, { business: true, professional: true }],
    [/^salary or pension$/i, { business: false, professional: false, salary: true }],
    [/retired or no source of income/i, { business: false, professional: false, salary: false }],
  ];

  for (const [name, patch] of CHOICES) {
    it(`writes ${String(name)}`, () => {
      const onChange = vi.fn();
      const { container } = render(<Facts facts={null} onChange={onChange} onNext={vi.fn()} />);
      fireEvent.click(within(incomeCard(container)).getByRole('radio', { name }));
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining(patch),
        expect.arrayContaining(['business', 'professional']),
      );
    });
  }

  it('shows no choice selected before one is made', () => {
    const { container } = render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    for (const radio of within(incomeCard(container)).getAllByRole('radio')) {
      expect(radio).toHaveProperty('checked', false);
    }
  });

  it('clears the previous choice when another one is picked', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Facts
        facts={{ ...empty, salary: true }}
        answeredFacts={['business', 'professional', 'house', 'shares', 'carriedLoss']}
        onChange={onChange}
        onNext={vi.fn()}
      />,
    );
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /change/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^retired/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ business: false, professional: false, salary: false }),
      expect.arrayContaining(['business', 'professional']),
    );
  });
});

describe('facts — business or professional plus salary or pension (UI-18)', () => {
  const incomeCard = (container: HTMLElement) =>
    container.querySelector('[data-fact="income"]') as HTMLElement;

  function Harness(props: {
    onChange?: (next: FilingFacts, answered?: string[]) => void;
  }) {
    const [facts, setFacts] = useState<FilingFacts | null>(null);
    const [answeredFacts, setAnsweredFacts] = useState<string[]>([]);
    return (
      <Facts
        facts={facts}
        answeredFacts={answeredFacts}
        onChange={(next, answered) => {
          setFacts(next);
          if (answered !== undefined) setAnsweredFacts(answered);
          props.onChange?.(next, answered);
        }}
        onNext={vi.fn()}
      />
    );
  }

  const answerOtherThree = (container: HTMLElement): void => {
    for (const [field, name] of [
      ['house', /^none$/i],
      ['shares', /^no$/i],
      ['carriedLoss', /^no$/i],
    ] as const) {
      fireEvent.click(
        within(container.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', {
          name,
        }),
      );
    }
  };

  it('asks about salary or pension after Business, and Yes keeps both facts', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    answerOtherThree(container);
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^business$/i }));

    expect(
      within(incomeCard(container)).getByText(/do you also receive salary or pension/i),
    ).toBeTruthy();
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: true, professional: false }),
      expect.arrayContaining(['business', 'professional']),
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.not.arrayContaining(['salary']),
    );
    expect((screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^yes$/i }));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: true, professional: false, salary: true }),
      expect.arrayContaining(['business', 'professional', 'salary']),
    );
    expect(screen.getByText(/you earn from business, and you also receive a salary or pension/i)).toBeTruthy();
    expect(screen.getByText(/both sections are open/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('Business plus follow-up No keeps business and leaves salary false', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^business$/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^no$/i }));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: true, professional: false, salary: false }),
      expect.arrayContaining(['business', 'professional', 'salary']),
    );
    expect(screen.getByText('You earn from business.')).toBeTruthy();
    expect(screen.getByText(/salary questions stay closed/i)).toBeTruthy();
  });

  it('asks about salary or pension after Professional too, and Yes keeps both facts', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^professional$/i }));
    expect(
      within(incomeCard(container)).getByText(/do you also receive salary or pension/i),
    ).toBeTruthy();
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^yes$/i }));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: false, professional: true, salary: true }),
      expect.arrayContaining(['business', 'professional', 'salary']),
    );
    expect(screen.getByText(/you earn from professional work, and you also receive a salary or pension/i)).toBeTruthy();
    expect(screen.getByText(/both sections are open/i)).toBeTruthy();
  });

  it('choosing Business does not force an earlier salary answer to false', () => {
    const onChange = vi.fn();
    function Stateful() {
      const [facts, setFacts] = useState<FilingFacts>({ ...empty, salary: true });
      const [answeredFacts, setAnsweredFacts] = useState<string[]>([
        'business',
        'professional',
        'house',
        'shares',
        'carriedLoss',
      ]);
      return (
        <Facts
          facts={facts}
          answeredFacts={answeredFacts}
          onChange={(next, answered) => {
            setFacts(next);
            if (answered !== undefined) setAnsweredFacts(answered);
            onChange(next, answered);
          }}
          onAnsweredChange={setAnsweredFacts}
          onNext={vi.fn()}
        />
      );
    }
    const { container } = render(<Stateful />);
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /change/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^business$/i }));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: true, professional: false, salary: true }),
      expect.not.arrayContaining(['salary']),
    );
    expect(
      within(incomeCard(container)).getByText(/do you also receive salary or pension/i),
    ).toBeTruthy();
  });

  it('reopens the income question for a saved Business record whose follow-up was never answered', () => {
    const saved: FilingFacts = { ...empty, business: true, salary: false };
    const answeredFacts = ['business', 'professional', 'house', 'shares', 'carriedLoss'];
    const { container } = render(
      <Facts facts={saved} answeredFacts={answeredFacts} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    const income = incomeCard(container);
    expect(income.getAttribute('data-state')).toBe('open');
    expect(within(income).getByText(/do you also receive salary or pension/i)).toBeTruthy();
    expect(within(income).getByRole('radio', { name: /^business$/i })).toHaveProperty('checked', true);
    for (const name of [/^yes$/i, /^no$/i]) {
      expect(within(income).getByRole('button', { name }).getAttribute('aria-pressed')).toBe('false');
    }
    expect(container.querySelector('[data-fact="house"]')?.getAttribute('data-state')).toBe('answered');
    expect((screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(factsProgress(saved, false, answeredFacts)).toEqual({ answered: 3, total: 4, unsure: 0 });
    expect(factsProgress(saved, false, [...answeredFacts, 'salary'])).toEqual({
      answered: 4,
      total: 4,
      unsure: 0,
    });
  });

  it('moves focus to the follow-up after Business, then to Change after answering it', () => {
    const { container } = render(<Harness />);
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^business$/i }));
    expect(document.activeElement).toBe(
      within(incomeCard(container)).getByRole('button', { name: /^yes$/i }),
    );

    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^yes$/i }));
    expect(document.activeElement).toBe(
      within(incomeCard(container)).getByRole('button', { name: /change/i }),
    );
  });

  it('keeps salary when switching from Business plus salary to Professional', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^business$/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^yes$/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /change/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^professional$/i }));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: false, professional: true, salary: true }),
      expect.not.arrayContaining(['salary']),
    );

    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^yes$/i }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: false, professional: true, salary: true }),
      expect.arrayContaining(['business', 'professional', 'salary']),
    );
    expect(screen.getByText(/both sections are open/i)).toBeTruthy();
  });

  it('keeps the salary-only path settled without a follow-up', () => {
    const { container } = render(
      <Facts
        facts={{ ...empty, salary: true }}
        answeredFacts={['business', 'professional', 'house', 'shares', 'carriedLoss']}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(incomeCard(container).getAttribute('data-state')).toBe('answered');
    expect(screen.getByText(/salary opens; business questions stay closed/i)).toBeTruthy();
    expect(screen.queryByText(/do you also receive salary or pension/i)).toBeNull();
  });
});

describe('facts — business and professional together (UI-20)', () => {
  const incomeCard = (container: HTMLElement) =>
    container.querySelector('[data-fact="income"]') as HTMLElement;

  function Harness(props: {
    onChange?: (next: FilingFacts, answered?: string[]) => void;
  }) {
    const [facts, setFacts] = useState<FilingFacts | null>(null);
    const [answeredFacts, setAnsweredFacts] = useState<string[]>([]);
    return (
      <Facts
        facts={facts}
        answeredFacts={answeredFacts}
        onChange={(next, answered) => {
          setFacts(next);
          if (answered !== undefined) setAnsweredFacts(answered);
          props.onChange?.(next, answered);
        }}
        onNext={vi.fn()}
      />
    );
  }

  const answerOtherThree = (container: HTMLElement): void => {
    for (const [field, name] of [
      ['house', /^none$/i],
      ['shares', /^no$/i],
      ['carriedLoss', /^no$/i],
    ] as const) {
      fireEvent.click(
        within(container.querySelector(`[data-fact="${field}"]`) as HTMLElement).getByRole('button', {
          name,
        }),
      );
    }
  };

  it('writes both facts for the combined choice and asks the salary follow-up', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    answerOtherThree(container);
    fireEvent.click(
      within(incomeCard(container)).getByRole('radio', { name: /^business and professional$/i }),
    );

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: true, professional: true }),
      expect.arrayContaining(['business', 'professional']),
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.not.arrayContaining(['salary']),
    );
    expect(
      within(incomeCard(container)).getByText(/do you also receive salary or pension/i),
    ).toBeTruthy();
    expect((screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('settles with a combined sentence and status when salary is also Yes', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    answerOtherThree(container);
    fireEvent.click(
      within(incomeCard(container)).getByRole('radio', { name: /^business and professional$/i }),
    );
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^yes$/i }));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: true, professional: true, salary: true }),
      expect.arrayContaining(['business', 'professional', 'salary']),
    );
    expect(
      screen.getByText(
        'You earn from business and from professional work, and you also receive a salary or pension.',
      ),
    ).toBeTruthy();
    const income = incomeCard(container);
    expect(within(income).getByText(/^business and professional$/i)).toBeTruthy();
    expect(within(income).queryByText(/^professional$/i)).toBeNull();
    expect(within(income).queryByText(/^business$/i)).toBeNull();
    expect(
      screen.getByText(
        'You have both business and professional income. This version cannot build a return with both 44AD and 44ADA. Nothing was built.',
      ),
    ).toBeTruthy();
    // The refusal is loud: the page Continue cannot move past it.
    expect((screen.getByRole('button', { name: /^continue$/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/we will prepare/i)).toBeNull();
  });

  it('settles with the combined sentence without salary when the follow-up is No', () => {
    const { container } = render(<Harness />);
    fireEvent.click(
      within(incomeCard(container)).getByRole('radio', { name: /^business and professional$/i }),
    );
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^no$/i }));

    expect(screen.getByText('You earn from business and from professional work.')).toBeTruthy();
    expect(screen.getByText(/nothing was built/i)).toBeTruthy();
  });

  it('shows both incomes on a restored settled card, with the refusal sentence', () => {
    const saved: FilingFacts = { ...empty, business: true, professional: true, salary: true };
    const { container } = render(
      <Facts
        facts={saved}
        answeredFacts={['business', 'professional', 'salary', 'house', 'shares', 'carriedLoss']}
        onChange={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    const income = incomeCard(container);
    expect(income.getAttribute('data-state')).toBe('answered');
    expect(
      screen.getByText(
        'You earn from business and from professional work, and you also receive a salary or pension.',
      ),
    ).toBeTruthy();
    expect(within(income).getByText(/^business and professional$/i)).toBeTruthy();
    expect(screen.getByText(/with both 44AD and 44ADA/i)).toBeTruthy();
    expect(screen.getByText(/nothing was built/i)).toBeTruthy();
  });

  it('reopens the combined choice for a saved record whose salary follow-up was never answered', () => {
    const saved: FilingFacts = { ...empty, business: true, professional: true, salary: false };
    const answeredFacts = ['business', 'professional', 'house', 'shares', 'carriedLoss'];
    const { container } = render(
      <Facts facts={saved} answeredFacts={answeredFacts} onChange={vi.fn()} onNext={vi.fn()} />,
    );

    const income = incomeCard(container);
    expect(income.getAttribute('data-state')).toBe('open');
    expect(
      within(income).getByRole('radio', { name: /^business and professional$/i }),
    ).toHaveProperty('checked', true);
    expect(within(income).getByText(/do you also receive salary or pension/i)).toBeTruthy();
    expect(factsProgress(saved, false, answeredFacts)).toEqual({ answered: 3, total: 4, unsure: 0 });
    expect(factsProgress(saved, false, [...answeredFacts, 'salary'])).toEqual({
      answered: 4,
      total: 4,
      unsure: 0,
    });
  });

  it('lets the person change from both back to a single head, which clears the stop', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness onChange={onChange} />);
    fireEvent.click(
      within(incomeCard(container)).getByRole('radio', { name: /^business and professional$/i }),
    );
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /^yes$/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('button', { name: /change/i }));
    fireEvent.click(within(incomeCard(container)).getByRole('radio', { name: /^business$/i }));

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ business: true, professional: false, salary: true }),
      expect.arrayContaining(['business', 'professional']),
    );
    expect(factsStop({ ...empty, business: true, professional: false })).toBeNull();
  });
});

describe('facts — the special situations section', () => {
  it('shows the bold heading and the muted subtitle', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 2, name: /do any of these special situations apply to you\?/i })).toBeTruthy();
    expect(
      screen.getByText(/select all that apply so we pick the right ITR form and tax rules/i),
    ).toBeTruthy();
  });

  it('shows the selected situations on hover and opens from the heading', () => {
    const { container } = render(
      <Facts facts={{ ...empty, stops: ['crypto'] }} onChange={vi.fn()} onNext={vi.fn()} embedded />,
    );
    const stops = container.querySelector('.facts__stops') as HTMLDetailsElement;
    fireEvent.click(container.querySelector('.facts__stops-summary') as HTMLElement);
    expect(stops.open).toBe(false);
    expect(container.querySelector('.facts__stops-preview')?.textContent).toContain(
      copy('facts.crypto'),
    );

    fireEvent.click(container.querySelector('.facts__stops-heading') as HTMLElement);
    expect(stops.open).toBe(true);
  });

  it('shows the footer reassurance under the checklist', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByText(/you can change these selections anytime before filing/i)).toBeTruthy();
  });

  it('shows None of the above checked when nothing is selected', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    const none = screen.getByRole('checkbox', { name: /none of the above/i });
    expect(none).toHaveProperty('checked', true);
    expect(none.closest('label')?.textContent).toMatch(/no special tax situations selected/i);
    expect(screen.getByRole('checkbox', { name: /nri or rnor/i })).toBeTruthy();
  });

  it('unchecks None of the above once a situation is selected', () => {
    const onChange = vi.fn();
    render(<Facts facts={{ ...empty, stops: ['crypto', 'huf'] }} onChange={onChange} onNext={vi.fn()} />);
    expect(screen.getByText('2 selected')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /none of the above/i })).toHaveProperty('checked', false);
    const crypto = screen.getByRole('checkbox', { name: /crypto or virtual assets/i });
    expect(crypto).toHaveProperty('checked', true);
  });

  it('keeps Continue after the checklist and None of the above inside it', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    const keep = screen.getByRole('button', { name: /continue with selected options/i });
    const none = screen.getByRole('checkbox', { name: /none of the above/i });
    const checklist = document.querySelector('.facts__stops .facts__checklist') as HTMLElement;
    expect(checklist.contains(none)).toBe(true);
    expect(checklist.compareDocumentPosition(keep) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows None of the above as a checklist checkbox and clears the other ticks', () => {
    const onChange = vi.fn();
    const onNext = vi.fn();
    const { rerender } = render(
      <Facts facts={{ ...empty, stops: ['crypto'] }} onChange={onChange} onNext={onNext} />,
    );
    const none = screen.getByRole('checkbox', { name: /none of the above/i });
    expect(none.closest('.facts__checklist-row')).toBeTruthy();
    expect(none).toHaveProperty('checked', false);

    fireEvent.click(none);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ stops: [] }));
    expect(onNext).not.toHaveBeenCalled();

    rerender(<Facts facts={empty} onChange={onChange} onNext={onNext} />);
    expect(screen.getByRole('checkbox', { name: /none of the above/i })).toHaveProperty('checked', true);
  });

  it('continues with the selected options when that button is pressed', () => {
    const onNext = vi.fn();
    render(<Facts facts={empty} onChange={vi.fn()} onNext={onNext} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with selected options/i }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('gives each row a helper under its technical items', () => {
    render(<Facts facts={null} onChange={vi.fn()} onNext={vi.fn()} />);
    expect(screen.getByText(/nri or rnor status based on days spent in india/i)).toBeTruthy();
    expect(screen.getByText(/bitcoin, nfts, or other virtual digital assets/i)).toBeTruthy();
    expect(screen.getByText(/online gaming, betting, horse races, or crossword puzzles/i)).toBeTruthy();
    expect(screen.getByText(/agricultural income exceeding/i)).toBeTruthy();
    expect(screen.getByText(/huf pan/i)).toBeTruthy();
    expect(screen.getByText(/esops\/rsus of foreign companies/i)).toBeTruthy();
    expect(screen.getByText(/debt mutual funds, market-linked debentures/i)).toBeTruthy();
  });
});

describe('formHints', () => {
  it('says nothing when nothing is decided', () => {
    expect(formHints(empty)).toEqual([]);
  });

  it('rules out the short forms above two homes', () => {
    expect(formHints({ ...empty, house: 3 })).toContain('facts.limit.houses');
  });

  it('treats not sure as a reason to explain, not a refusal', () => {
    expect(formHints({ ...empty, carriedLoss: 'unsure' })).toEqual([]);
  });

  it('lets a carried-forward loss through to the losses screen', () => {
    expect(factsStop({ ...empty, carriedLoss: true })).toBeNull();
    expect(factsStop({ ...empty, carriedLoss: 'unsure' })).toBeNull();
    expect(factsStop(empty)).toBeNull();
  });

  it('stops on each of the seven refusals, with its own sentence', () => {
    const stops: Array<[string, string]> = [
      ['residence', 'facts.stop.residence'],
      ['crypto', 'facts.stop.crypto'],
      ['lottery', 'facts.stop.lottery'],
      ['farm', 'facts.stop.farm'],
      ['huf', 'facts.stop.huf'],
      ['foreign', 'facts.stop.foreign'],
      ['debtFund', 'facts.stop.debtFund'],
    ];
    for (const [id, key] of stops) {
      expect(factsStop({ ...empty, stops: [id] })).toEqual({ key, stop: id });
    }
  });

  it('lets business income through to the business screen', () => {
    expect(factsStop({ ...empty, business: true })).toBeNull();
    expect(factsStop({ ...empty, professional: true })).toBeNull();
    // "Not sure" refuses nothing: it is a reason to explain, not an answer.
    expect(factsStop({ ...empty, business: 'unsure' })).toBeNull();
    expect(factsStop({ ...empty, professional: 'unsure' })).toBeNull();
  });

  it('stops on both incomes together, derived from the facts alone (UI-20)', () => {
    const both = { ...empty, business: true, professional: true };
    expect(factsStop(both)).toEqual({ key: 'facts.stop.bothIncome', stop: 'bothIncome' });
    expect(factsStop({ ...both, salary: true })).toEqual({
      key: 'facts.stop.bothIncome',
      stop: 'bothIncome',
    });
    // Derived, not a ticked marker: the seven stop boxes stay empty and it still stops.
    expect(factsStop(both)?.stop).not.toBe('crypto');
  });

  it('does not guess a form when the person is not sure', () => {
    expect(formHints({ ...empty, carriedLoss: 'unsure' })).toEqual([]);
    expect(factsStop({ ...empty, carriedLoss: 'unsure' })).toBeNull();
  });
});

describe('facts — the journey preview', () => {
  it('does not repeat the section cards on About You', () => {
    const { container } = render(
      <Facts
        facts={empty}
        onChange={vi.fn()}
        onNext={vi.fn()}
        sections={[
          {
            id: 'salary',
            titleKey: 'section.salary.title',
            whyKey: 'journey.why.salary',
            point: 'income',
            icon: 'payslip',
            order: 1,
            planIndex: 1,
            state: 'open',
          } as never,
        ]}
      />,
    );
    expect(container.querySelectorAll('.section-map__card')).toHaveLength(0);
  });

  it('shows a settled answer and never adds a second Continue', () => {
    render(
      <Facts
        facts={{ business: false, professional: false, salary: false, house: 1, shares: false, carriedLoss: false, stops: [] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        sections={[]}
      />,
    );
    expect(screen.getByText('You have one property with rent or a home loan.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^continue$/i })).toHaveLength(1);
  });

  it('offers Keep paused and Remove for a paused section', () => {
    const onPause = vi.fn();
    const paused = [
      {
        id: 'house',
        titleKey: 'section.house.title',
        whyKey: 'journey.why.house',
        point: 'income',
        icon: 'roof',
        order: 2,
        planIndex: 2,
        state: 'paused',
      },
    ] as never;
    render(
      <Facts
        facts={{ business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: [] }}
        onChange={vi.fn()}
        onNext={vi.fn()}
        sections={paused}
        onPause={onPause}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /remove/i }));
    expect(onPause).toHaveBeenCalledWith((paused as unknown[])[0], 'remove');
  });

  it('proposes a fact from the papers without changing it silently', () => {
    const onChange = vi.fn();
    render(
      <Facts
        facts={null}
        onChange={onChange}
        onNext={vi.fn()}
        proposals={[{ field: 'shares', value: true, labelKey: 'facts.proposal.broker' }]}
      />,
    );
    expect(screen.getByText(/from your papers/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /use this/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ shares: true }), ['shares']);
  });
});
