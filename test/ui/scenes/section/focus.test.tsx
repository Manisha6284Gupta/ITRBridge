// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Section } from '../../../../src/ui/scenes/section';
import { loadSection } from '../../../../src/ui/session/sections';

afterEach(cleanup);

describe('Section Fix this deep link', () => {
  it('opens the targeted row and focuses the named money field', async () => {
    render(
      <Section
        spec={loadSection('salary')}
        values={{ salaryRows: [{ employerName: 'Acme', grossSalary: 1_200_000, tds: 0 }] }}
        onChange={() => {}}
        onNext={() => {}}
        focusField="salaryRows.0.tds"
      />,
    );
    await waitFor(() => expect(document.activeElement?.id).toBe('section-salaryRows-0-tds'));
  });
});
