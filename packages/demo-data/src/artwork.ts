/**
 * Generated placeholder artwork for the demo films (docs/01 §8): no copyrighted images are stored.
 * A poster is the film's two colours, a simple motif, the original title and the year; a backdrop is
 * the same colours and motif, wide. The seed writes these SVG files under /media (docs/02 §4.6) and
 * the mock API serves the same images in development. Same look as the approved D1 prototype.
 *
 * SVG files shown with <img> can't use the page's web fonts, so the title uses a condensed font
 * stack that most systems have, and is wrapped for the widest of them.
 */
import type { DemoFilm, PosterMotif } from './types';

/** Motifs drawn in a 200 × 300 box, in white at low opacity over the film's colours. */
const MOTIFS: Record<PosterMotif, string> = {
  orb: '<circle cx="140" cy="95" r="56" fill="rgba(255,255,255,.2)"/><ellipse cx="140" cy="95" rx="92" ry="17" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="2" transform="rotate(-14 140 95)"/><circle cx="40" cy="40" r="2" fill="#fff" opacity=".7"/><circle cx="70" cy="160" r="1.5" fill="#fff" opacity=".6"/><circle cx="28" cy="112" r="1.2" fill="#fff" opacity=".5"/><circle cx="96" cy="22" r="1.4" fill="#fff" opacity=".6"/>',
  rays: '<g stroke="rgba(255,255,255,.15)" stroke-width="12"><path d="M100 330 L-40 0"/><path d="M100 330 L22 0"/><path d="M100 330 L82 0"/><path d="M100 330 L142 0"/><path d="M100 330 L204 0"/><path d="M100 330 L262 0"/></g><circle cx="100" cy="300" r="64" fill="rgba(255,255,255,.2)"/>',
  grid: '<g stroke="rgba(255,255,255,.24)" stroke-width="1.2" fill="none"><path d="M0 168H200M0 182H200M0 201H200M0 228H200M0 268H200"/><path d="M100 150 L-100 300M100 150 L-20 300M100 150 L60 300M100 150 L140 300M100 150 L220 300M100 150 L300 300"/></g><circle cx="100" cy="104" r="26" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2"/><circle cx="100" cy="104" r="8" fill="rgba(255,255,255,.5)"/>',
  bars: '<g fill="rgba(255,255,255,.14)"><rect x="18" y="60" width="14" height="240"/><rect x="46" y="112" width="14" height="188"/><rect x="74" y="30" width="14" height="270"/><rect x="102" y="140" width="14" height="160"/><rect x="130" y="82" width="14" height="218"/><rect x="158" y="122" width="14" height="178"/></g>',
  waves:
    '<g fill="none" stroke="rgba(255,255,255,.3)" stroke-width="2"><path d="M-10 120 C30 100 70 140 110 120 S190 100 210 120"/><path d="M-10 145 C30 125 70 165 110 145 S190 125 210 145"/><path d="M-10 170 C30 150 70 190 110 170 S190 150 210 170"/><path d="M-10 195 C30 175 70 215 110 195 S190 175 210 195"/></g><circle cx="150" cy="60" r="22" fill="rgba(255,255,255,.3)"/>',
  arch: '<g fill="none" stroke="rgba(255,255,255,.26)" stroke-width="3"><path d="M30 300V150a70 70 0 0 1 140 0v150"/><path d="M55 300V155a45 45 0 0 1 90 0v145"/><path d="M80 300V160a20 20 0 0 1 40 0v140"/></g><circle cx="100" cy="64" r="6" fill="rgba(255,255,255,.5)"/>',
  diamond:
    '<g fill="none" stroke="rgba(255,255,255,.32)" stroke-width="2"><rect x="60" y="50" width="80" height="80" transform="rotate(45 100 90)"/><rect x="75" y="65" width="50" height="50" transform="rotate(45 100 90)"/></g><rect x="88" y="78" width="24" height="24" transform="rotate(45 100 90)" fill="rgba(255,255,255,.36)"/>',
  dunes:
    '<circle cx="140" cy="88" r="30" fill="rgba(255,236,200,.6)"/><path d="M0 178 C50 158 90 172 130 184 S190 168 200 172 V300 H0z" fill="rgba(0,0,0,.18)"/><path d="M0 214 C60 194 110 214 150 222 S195 208 200 210 V300 H0z" fill="rgba(0,0,0,.26)"/>',
};

