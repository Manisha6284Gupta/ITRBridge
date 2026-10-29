// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  THEME_KEY,
  applyTheme,
  readStoredTheme,
  resolveTheme,
  storeTheme,
} from '../../../src/ui/theme/theme';
import { bootstrapTheme } from '../../../src/ui/theme/bootstrap';

const ROOT = process.cwd();
const FONT_SHEETS = ['ledger.css', 'fonts-paper.css', 'fonts-ledger.css'];
const CSS = FONT_SHEETS.map((name) => readFileSync(join(ROOT, 'src/ui/theme', name), 'utf8')).join('\n');
const README = readFileSync(join(ROOT, 'public/fonts/README.md'), 'utf8');

function block(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = CSS.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`no CSS block for ${selector}`);
  return match[1];
}

function token(selector: string, name: string): string {
  const match = block(selector).match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`no ${name} in ${selector}`);
  return match[1].trim();
}

describe('resolveTheme', () => {
  it('follows the device when nothing is stored', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
  });

  it('lets an explicit choice win over the device', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('ignores junk values', () => {
    expect(resolveTheme('sepia', false)).toBe('light');
  });
});

describe('theme storage', () => {
  it('round-trips the choice', () => {
    storeTheme('dark');
    expect(readStoredTheme()).toBe('dark');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  it('warns instead of throwing when the store rejects the write', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(() => storeTheme('light')).not.toThrow();
    expect(warn).toHaveBeenCalled();
    vi.unstubAllGlobals();
    warn.mockRestore();
  });
});

describe('bootstrapTheme', () => {
  it('sets data-theme before paint from the stored choice', () => {
    const attrs: Record<string, string> = {};
    const root = { setAttribute: (name: string, value: string) => void (attrs[name] = value) };
    storeTheme('dark');
    bootstrapTheme(root, false);
    expect(attrs['data-theme']).toBe('dark');
  });

  it('falls back to the device preference', () => {
    const attrs: Record<string, string> = {};
    const root = { setAttribute: (name: string, value: string) => void (attrs[name] = value) };
    window.localStorage.clear();
    bootstrapTheme(root, true);
    expect(attrs['data-theme']).toBe('dark');
    applyTheme(root, 'light');
    expect(attrs['data-theme']).toBe('light');
  });
});

describe('ledger tokens (spec §3.1)', () => {
  it('pins the light palette', () => {
    expect(token(':root', '--ledger-bg')).toBe('#f7f5f0');
    expect(token(':root', '--ledger-ink')).toBe('#16140f');
    expect(token(':root', '--ledger-ink-2')).toBe('#57534a');
    expect(token(':root', '--ledger-hairline')).toBe('#ddd8cc');
    expect(token(':root', '--ledger-card')).toBe('#fffefa');
    expect(token(':root', '--ledger-seal')).toBe('#0f5132');
    expect(token(':root', '--ledger-gold')).toBe('#b08d57');
  });

  it('pins the dark overrides', () => {
    expect(token(":root[data-theme='dark']", '--ledger-bg')).toBe('#12100c');
    expect(token(":root[data-theme='dark']", '--ledger-ink')).toBe('#f7f5f0');
    expect(token(":root[data-theme='dark']", '--ledger-ink-2')).toBe('#a8a396');
    expect(token(":root[data-theme='dark']", '--ledger-hairline')).toBe('#2a2721');
    expect(token(":root[data-theme='dark']", '--ledger-card')).toBe('#1a1712');
  });

  it('names the three self-hosted faces', () => {
    expect(token(':root', '--ledger-font-display')).toContain('Fraunces');
    expect(token(':root', '--ledger-font-body')).toContain('Space Grotesk');
    expect(token(':root', '--ledger-font-mono')).toContain('JetBrains Mono');
  });
});

describe('self-hosted fonts', () => {
  const referenced = [...CSS.matchAll(/url\(\s*['"]?\/fonts\/([^'")]+)/g)].map((m) => m[1]);

  it('references font files that exist', () => {
    expect(referenced.length).toBeGreaterThan(0);
    for (const file of referenced) {
      expect(existsSync(join(ROOT, 'public/fonts', file)), file).toBe(true);
    }
  });

  it('ships no unreferenced woff2 file', () => {
    const onDisk = readdirSync(join(ROOT, 'public/fonts')).filter((f) => f.endsWith('.woff2'));
    expect([...onDisk].sort()).toEqual([...referenced].sort());
  });

  it('stays under every recorded cap', () => {
    const caps = new Map(
      [...README.matchAll(/\|\s*([\w.-]+\.woff2)\s*\|\s*(\d+)\s*\|/g)].map((m) => [m[1], Number(m[2])]),
    );
    expect(caps.size).toBe(referenced.length);
    for (const file of referenced) {
      const cap = caps.get(file);
      expect(cap, `no cap for ${file}`).toBeTypeOf('number');
      const bytes = statSync(join(ROOT, 'public/fonts', file)).size;
      expect(bytes, `${file} is ${bytes} B`).toBeLessThanOrEqual(cap as number);
    }
  });

  it('carries the rupee sign subset', () => {
    expect(CSS).toContain('U+20AD-20C4');
  });
});

describe('the theme toggle sheet', () => {
  it('styles the toggle once, in the sheet both pages load', () => {
    const shared = readFileSync(join(ROOT, 'src/ui/theme/ledger.css'), 'utf8');
    const app = readFileSync(join(ROOT, 'src/ui/theme/app.css'), 'utf8');

    expect(shared).toContain('.theme-toggle');
    expect(app).not.toContain('.theme-toggle');
  });
});
