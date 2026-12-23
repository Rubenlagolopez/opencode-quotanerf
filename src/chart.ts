import type { TimeseriesPoint } from './core.ts';

export type Tone = 'q25' | 'q50' | 'baseline' | 'axis' | 'blank';
export interface Run {
  text: string;
  tone: Tone;
}
export interface Chart {
  rows: Run[][];
  xAxis: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Braille dot bits, indexed by [row 0-3][column 0-1].
const DOTS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] as const;
const AXIS_WIDTH = 7;

function axisLabel(value: number): string {
  if (value >= 10_000) return `$${Math.round(value / 1000)}k`;
  if (value >= 1000) return `$${(value / 1000).toFixed(1)}k`;
  if (value >= 10 || Number.isInteger(value)) return `$${Math.round(value)}`;
  return `$${value.toFixed(1)}`;
}

function dateLabel(ms: number): string {
  const date = new Date(ms);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/**
 * Averages samples into `columns` buckets. `undefined` means no sample fell in the bucket (the line may
 * bridge it); `null` means samples existed but had no value (the line must break).
 */
export function bucketize(
  samples: ReadonlyArray<{ ts: number; value: number | null }>,
  columns: number,
  start: number,
  end: number,
): Array<number | null | undefined> {
  const sums = new Array<number>(columns).fill(0);
  const counts = new Array<number>(columns).fill(0);
  const seen = new Array<boolean>(columns).fill(false);
  const span = Math.max(1, end - start);
  for (const { ts, value } of samples) {
    const index = Math.min(columns - 1, Math.max(0, Math.round(((ts - start) / span) * (columns - 1))));
    seen[index] = true;
    if (value === null) continue;
    sums[index]! += value;
    counts[index]! += 1;
  }
  return sums.map((sum, index) => (counts[index]! > 0 ? sum / counts[index]! : seen[index] ? null : undefined));
}

/** Draws the Q25 and Q50 series as braille dots, with the 7-day baseline as a dashed line behind them. */
export function buildChart(
  points: ReadonlyArray<TimeseriesPoint>,
  baseline: number | null,
  width: number,
  height: number,
): Chart | null {
  const usable = points
    .map((point) => ({ ts: Date.parse(point.bucket_utc), q25: point.community_q25_usd, q50: point.community_q50_usd }))
    .filter((point) => Number.isFinite(point.ts))
    .sort((a, b) => a.ts - b.ts);
  const cols = Math.floor(width) - AXIS_WIDTH;
  const rows = Math.floor(height);
  if (cols < 10 || rows < 3 || !usable.some((point) => point.q25 !== null || point.q50 !== null)) return null;

  const start = usable[0]!.ts;
  const end = usable[usable.length - 1]!.ts;
  const pxWidth = cols * 2;
  const pxHeight = rows * 4;
  const q25 = bucketize(
    usable.map((p) => ({ ts: p.ts, value: p.q25 })),
    pxWidth,
    start,
    end,
  );
  const q50 = bucketize(
    usable.map((p) => ({ ts: p.ts, value: p.q50 })),
    pxWidth,
    start,
    end,
  );

  const values = [...q25, ...q50, baseline].filter((value): value is number => typeof value === 'number');
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = Math.max(1, (high - low) * 0.08);
  const min = Math.max(0, low - pad);
  const max = high + pad;
  const yFor = (value: number) =>
    Math.min(pxHeight - 1, Math.max(0, Math.round((1 - (value - min) / (max - min)) * (pxHeight - 1))));

  const draw = (series: ReadonlyArray<number | null | undefined>) => {
    const mask = new Uint8Array(cols * rows);
    const plot = (x: number, y: number) => {
      mask[(y >> 2) * cols + (x >> 1)]! |= DOTS[y & 3]![x & 1]!;
    };
    let previous: { x: number; y: number } | null = null;
    series.forEach((value, x) => {
      if (value === null) previous = null;
      if (typeof value !== 'number') return;
      const y = yFor(value);
      if (previous) {
        const steps = Math.max(x - previous.x, Math.abs(y - previous.y));
        for (let i = 1; i < steps; i++) {
          plot(
            Math.round(previous.x + ((x - previous.x) * i) / steps),
            Math.round(previous.y + ((y - previous.y) * i) / steps),
          );
        }
      }
      plot(x, y);
      previous = { x, y };
    });
    return mask;
  };

  const top = draw(q25);
  const under = draw(q50);
  const baselineRow = baseline === null ? -1 : yFor(baseline) >> 2;
  const labelled = new Set([0, Math.floor((rows - 1) / 2), rows - 1]);

  const output = Array.from({ length: rows }, (_, row) => {
    const label = labelled.has(row) ? axisLabel(max - ((max - min) * row) / (rows - 1)) : '';
    const runs: Run[] = [{ text: `${label.padStart(AXIS_WIDTH - 2)} │`, tone: 'axis' }];
    for (let col = 0; col < cols; col++) {
      const a = top[row * cols + col]!;
      const b = under[row * cols + col]!;
      // One terminal cell has one colour, so where the lines share a cell Q25 wins.
      const [text, tone]: [string, Tone] = a
        ? [String.fromCharCode(0x2800 + a), 'q25']
        : b
          ? [String.fromCharCode(0x2800 + b), 'q50']
          : row === baselineRow
            ? ['┄', 'baseline']
            : [' ', 'blank'];
      const last = runs[runs.length - 1]!;
      if (last.tone === tone) last.text += text;
      else runs.push({ text, tone });
    }
    return runs;
  });

  const left = dateLabel(start);
  const right = dateLabel(end);
  const gap = Math.max(1, cols - left.length - right.length);
  return { rows: output, xAxis: `${' '.repeat(AXIS_WIDTH)}${left}${' '.repeat(gap)}${right}` };
}
