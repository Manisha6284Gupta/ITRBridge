// Shared helpers for the UX-2 mobile/accessibility audit. Read-only: writes screenshots and
// scratch JSON only.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

export const BASE = 'http://localhost:4321';
export const OUT = 'status/audit-ui/shots';
export const SCRATCH = 'status/audit-ui/scratch';
mkdirSync(OUT, { recursive: true });
mkdirSync(SCRATCH, { recursive: true });

export async function launch(viewport = { width: 390, height: 844 }, extra = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, ...extra });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push('PAGEERROR ' + e.message));
  return { browser, context, page, consoleErrors };
}

export async function killToolbar(page) {
  await page
    .evaluate(() => {
      for (const el of document.querySelectorAll('astro-dev-toolbar')) {
        el.style.setProperty('display', 'none', 'important');
      }
    })
    .catch(() => {});
}

export async function shot(page, name, { fullPage = true } = {}) {
  await killToolbar(page);
  await page.screenshot({ path: `${OUT}/ux2-${name}.png`, fullPage });
}

export async function view(page) {
  return page.locator('[data-view]').getAttribute('data-view').catch(() => null);
}

export async function overflow(page) {
  return page.evaluate(() => {
    const inner = window.innerWidth;
    const doc = document.documentElement;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (rect.right > inner + 1 || rect.left < -1) {
        offenders.push({
          tag: el.tagName,
          cls: String(el.className).slice(0, 90),
          text: (el.textContent ?? '').trim().slice(0, 70),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        });
        if (offenders.length >= 12) break;
      }
    }
    return {
      innerWidth: inner,
      scrollWidth: doc.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      overflow: doc.scrollWidth > inner + 1,
      offenders,
    };
  });
}

