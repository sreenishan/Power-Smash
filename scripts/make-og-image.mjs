// Builds the default Open Graph image (public/brand/og-default.jpg, 1200 x 630) and the touch icon (public/apple-touch-icon.png,
// 180 x 180) for the black and gold look (D-173). WhatsApp, Facebook and X link previews do not render SVG, so these are JPEG and PNG.
//
// Original work only: the owner's Power Smash logo artwork (public/brand/logo-powersmash.webp), the brief's heading outlined from
// Barlow Condensed (SIL OFL-1.1, the installed Fontsource files) with opentype.js, and plain shapes. No photo is invented.
// Rasterised with sharp, which is already installed as Astro's own image dependency (no new package).
//
// Run: node scripts/make-og-image.mjs   (re-run after changing the logo artwork or the heading)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';

const require = createRequire(import.meta.url);
/** A repository path, from this script's folder (the project path contains a space, so never URL.pathname). */
const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const sharp = require('sharp');

const W = 1200;
const H = 630;
const GOLD_STOPS = '<stop offset="0" stop-color="#ffe9a8"/><stop offset="0.45" stop-color="#ffc21a"/><stop offset="1" stop-color="#f3a10b"/>';

const font = (file) => {
  const buf = readFileSync(new URL(`../node_modules/@fontsource/barlow-condensed/files/${file}`, import.meta.url));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const bold = font('barlow-condensed-latin-800-normal.woff');
const italic = font('barlow-condensed-latin-800-italic.woff');
const label = font('barlow-condensed-latin-600-normal.woff');

/** One line of text as an SVG path (outlined, so the PNG never depends on an installed font). */
function line(f, text, x, y, size, fill, letterSpacing = 0) {
  let cursor = x;
  const parts = [];
  for (const ch of text) {
    const glyph = f.charToGlyph(ch);
    parts.push(glyph.getPath(cursor, y, size).toPathData(2));
    cursor += (glyph.advanceWidth / f.unitsPerEm) * size + letterSpacing;
  }
  return { svg: `<path fill="${fill}" d="${parts.join('')}"/>`, width: cursor - x };
}

async function ogImage() {
  const art = await sharp(here('../public/brand/logo-powersmash.webp'))
    .resize(470, 470)
    .png()
    .toBuffer();
  const heading = [
    line(bold, 'YOUR TOURNAMENT.', 72, 186, 66, '#ffffff', 1),
    line(bold, 'YOUR PLAYERS.', 72, 252, 66, '#ffffff', 1),
    line(bold, 'THEIR BEST MOMENTS.', 72, 318, 66, '#ffffff', 1),
    line(italic, 'CAPTURED BY', 72, 396, 66, 'url(#gold)', 1),
    line(italic, 'POWER SMASH.', 72, 462, 66, 'url(#gold)', 1),
  ];
  const kicker = line(label, 'BADMINTON TOURNAMENT VIDEO COVERAGE', 112, 112, 22, '#f6dc9b', 3.2);
  const footer = line(label, 'POWERSMASH.IN', 72, 572, 24, '#aaa69f', 3);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">${GOLD_STOPS}</linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.05" r="0.75"><stop offset="0" stop-color="#ffc21a" stop-opacity="0.28"/><stop offset="1" stop-color="#ffc21a" stop-opacity="0"/></radialGradient>
    <radialGradient id="glow2" cx="0" cy="1" r="0.6"><stop offset="0" stop-color="#ffaa00" stop-opacity="0.12"/><stop offset="1" stop-color="#ffaa00" stop-opacity="0"/></radialGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0e10"/><stop offset="1" stop-color="#070708"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect width="${W}" height="${H}" fill="url(#glow2)"/>
  <g fill="none" stroke="#ffffff" stroke-opacity="0.07" stroke-width="2"><path d="M640 630 L780 420 H1140 L1200 520"/><path d="M960 420 V630 M700 540 H1200"/></g>
  <rect x="72" y="102" width="28" height="2" fill="url(#gold)"/>
  ${kicker.svg}
  ${heading.map((h) => h.svg).join('\n  ')}
  ${footer.svg}
  <g transform="translate(680 80)">
    <rect x="-14" y="-14" width="498" height="498" rx="30" fill="none"/>
    <path d="M-14 26 V-14 H26 M444 -14 H484 V26 M484 444 V484 H444 M26 484 H-14 V444" stroke="url(#gold)" stroke-width="4" fill="none"/>
  </g>
</svg>`;
  const rounded = await sharp(art)
    .composite([{ input: Buffer.from(`<svg width="470" height="470"><rect width="470" height="470" rx="26" fill="#fff"/></svg>`), blend: 'dest-in' }])
    .png()
    .toBuffer();
  await sharp(Buffer.from(svg))
    .composite([{ input: rounded, left: 680, top: 80 }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(here('../public/brand/og-default.jpg'));
  console.log('public/brand/og-default.jpg', W, 'x', H);
}

async function touchIcon() {
  const svg = readFileSync(here('../public/favicon.svg'), 'utf8');
  await sharp(Buffer.from(svg)).resize(180, 180).png().toFile(here('../public/apple-touch-icon.png'));
  console.log('public/apple-touch-icon.png 180 x 180');
}

await ogImage();
await touchIcon();