/** The desert scene of the approved home page hero, used as the backdrop of films with the dunes motif. */
const DUNE_SCENE = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A0A10"/><stop offset=".55" stop-color="#7A2219"/><stop offset="1" stop-color="#D9773F"/></linearGradient><radialGradient id="sun"><stop offset="0" stop-color="#FFE2A8"/><stop offset=".55" stop-color="#F6B25E" stop-opacity=".7"/><stop offset="1" stop-color="#F6B25E" stop-opacity="0"/></radialGradient><linearGradient id="d1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C4643A"/><stop offset="1" stop-color="#9A4228"/></linearGradient><linearGradient id="d2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9C3F26"/><stop offset="1" stop-color="#6E2519"/></linearGradient><linearGradient id="d3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6A2418"/><stop offset="1" stop-color="#3E140F"/></linearGradient><linearGradient id="d4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A120F"/><stop offset="1" stop-color="#1A0A0E"/></linearGradient></defs><rect width="1600" height="700" fill="url(#sky)"/><circle cx="1120" cy="360" r="270" fill="url(#sun)" opacity=".6"/><circle cx="1120" cy="360" r="112" fill="#FBD08A"/><circle cx="1330" cy="150" r="26" fill="#F7E6CC" opacity=".8"/><circle cx="1392" cy="198" r="11" fill="#F7E6CC" opacity=".6"/><path d="M0 430 C220 380 380 400 560 425 C760 452 900 372 1120 388 C1300 400 1450 440 1600 420 V700 H0z" fill="url(#d1)"/><path d="M0 430 C220 380 380 400 560 425 C760 452 900 372 1120 388 C1300 400 1450 440 1600 420" fill="none" stroke="#F2B07A" stroke-opacity=".5" stroke-width="2"/><path d="M0 500 C180 470 330 455 520 488 C700 520 860 470 1040 462 C1240 454 1400 500 1600 482 V700 H0z" fill="url(#d2)"/><path d="M0 500 C180 470 330 455 520 488 C700 520 860 470 1040 462 C1240 454 1400 500 1600 482" fill="none" stroke="#E08A5C" stroke-opacity=".45" stroke-width="2"/><g fill="#2A0D0C"><path d="M1052 463 l3-16 h4 l3 16z"/><circle cx="1057" cy="443" r="3.2"/><path d="M1074 465 l2.6-13 h3.4 l2.6 13z"/><circle cx="1078.3" cy="448.5" r="2.7"/></g><path d="M0 575 C260 540 420 560 640 590 C860 620 1040 548 1260 556 C1420 562 1520 590 1600 584 V700 H0z" fill="url(#d3)"/><path d="M0 650 C300 620 600 640 900 660 C1150 676 1400 640 1600 650 V700 H0z" fill="url(#d4)"/>`;

const FONT_STACK =
  "'IBM Plex Sans Condensed','Bahnschrift SemiBold Condensed','Roboto Condensed','Arial Narrow','Helvetica Neue',Arial,sans-serif";

const POSTER_WIDTH = 200;
const TEXT_WIDTH = POSTER_WIDTH * 0.84;
/** Average glyph width of the widest fallback font (Arial), as a share of the font size. */
const GLYPH_WIDTH = 0.56;
const MAX_LINES = 3;

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Splits a title into at most 3 lines that fit the poster, shrinking the type when needed. */
export function wrapTitle(title: string): { lines: string[]; fontSize: number } {
  const words = title.split(/\s+/).filter(Boolean);
  for (let fontSize = 26; fontSize >= 14; fontSize -= 2) {
    const maxChars = Math.floor(TEXT_WIDTH / (fontSize * GLYPH_WIDTH));
    if (words.some((word) => word.length > maxChars)) continue;
    const lines: string[] = [];
    for (const word of words) {
      const last = lines[lines.length - 1];
      if (last !== undefined && last.length + 1 + word.length <= maxChars) {
        lines[lines.length - 1] = `${last} ${word}`;
      } else {
        lines.push(word);
      }
    }
    if (lines.length <= MAX_LINES) return { lines, fontSize };
  }
  return { lines: [title], fontSize: 14 };
}

function gradient(film: DemoFilm): string {
  const [from, to] = film.poster.colors;
  return `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
}

/** A 2:3 poster: colours, motif, a dark fade at the bottom, the original title and the year. */
export function posterSvg(film: DemoFilm): string {
  const { lines, fontSize } = wrapTitle(film.originalTitle);
  const lineHeight = fontSize * 1.04;
  const lastBaseline = 300 * 0.88;
  const text = lines
    .map((line, index) => {
      const y = lastBaseline - (lines.length - 1 - index) * lineHeight;
      return `<text x="17" y="${y.toFixed(1)}">${escapeXml(line)}</text>`;
    })
    .join('');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" width="400" height="600">`,
    `<defs>${gradient(film)}<linearGradient id="fade" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".62"/><stop offset=".58" stop-color="#000" stop-opacity="0"/></linearGradient></defs>`,
    `<rect width="200" height="300" fill="url(#bg)"/>`,
    MOTIFS[film.poster.motif],
    `<rect width="200" height="300" fill="url(#fade)"/>`,
    `<g fill="#fff" font-family="${FONT_STACK}" font-weight="600" font-stretch="condensed" font-size="${fontSize}">${text}</g>`,
    `<text x="17" y="${300 * 0.95}" fill="#fff" fill-opacity=".78" font-family="${FONT_STACK}" font-weight="500" font-size="14">${film.year}</text>`,
    `</svg>`,
  ].join('');
}

/** A 16:7 backdrop for page headers: the film's colours and motif, no text. */
export function backdropSvg(film: DemoFilm): string {
  if (film.poster.motif === 'dunes') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 700" width="1600" height="700" preserveAspectRatio="xMidYMid slice">${DUNE_SCENE}</svg>`;
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 700" width="1600" height="700" preserveAspectRatio="xMidYMid slice">`,
    `<defs>${gradient(film)}</defs>`,
    `<rect width="1600" height="700" fill="url(#bg)"/>`,
    `<svg width="1600" height="700" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" opacity=".85">${MOTIFS[film.poster.motif]}</svg>`,
    `</svg>`,
  ].join('');
}
