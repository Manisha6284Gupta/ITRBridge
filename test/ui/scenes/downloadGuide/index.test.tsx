// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PipelineResult, RegimeSide } from '../../../../src/core/orchestrator';
import { DownloadGuide } from '../../../../src/ui/scenes/downloadGuide';
import { buildDownload, utilityGuide } from '../../../../src/ui/scenes/downloadGuide/contract';
import { clearSession, getSession, saveSession } from '../../../../src/ui/session/store';

afterEach(async () => {
  cleanup();
  await clearSession();
});

const side = (over: Partial<RegimeSide> = {}): RegimeSide =>
  ({
    regime: 'new',
    form: 'ITR-1',
    json: { ITR: { ITR1: { Form_ITR1: { FormName: 'ITR-1' } } } },
    reasons: [],
    totals: { total: 5000000, taxableTotal: 100000000 },
    runs: {
      L1: { pass: true, errors: [] },
      L2: { pass: true, errors: [] },
      L3: { pass: true, errors: [] },
    },
    warnings: ['Only one employer certificate was read.'],
    ...over,
  }) as unknown as RegimeSide;

const result = (over: Partial<PipelineResult> = {}): PipelineResult =>
  ({
    forms: {
      old: side({ regime: 'old', json: { ITR: { ITR1: { Form_ITR1: { FormName: 'ITR-1-old' } } } } }),
      new: side(),
    },
    recommended: { regime: 'new', reasonCode: 'lower_total' },
    warnings: ['Check the 80G aggregate claim.'],
    alerts: [],
    prefill: { unknownKeys: [], errors: [] },
    checks: { ran: ['L1', 'L2', 'L3'], leftOut: [] },
    ...over,
  }) as unknown as PipelineResult;

const decode = (href: string): unknown =>
  JSON.parse(decodeURIComponent(href.slice(href.indexOf(',') + 1)));

describe('downloadGuide — the payload', () => {
  it('hands over the chosen regime’s own json, byte for byte', () => {
    const payload = buildDownload(result(), 'old');

    expect(payload.json).toEqual(result().forms.old.json);
    expect(payload.json).not.toEqual(result().forms.new.json);
  });

  it('names the file after the form without doubling the prefix', () => {
    expect(buildDownload(result(), 'new').fileName).toBe('ITR-1-AY2026-27.json');
    expect(buildDownload(result({ forms: { old: side({ form: 'ITR-4' }), new: side({ form: 'ITR-4' }) } }), 'new').fileName).toBe(
      'ITR-4-AY2026-27.json',
    );
  });

  it('offers the payload as a download the browser can take', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);

    const link = container.querySelector('a[download]') as HTMLAnchorElement;
    expect(link.getAttribute('download')).toBe('ITR-1-AY2026-27.json');
    expect(decode(link.getAttribute('href') ?? '')).toEqual(result().forms.new.json);
  });
});

describe('downloadGuide — the checks', () => {
  it('shows the local file size and three utility import steps', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);
    expect(container.querySelector('.guide__download-size')?.textContent).toMatch(/bytes/i);
    expect(container.querySelectorAll('.guide__import-card')).toHaveLength(3);
    expect(screen.getByText(/open the offline utility/i)).toBeTruthy();
    expect(screen.getByText(/import the downloaded json/i)).toBeTruthy();
    expect(screen.getByText(/verify and submit/i)).toBeTruthy();
  });

  it('shows L1 and L2 verbatim, including their errors', async () => {
    await saveSession({
      result: result({
        forms: {
          old: side({ regime: 'old' }),
          new: side({ runs: { L1: { pass: true, errors: [] }, L2: { pass: false, errors: ['Verification: Place is required before filing.'] }, L3: { pass: false, errors: [] } } }),
        },
      }),
      chosenRegime: 'new',
    });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.getByText('Verification: Place is required before filing.')).toBeTruthy();
    expect(screen.getByText(/layer 2/i)).toBeTruthy();
  });

  it("renders L3's real verdict and its errors", async () => {
    await saveSession({
      result: result({
        forms: {
          old: side({ regime: 'old' }),
          new: side({
            runs: {
              L1: { pass: true, errors: [] },
              L2: { pass: true, errors: [] },
              L3: { pass: false, errors: ['ITR.ITR1.NewField: not in the utility template key-tree'] },
            },
          }),
        },
      }),
      chosenRegime: 'new',
    });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);

    const l3 = container.querySelector('[data-layer="L3"]');
    expect(l3?.textContent).toContain('Layer 3');
    expect(l3?.textContent).toContain('failed');
    expect(l3?.textContent).toContain('not in the utility template key-tree');
    expect(l3?.querySelector('[data-verdict="fail"]')).toBeTruthy();
  });

  it('carries the estimate label and the 234-I caveat', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.getByText('ESTIMATE')).toBeTruthy();
    expect(screen.getByText(/unaudited reading of the 234-I rule/i)).toBeTruthy();
  });

  it('lists the warnings it was given', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.getByText('Check the 80G aggregate claim.')).toBeTruthy();
    expect(screen.getByText('Only one employer certificate was read.')).toBeTruthy();
  });

  it('gives the failed layer its gold edge whether or not motion is allowed', async () => {
    await saveSession({
      chosenRegime: 'new',
      result: result({
        forms: {
          old: side({ regime: 'old' }),
          new: side({
            runs: {
              L1: { pass: true, errors: [] },
              L2: { pass: false, errors: ['Verification: Place is required before filing.'] },
              L3: { pass: false, errors: [] },
            },
          }),
        },
      }),
    });
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));

    try {
      const { container } = render(<DownloadGuide onDeleted={() => {}} />);

      // Reduced motion removes the shiver, never the state: a failed layer still looks failed.
      const failed = container.querySelector('[data-verdict="fail"]');
      const layer = failed?.closest('.guide__layer');
      expect(layer?.getAttribute('data-shiver')).toBe('yes');
      expect(layer?.hasAttribute('style')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('downloadGuide — what it may claim', () => {
  it('says what was checked, and never claims the utility will accept the file', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.getByText(/passed our own checks/i)).toBeTruthy();
    expect(screen.getByText(/do not replace the government utility/i)).toBeTruthy();
    expect(screen.queryByText(/will be accepted/i)).toBeNull();
  });

  it('claims nothing when a check failed', async () => {
    await saveSession({
      chosenRegime: 'new',
      result: result({
        forms: {
          old: side({ regime: 'old' }),
          new: side({
            runs: {
              L1: { pass: true, errors: [] },
              L2: { pass: false, errors: ['Verification: Place is required before filing.'] },
              L3: { pass: false, errors: [] },
            },
          }),
        },
      }),
    });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.queryByText(/passed our own checks/i)).toBeNull();
    // The scope of the checks is still stated even when they fail.
    expect(screen.getByText(/do not replace the government utility/i)).toBeTruthy();
  });

  it('claims nothing when the utility map check failed', async () => {
    await saveSession({
      chosenRegime: 'new',
      result: result({
        forms: {
          old: side({ regime: 'old' }),
          new: side({
            runs: {
              L1: { pass: true, errors: [] },
              L2: { pass: true, errors: [] },
              L3: { pass: false, errors: ['ITR.ITR1.NewField: not in the utility template key-tree'] },
            },
          }),
        },
      }),
    });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.queryByText(/passed our own checks/i)).toBeNull();
    expect(screen.getByText(/do not replace the government utility/i)).toBeTruthy();
  });

  it('claims nothing when a schedule was left out of the file', async () => {
    await saveSession({
      result: result({ checks: { ran: ['L1', 'L2'], leftOut: ['ScheduleAL'] } }),
      chosenRegime: 'new',
    });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.queryByText(/passed our own checks/i)).toBeNull();
  });
});

