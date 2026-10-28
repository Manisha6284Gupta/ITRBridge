// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Questions } from '../../../../src/ui/scenes/questions';
import { clearSession, getSession, saveSession } from '../../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  await clearSession();
});

const field = (name: RegExp): HTMLInputElement =>
  screen.getByLabelText(name) as HTMLInputElement;

describe('questions — answers', () => {
  it('stores a money answer as integer paise', async () => {
    render(<Questions onCompile={vi.fn()} />);

    fireEvent.change(field(/gross salary/i), { target: { value: '12,00,000' } });

    await waitFor(() => expect(getSession().answers.grossSalary).toBe(120000000));
  });

  it('refuses an amount it cannot read instead of storing zero', async () => {
    render(<Questions onCompile={vi.fn()} />);

    fireEvent.change(field(/gross salary/i), { target: { value: '12.345' } });

    expect(await screen.findByText(/isn't an amount i can read/i)).toBeTruthy();
    expect(getSession().answers.grossSalary).toBeUndefined();
  });

  it('keeps the answers it already had', async () => {
    await saveSession({ answers: { pan: 'ABCPE1234F' } });
    render(<Questions onCompile={vi.fn()} />);

    fireEvent.change(field(/place of declaration/i), { target: { value: 'Pune' } });

    await waitFor(() => expect(getSession().answers.place).toBe('Pune'));
    expect(getSession().answers.pan).toBe('ABCPE1234F');
  });
});

describe('questions — the declaration is typed by the user (D45)', () => {
  it('starts empty even when the identity is already known', async () => {
    await saveSession({
      answers: { pan: 'ABCPE1234F', firstName: 'Ravi', lastName: 'Sharma', dob: '1990-01-15' },
    });
    render(<Questions onCompile={vi.fn()} />);

    expect(field(/father's name/i).value).toBe('');
    expect(field(/capacity/i).value).toBe('');
    expect(field(/place of declaration/i).value).toBe('');
  });

  it('will not build a return while the declaration is incomplete', async () => {
    render(<Questions onCompile={vi.fn()} />);

    const build = screen.getByRole('button', { name: /build the return/i }) as HTMLButtonElement;
    expect(build.disabled).toBe(true);
    expect(screen.getByText(/father's name/i, { selector: '[data-missing]' })).toBeTruthy();
  });

  it('builds once the declaration is complete', async () => {
    const onCompile = vi.fn();
    render(<Questions onCompile={onCompile} />);

    fireEvent.change(field(/father's name/i), { target: { value: 'Suresh Sharma' } });
    fireEvent.change(field(/capacity/i), { target: { value: 'S' } });
    fireEvent.change(field(/place of declaration/i), { target: { value: 'Pune' } });

    const build = screen.getByRole('button', { name: /build the return/i }) as HTMLButtonElement;
    await waitFor(() => expect(build.disabled).toBe(false));
    fireEvent.click(build);

    expect(onCompile).toHaveBeenCalledTimes(1);
  });
});
