// UIUX-4 token contrast. Computed from the ledger tokens; no browser.
const hex = (v) => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
};
const mix = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p));
const themes = {
  light: { bg: '#f7f5f0', card: '#fffefa', ink: '#16140f', seal: '#0f5132', sealText: '#0f5132', sealTint: '#e4f0e9', gold: '#b08d57' },
  dark: { bg: '#12100c', card: '#1a1712', ink: '#f7f5f0', seal: '#0f5132', sealText: '#7fc9a4', sealTint: '#143126', gold: '#b08d57' },
};
for (const [name, t] of Object.entries(themes)) {
  const mint = mix(hex(t.seal), hex(t.card), 0.08);
  const changeHover = mix(hex(t.seal), hex(t.card), 0.07);
  const accent = mix(hex(t.seal), hex(t.gold), 0.65);
  console.log(name, {
    'facts__change hover (seal-text on 7% seal card)': contrast(hex(t.sealText), changeHover),
    'section__link hover (seal-text on card)': contrast(hex(t.sealText), hex(t.card)),
    'resume__new-here (seal-text on card)': contrast(hex(t.sealText), hex(t.card)),
    'spine__toast (seal-text on bg)': contrast(hex(t.sealText), hex(t.bg)),
    'old spine__toast (app-accent on bg)': contrast(accent, hex(t.bg)),
    'details toggle hover (seal-text on seal-tint)': contrast(hex(t.sealText), hex(t.sealTint)),
    'details-card icon (seal-text on mint)': contrast(hex(t.sealText), mint),
    'section-open dot (seal-text on card)': contrast(hex(t.sealText), hex(t.card)),
    'yes card icon (seal-text on seal-tint)': contrast(hex(t.sealText), hex(t.sealTint)),
  });
}