export async function touchTargets(page) {
  return page.evaluate(() => {
    const seen = new Set();
    const bad = [];
    const good = [];
    const name = (el) => {
      const label = el.getAttribute('aria-label');
      if (label) return label.trim();
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ');
        if (text.trim()) return text.trim();
      }
      const shown = (el.innerText ?? '').trim().replace(/\s+/g, ' ');
      if (shown) return shown.slice(0, 70);
      const raw = (el.textContent ?? '').trim().replace(/\s+/g, ' ');
      if (raw) return raw.slice(0, 70);
      const title = el.getAttribute('title');
      if (title) return title.trim();
      const wrap = el.closest('label');
      if (wrap) return (wrap.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 70);
      return '(' + el.tagName.toLowerCase() + ' with no name)';
    };
    const candidates = document.querySelectorAll(
      'a[href], button, input, select, textarea, summary, [role="button"], [role="radio"], [role="checkbox"], [role="switch"]',
    );
    for (const el of candidates) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const type = (el.getAttribute('type') ?? '').toLowerCase();
      let target = el;
      if ((type === 'radio' || type === 'checkbox') && el.closest('label')) target = el.closest('label');
      const rect = target.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const key = `${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)},${Math.round(rect.height)},${name(el)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const item = {
        tag: target.tagName,
        type: type || undefined,
        name: name(el),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      };
      if (rect.width < 44 || rect.height < 44) bad.push(item);
      else good.push(item);
    }
    return { bad, goodCount: good.length, badCount: bad.length };
  });
}

export async function a11y(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const accName = (el) => {
      const label = el.getAttribute('aria-label');
      if (label && label.trim()) return label.trim();
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ')
          .trim();
        if (text) return text;
      }
      const shown = (el.innerText ?? '').trim();
      if (shown) return shown.slice(0, 70);
      const raw = (el.textContent ?? '').trim().replace(/\s+/g, ' ');
      if (raw) return raw.slice(0, 70);
      const img = el.querySelector('img[alt]');
      if (img?.getAttribute('alt')?.trim()) return img.getAttribute('alt').trim();
      return el.getAttribute('title')?.trim() ?? '';
    };
    const unnamed = [...document.querySelectorAll('button, a[href], [role="button"], [role="switch"]')]
      .filter(visible)
      .filter((el) => accName(el) === '')
      .map((el) => ({ tag: el.tagName, cls: String(el.className).slice(0, 80), html: el.outerHTML.slice(0, 140) }));
    const exp = [...document.querySelectorAll('[aria-expanded]')].filter(visible);
    const collapsibles = {
      count: exp.length,
      values: exp.slice(0, 20).map((el) => el.getAttribute('aria-expanded')),
      withControls: exp.filter((el) => el.hasAttribute('aria-controls')).length,
    };
    const requiredFields = [...document.querySelectorAll('input, select, textarea')]
      .filter(visible)
      .map((el) => {
        const id = el.id;
        const field = el.closest('[data-field]') ?? el.closest('label') ?? el.parentElement;
        const marker = field?.querySelector('.section__need[data-required="yes"]') !== null;
        const aria = el.getAttribute('aria-required');
        const native = el.hasAttribute('required');
        return { id, marker, aria, native, type: el.getAttribute('type') };
      });
    const mismatches = requiredFields.filter(
      (f) => f.marker && f.aria !== 'true' && !f.native,
    );
    const labelled = [...document.querySelectorAll('input, select, textarea')]
      .filter(visible)
      .filter((el) => {
        if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return true;
        if (el.closest('label')) return true;
        if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return true;
        return false;
      }).length;
    const fields = [...document.querySelectorAll('input, select, textarea')].filter(visible).length;
    const lang = document.documentElement.getAttribute('lang');
    const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((el) => el.innerText.trim());
    return { unnamed, collapsibles, requiredMismatches: mismatches, labelCoverage: { labelled, fields }, lang, alerts };
  });
}

export async function contrast(page) {
  return page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    const parse = (value) => {
      if (!value) return null;
      ctx.fillStyle = '#000000';
      try {
        ctx.fillStyle = value;
      } catch {
        return null;
      }
      const out = String(ctx.fillStyle);
      if (/^#[0-9a-f]{6}$/i.test(out)) {
        return {
          r: parseInt(out.slice(1, 3), 16),
          g: parseInt(out.slice(3, 5), 16),
          b: parseInt(out.slice(5, 7), 16),
          a: 1,
        };
      }
      if (/^#[0-9a-f]{3}$/i.test(out)) {
        return {
          r: parseInt(out[1] + out[1], 16),
          g: parseInt(out[2] + out[2], 16),
          b: parseInt(out[3] + out[3], 16),
          a: 1,
        };
      }
      const m = /rgba?\(([^)]+)\)/i.exec(out);
      if (m) {
        const parts = m[1].split(/[,/ ]+/).filter(Boolean).map(Number);
        if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
      }
      const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/i.exec(out);
      if (srgb) {
        return {
          r: Number(srgb[1]) * 255,
          g: Number(srgb[2]) * 255,
          b: Number(srgb[3]) * 255,
          a: srgb[4] === undefined ? 1 : Number(srgb[4]),
        };
      }
      return null;
    };
    const over = (fg, bg) => ({
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a),
      a: fg.a + bg.a * (1 - fg.a),
    });
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a, b) => {
      const l1 = lum(a);
      const l2 = lum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const bgOf = (el) => {
      const chain = [];
      for (let node = el; node !== null; node = node.parentElement) chain.push(node);
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      let gradient = false;
      for (const node of chain.reverse()) {
        const s = getComputedStyle(node);
        if (s.backgroundImage !== 'none') gradient = true;
        const c = parse(s.backgroundColor);
        if (c !== null && c.a > 0) bg = over(c, bg);
      }
      return { bg, gradient };
    };
    const label = (el) => {
      const cls = String(el.className).split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      const text = (el.innerText ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 45);
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} "${text}"`;
    };
    const bad = [];
    let skipped = 0;
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const ownText = [...el.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join('')
        .trim();
      if (ownText.length < 2) continue;
      const fg = parse(s.color);
      if (!fg || fg.a === 0) continue;
      const { bg, gradient } = bgOf(el);
      // A gradient under the text makes the sampled colour a guess; those are checked by hand.
      if (gradient) {
        skipped += 1;
        continue;
      }
      const actual = over(fg, bg);
      const size = Number.parseFloat(s.fontSize);
      const bold = Number(s.fontWeight) >= 700;
      const large = size >= 24 || (size >= 18.66 && bold);
      const required = large ? 3 : 4.5;
      const r = ratio(actual, bg);
      const disabled =
        el.closest(':disabled') !== null || el.closest('[disabled]') !== null || el.closest('[aria-disabled="true"]') !== null;
      if (r < required) {
        bad.push({
          el: label(el),
          ratio: Math.round(r * 100) / 100,
          required,
          size,
          bold,
          disabled,
          color: s.color,
          bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
        });
      }
    }
    bad.sort((a, b) => a.ratio - b.ratio);
    return { bad: bad.slice(0, 25), badCount: bad.length, skippedCount: skipped };
  });
}

