// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Start } from '../../../../src/ui/scenes/start';

afterEach(cleanup);

describe('start — one question, two answers', () => {
  it('asks the question and offers both answers', () => {
    render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(screen.getByText(/what do you have for this year/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /i have my papers/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /i don't have them/i })).toBeTruthy();
  });

  it('shows no dropzone before a choice is made', () => {
    const { container } = render(<Start onPapers={vi.fn()} onEmpty={vi.fn()} />);
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('takes each answer to its own branch', () => {
    const onPapers = vi.fn();
    const onEmpty = vi.fn();
    render(<Start onPapers={onPapers} onEmpty={onEmpty} />);

    fireEvent.click(screen.getByRole('button', { name: /i have my papers/i }));
    fireEvent.click(screen.getByRole('button', { name: /i don't have them/i }));

    expect(onPapers).toHaveBeenCalledTimes(1);
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });
});
