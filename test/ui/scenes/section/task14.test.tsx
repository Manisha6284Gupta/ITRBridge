// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatRupees } from '../../../../src/ui/components/MoneyFig/format';
import { Section } from '../../../../src/ui/scenes/section';
import { SectionMenu } from '../../../../src/ui/scenes/section/SectionMenu';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

const noop = () => {};

describe('Task 14 — live section helpers', () => {
  it('uses MoneyField and PillSelect and shows the live HRA least-of-three', () => {
    const { container } = render(
      <Section
        spec={loadSection('salary')}
        values={{
          salaryRows: [
            {
              employerName: 'Acme',
              grossSalary: 1_200_000,
              salary17_1: 1_000_000,
              perquisites17_2: 100_000,
              profits17_3: 100_000,
            },
          ],
          hraReceived: 'yes',
          hraActual: 300_000,
          hraRent: 400_000,
          hraPlace: '1',
          basicPlusDa: 800_000,
        }}
        onChange={noop}
        onNext={noop}
      />,
    );
    expect(container.querySelector('.money-field')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: /did you receive hra/i })).toBeTruthy();
    expect(container.querySelector('[data-insight="salary-gross"]')?.textContent).toContain(
      formatRupees(1_200_000),
    );
    expect(container.querySelector('[data-insight="hra"]')?.textContent).toContain(
      formatRupees(300_000),
    );
    expect(container.querySelector('.collapsible-card')).toBeTruthy();
  });

  it('shows 80C, 80CCD(1B), 80D and 80G live checks', () => {
    const { container } = render(
      <Section
        spec={loadSection('savings')}
        values={{
          savingsHasInvestments: 'yes',
          savingsHas80D: 'yes',
          savingsHasDonations: 'yes',
          savings80C: 1_600_000,
          savings80Ccd1b: 600_000,
          savings80D: 300_000,
          savings80DSenior: 'N',
          savings80DParents: 600_000,
          savings80DParentsSenior: 'Y',
          donations: [{ doneeName: 'Trust', doneePan: 'AAATR1234F', cash: 250_000 }],
        }}
        onChange={noop}
        onNext={noop}
      />,
    );
    expect(container.querySelector('[data-insight="deduction-caps"]')).toBeTruthy();
    expect(container.querySelectorAll('.cap-progress')).toHaveLength(4);
    expect(container.querySelector('[data-insight="80g-cash"]')?.textContent).toContain(
      formatRupees(200_000),
    );
  });

  it('shows NAV, 30 percent deduction and the self-occupied interest cap', () => {
    const { container } = render(
      <Section
        spec={loadSection('house')}
        values={{
          house: [
            { type: 'let_out', rent: 1_000_000, municipalTaxes: 100_000, interestPaid: 200_000 },
            { type: 'self_occupied', rent: 0, municipalTaxes: 0, interestPaid: 2_500_000, loanPurpose: 'buy' },
          ],
        }}
        onChange={noop}
        onNext={noop}
      />,
    );
    const insight = container.querySelector('[data-insight="house"]');
    expect(insight?.textContent).toContain(formatRupees(900_000));
    expect(insight?.textContent).toContain(formatRupees(270_000));
    expect(insight?.textContent).toContain(formatRupees(20_000_000));
  });

  it('shows the presumptive minimum profit and any shortfall', () => {
    const { container } = render(
      <Section
        spec={loadSection('business')}
        values={{ businessKind: '44AD', businessTurnover: 1_000_000, businessCash: 200_000, businessProfit: 50_000 }}
        onChange={noop}
        onNext={noop}
      />,
    );
    const insight = container.querySelector('[data-insight="business"]');
    expect(insight?.textContent).toContain(formatRupees(64_000));
    expect(insight?.textContent).toContain(formatRupees(14_000));
  });
});

describe('Task 14 — section menu paper action', () => {
  it('offers Upload paper on an open section card', () => {
    const onUpload = vi.fn();
    render(
      <SectionMenu
        point="income"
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
          },
        ] as never}
        onOpen={vi.fn()}
        onPause={vi.fn()}
        onFacts={vi.fn()}
        onNext={vi.fn()}
        onUpload={onUpload}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /upload paper/i }));
    expect(onUpload).toHaveBeenCalledTimes(1);
  });
});