export async function tabWalk(page, steps = 25) {
  const trail = [];
  for (let i = 0; i < steps; i += 1) {
    await page.keyboard.press('Tab');
    const item = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return { tag: 'BODY' };
      const s = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const name =
        el.getAttribute('aria-label') ||
        el.innerText?.trim().replace(/\s+/g, ' ').slice(0, 50) ||
        el.getAttribute('title') ||
        el.id ||
        '';
      return {
        tag: el.tagName,
        name,
        id: el.id,
        type: el.getAttribute('type') ?? undefined,
        html: el.outerHTML.slice(0, 150),
        cls: String(el.className).slice(0, 70),
        focusVisible: el.matches(':focus-visible'),
        outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`,
        boxShadow: s.boxShadow.slice(0, 80),
        onScreen: rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0,
        y: Math.round(rect.top),
      };
    });
    trail.push(item);
  }
  return trail;
}

export const MANUAL = {
  'section-pan': 'ABCPE1234F',
  'section-firstName': 'Ravi',
  'section-lastName': 'Sharma',
  'section-dob': '15/01/1990',
  'section-email': 'ravi.sharma@example.com',
  'section-mobile': '9876543210',
  'section-residenceNo': '12A',
  'section-localityOrArea': 'Kothrud',
  'section-cityOrTownOrDistrict': 'Pune',
  'section-pinCode': '411038',
  'section-fatherName': 'Suresh Sharma',
  'section-place': 'Pune',
};

export async function answerFacts(page) {
  if ((await page.locator('[data-fact="income"]').count()) === 0) {
    await page.getByRole('button', { name: /open questions/i }).click();
  }
  await page.locator('[data-fact="income"]').getByRole('radio', { name: 'Professional', exact: true }).click();
  await page.locator('[data-fact="house"]').getByRole('button', { name: 'None', exact: true }).click();
  await page.locator('[data-fact="shares"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('[data-fact="carriedLoss"]').getByRole('button', { name: 'No', exact: true }).click();
  await page.locator('.section__next').click();
  await page.getByRole('button', { name: /open details/i }).waitFor();
}

export async function fillDetails(page) {
  await page.getByRole('button', { name: /open details/i }).click();
  for (const toggle of await page.locator('.details-card__toggle').all()) {
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  }
  await page.getByRole('button', { name: /add bank account/i }).click();
  await page.locator('#section-bankRows-0-bankName').fill('HDFC Bank');
  await page.locator('#section-bankRows-0-accountNumber').fill('1234567890');
  await page.locator('#section-bankRows-0-ifsc').fill('HDFC0001234');
  await page.locator('#section-bankRows-0-accountType').selectOption('SB');
  await page.locator('#section-bankRows-0-confirmAccountNumber').fill('1234567890');
  for (const [id, value] of Object.entries(MANUAL)) await page.locator(`#${id}`).fill(value);
  await page.locator('[data-field="revised"]').getByRole('radio', { name: 'No', exact: true }).click();
  await page.locator('#section-state').selectOption('Maharashtra');
  await page.locator('#section-capacity').selectOption('S');
}

export async function fillSalary(page) {
  const header = page.locator('[data-field="salaryRows"] .collapsible-card__toggle').first();
  if ((await header.getAttribute('aria-expanded')) === 'false') await header.click();
  await page.locator('#section-salaryRows-0-employerName').fill('Acme Systems Pvt Ltd');
  await page.locator('#section-salaryRows-0-grossSalary').fill('1200000');
  await page.locator('#section-salaryRows-0-tds').fill('0');
  await page.locator('#section-salaryRows-0-employerAddress').fill('Acme House');
  await page.locator('#section-salaryRows-0-employerCity').fill('Pune');
  await page.locator('#section-salaryRows-0-employerState').selectOption('Maharashtra');
  await page.locator('#section-salaryRows-0-natureOfEmployment').selectOption('OTH');
}

/** The manual path from /app to the open Paid section (the step before compile). */
export async function walkToPaid(page) {
  await page.goto(BASE + '/app');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /fill step by step/i }).click();
  await page.waitForTimeout(600);
  await answerFacts(page);
  await fillDetails(page);
  await page.locator('.section__next').click();
  await page.locator('.about-overview__next').click();
  await page.locator('.section-menu__next').click();
  await page.waitForTimeout(500);
  await fillSalary(page);
  await page.locator('.section__next').click();
  await page.waitForTimeout(500);
  await page.locator('.section__next').click();
  await page.waitForTimeout(600);
  await page.locator('.section-menu__next').click();
  await page.waitForTimeout(500);
  await page.locator('.section__next').click();
  await page.waitForTimeout(500);
}

export async function readSession(page) {
  return page.evaluate(() =>
    new Promise((resolve, reject) => {
      const open = indexedDB.open('itrbridge', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('session');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('session', 'readonly');
        const req = tx.objectStore('session').get('current');
        req.onsuccess = () => {
          db.close();
          resolve(req.result ?? null);
        };
        req.onerror = () => reject(req.error);
      };
    }),
  );
}

export async function writeSession(page, session) {
  return page.evaluate(
    (next) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('itrbridge', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('session');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('session', 'readwrite');
          tx.objectStore('session').put(next, 'current');
          tx.oncomplete = () => {
            db.close();
            resolve(true);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    session,
  );
}

/** Compile the captured answers through the app's own buildManualInputs + compilePipeline. */
export function compileSession() {
  execFileSync(
    process.execPath,
    ['node_modules/vitest/vitest.mjs', 'run', '--config', 'status/audit-ui/scratch/ux2-vitest.config.ts'],
    { stdio: 'inherit' },
  );
}

export function saveJson(name, data) {
  writeFileSync(`${SCRATCH}/${name}`, JSON.stringify(data, null, 1));
}

export function readJson(name) {
  return JSON.parse(readFileSync(`${SCRATCH}/${name}`, 'utf8'));
}
