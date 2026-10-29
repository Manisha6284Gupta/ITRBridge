import { describe, expect, it } from 'vitest';
import { LANDING, themeFor, themeStyle } from '../../../../src/ui/scenes/_landingPage/contract';

describe('the landing config', () => {
  it('names a block for every id it lists, and nothing else', () => {
    expect(LANDING.blocks.length).toBeGreaterThan(8);
    expect(new Set(LANDING.blocks).size).toBe(LANDING.blocks.length);
  });

  it('has a theme for its own preset', () => {
    expect(Object.keys(LANDING.presets)).toContain(LANDING.preset);
  });

  it('falls back to a declared preset rather than throwing on a typo', () => {
    const theme = themeFor({ ...LANDING, preset: 'nope' });
    expect(theme.accent).toMatch(/^#/);
  });

  it('turns a preset into custom properties, one per value', () => {
    const style = themeStyle(themeFor());
    expect(style['--land-accent']).toBe(themeFor().accent);
    // Taken from the preset, never hard-coded: switching preset must change the face too.
    expect(style['--land-font-display']).toBe(themeFor().fontDisplay);
    expect(Object.keys(style)).toHaveLength(Object.keys(themeFor()).length);
  });

  it('keeps every theme value non-empty, in both presets', () => {
    for (const [name, theme] of Object.entries(LANDING.presets)) {
      for (const [key, value] of Object.entries(theme)) {
        expect(value, `${name}.${key}`).toBeTruthy();
      }
    }
  });
});
