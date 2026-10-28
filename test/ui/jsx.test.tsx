import { describe, expect, it } from 'vitest';

const element = <div data-testid="scaffold" />;

describe('.tsx tests', () => {
  it('compile and run under the repository toolchain', () => {
    expect(element.type).toBe('div');
    expect(element.props['data-testid']).toBe('scaffold');
  });
});
