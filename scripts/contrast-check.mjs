#!/usr/bin/env node
function hexToRgb(hex) {
  const h = hex.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function lin(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function lum(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(a, b) {
  const l1 = lum(a), l2 = lum(b);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs = [
  ['ink', '#f4f4f6', 'bg', '#0b0b0f', 4.5],
  ['ink', '#f4f4f6', 'surf', '#14141b', 4.5],
  ['ink', '#f4f4f6', 'surf-2', '#1c1c26', 4.5],
  ['mute', '#a1a1b0', 'bg', '#0b0b0f', 4.5],
  ['mute', '#a1a1b0', 'surf', '#14141b', 4.5],
  ['mute', '#a1a1b0', 'surf-2', '#1c1c26', 4.5],
  ['acc', '#f5b83d', 'bg', '#0b0b0f', 3],
  ['bg', '#0b0b0f', 'acc', '#f5b83d', 4.5],
];
let failed = 0;
for (const [n1, c1, n2, c2, min] of pairs) {
  const r = contrast(c1, c2);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n1}(${c1}) on ${n2}(${c2}) = ${r.toFixed(2)} (min ${min})`);
}
if (failed) { console.error(`\n${failed} contrast failures`); process.exit(1); }
console.log('\nAll contrast checks passed');