describe('downloadGuide — deleting everything', () => {
  it('keeps the session when deletion is cancelled', async () => {
    await saveSession({ result: result(), chosenRegime: 'new', answers: { pan: 'ABCPE1234F' } });
    const onDeleted = vi.fn();
    render(<DownloadGuide onDeleted={onDeleted} />);

    fireEvent.click(screen.getByRole('button', { name: /delete my data/i }));
    expect(await screen.findByRole('dialog', { name: /delete all your data/i })).toBeTruthy();
    expect(getSession().result).toEqual(result());
    expect(getSession().answers).toEqual({ pan: 'ABCPE1234F' });

    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getSession().result).toEqual(result());
    expect(getSession().answers).toEqual({ pan: 'ABCPE1234F' });
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('clears the session and calls onDeleted after confirmation', async () => {
    await saveSession({ result: result(), chosenRegime: 'new', answers: { pan: 'ABCPE1234F' } });
    const onDeleted = vi.fn();
    render(<DownloadGuide onDeleted={onDeleted} />);

    fireEvent.click(screen.getByRole('button', { name: /delete my data/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^delete everything$/i }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(getSession().result).toBeNull();
    expect(getSession().answers).toEqual({});
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('downloadGuide — before a regime is chosen', () => {
  it('refuses to offer a file and says what is missing', async () => {
    await saveSession({ result: result(), chosenRegime: null });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);

    expect(container.querySelector('a[download]')).toBeNull();
    expect(screen.getByText(/choose a regime/i)).toBeTruthy();
  });
});

describe('the utility guide', () => {
  it('has the same validated shape as the document guides', () => {
    const guide = utilityGuide();

    expect(guide.title.trim().length).toBeGreaterThan(0);
    expect(guide.steps.length).toBeGreaterThan(0);
    for (const step of guide.steps) expect(step.trim().length).toBeGreaterThan(0);
  });

  it('is rendered with the download so the file is usable', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    render(<DownloadGuide onDeleted={() => {}} />);

    expect(screen.getByText(utilityGuide().title)).toBeTruthy();
  });

  it('tells the filer to check Schedule Salary in the utility after import', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);

    const steps = container.querySelector('.guide__utility-steps');
    expect(steps?.textContent).toContain(
      'After importing into the CBDT utility, open Schedule Salary and check the gross figure matches before you proceed.',
    );
  });

  it('offers no download link when something must be fixed', async () => {
    await saveSession({
      result: result({
        forms: {
          old: side({ regime: 'old' }),
          new: side({
            runs: {
              L1: { pass: true, errors: [] },
              L2: { pass: false, errors: ['L2 broke'] },
              L3: { pass: true, errors: [] },
            },
          }),
        },
      }),
      chosenRegime: 'new',
    });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);

    expect(container.querySelector('a[download]')).toBeNull();
    expect(screen.getByText(/fix these/i)).toBeTruthy();
  });

  it('keeps the download when there is only a warning', async () => {
    await saveSession({ result: result(), chosenRegime: 'new' });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);

    expect(container.querySelector('a[download]')).not.toBeNull();
  });

  it('offers no file when the filing is stopped', async () => {
    await saveSession({
      result: result(),
      chosenRegime: 'new',
      facts: { business: false, professional: false, salary: false, house: 0, shares: false, carriedLoss: false, stops: ['crypto'] },
    });
    const { container } = render(<DownloadGuide onDeleted={() => {}} />);

    expect(container.querySelector('a[download]')).toBeNull();
    expect(screen.getByText(/crypto/i)).toBeTruthy();
  });
});
