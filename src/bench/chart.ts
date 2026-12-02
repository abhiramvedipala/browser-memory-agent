// A grouped bar chart as a static SVG: no chart library, and the same input always gives the same
// file. Colours follow the strategy, never its position. Every bar is labelled and RESULTS.md holds
// the same numbers as a table.
export const SERIES_COLORS: Record<string, string> = {
  'css-only': '#2a78d6',
  'role-only': '#eb6834',
  'semantic-hash': '#1baf7a',
  'semantic-minilm': '#eda100',
};

export interface ChartSpec {
  title: string;
  series: string[];
  /** One row per category: values are fractions 0..1, in series order; NaN draws no bar. */
  groups: { label: string; values: number[] }[];
}

const W = 860;
const LEFT = 110;
const RIGHT = 56;
const TOP = 64;
const BAR = 14;
const GAP = 2;
const GROUP_GAP = 16;
const INK = '#0b0b0b';
const MUTED = '#52514e';
const GRID = '#e4e3df';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A bar with a rounded data end and a square baseline. */
function bar(x: number, y: number, w: number, fill: string): string {
  const r = Math.min(4, w);
  return `<path d="M${x} ${y}h${w - r}a${r} ${r} 0 0 1 ${r} ${r}v${BAR - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${r - w}z" fill="${fill}"/>`;
}

export function groupedBarChart(spec: ChartSpec): string {
  const groupH = spec.series.length * (BAR + GAP) + GROUP_GAP;
  const H = TOP + spec.groups.length * groupH + 24;
  const plot = W - LEFT - RIGHT;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif" font-size="12" role="img" aria-label="${esc(spec.title)}">`,
    `<rect width="${W}" height="${H}" fill="#fcfcfb"/>`,
    `<text x="16" y="24" font-size="15" font-weight="600" fill="${INK}">${esc(spec.title)}</text>`,
  ];
  let lx = 16;
  for (const s of spec.series) {
    out.push(`<rect x="${lx}" y="37" width="10" height="10" rx="2" fill="${SERIES_COLORS[s] ?? MUTED}"/><text x="${lx + 15}" y="46" fill="${MUTED}">${esc(s)}</text>`);
    lx += 15 + s.length * 7 + 20;
  }
  for (const tick of [0, 0.25, 0.5, 0.75, 1]) {
    const x = LEFT + tick * plot;
    out.push(`<line x1="${x}" y1="${TOP - 6}" x2="${x}" y2="${H - 22}" stroke="${GRID}"/><text x="${x}" y="${H - 8}" text-anchor="middle" fill="${MUTED}">${tick * 100}%</text>`);
  }
  spec.groups.forEach((g, i) => {
    const y0 = TOP + i * groupH;
    out.push(`<text x="${LEFT - 10}" y="${y0 + (groupH - GROUP_GAP) / 2 + 4}" text-anchor="end" fill="${INK}">${esc(g.label)}</text>`);
    g.values.forEach((v, k) => {
      const y = y0 + k * (BAR + GAP);
      const w = Number.isFinite(v) ? Math.round(v * plot * 10) / 10 : 0;
      if (w > 0) out.push(bar(LEFT, y, w, SERIES_COLORS[spec.series[k]!] ?? MUTED));
      out.push(`<text x="${LEFT + w + 6}" y="${y + BAR - 3}" font-size="11" fill="${MUTED}">${Number.isFinite(v) ? `${(v * 100).toFixed(0)}%` : 'n/a'}</text>`);
    });
  });
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}
