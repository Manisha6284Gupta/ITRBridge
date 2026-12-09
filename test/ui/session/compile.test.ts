// UI-16: the compile catch is what hands the manual-review screen its reasons list,
// so a joined 80C/80D refusal must arrive as one reason per sentence.
import { describe, expect, it } from 'vitest';
import { compileFiling } from '../../../src/ui/session/compile';
import { form16Summary, identityFrag, verification } from '../../fixtures/compile';

describe('compileFiling', () => {
  it('lists the 80C and 80D no-detail sentences as separate reasons', async () => {
    const reply = await compileFiling({
      seq: 1,
      inputs: {
        form16: [form16Summary()],
        manualIdentity: identityFrag(),
        verification,
        manual: { deductionsOld: { '80c': 15_000_000, '80d': 2_500_000 } },
        today: '2026-07-01',
      },
    });

    expect(reply.status).toBe('error');
    if (reply.status !== 'error') return;
    expect(reply.error.code).toBe('manual_review_needed');
    expect(reply.error.reasons).toHaveLength(2);
    expect(reply.error.reasons[0]).toMatch(/^Section 80C is claimed \(₹1,50,000\)/);
    expect(reply.error.reasons[1]).toMatch(/^Section 80D is claimed \(₹25,000\)/);
  });
});
