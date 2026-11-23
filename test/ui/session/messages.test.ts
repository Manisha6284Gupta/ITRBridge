import { describe, expect, it } from 'vitest';
import { humanMessage } from '../../../src/ui/session/messages';

describe('humanMessage', () => {
  it('turns a known employer path into a sentence with no path', () => {
    const message = humanMessage(
      'employers[0] (Acme Systems): TDS unavailable - TDS row not written',
    );

    expect(message).toBe(
      'TDS for Acme Systems is missing, so the TDS row was not written. Add the TDS in Salary.',
    );
    expect(message).not.toContain('employers[');
  });

  it('keeps an unknown path, and says it could not be placed', () => {
    const original = 'mystery[2]: something the screen does not know';
    const message = humanMessage(original);

    expect(message).toContain(original);
    expect(message).toMatch(/could not be placed/i);
  });

  it('leaves a plain sentence alone', () => {
    expect(humanMessage('Check the interest figures before filing.')).toBe(
      'Check the interest figures before filing.',
    );
  });
});
