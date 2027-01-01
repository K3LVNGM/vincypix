/**
 * Lays photos out in rows that fill the width exactly, without cropping any of them.
 * It tries every way to break the list into rows and keeps the one where the rows are closest to the wished height.
 */
export type Box = { w: number; h: number; space: number };

export function fitRows(ratios: number[], width: number, gap: number, wish: number, max: number): Box[] {
  const best = [{ cost: 0, from: 0 }];
  const height = (from: number, to: number) => (width - gap * (to - from - 1)) / ratios.slice(from, to).reduce((a, b) => a + b, 0);
  for (let to = 1; to <= ratios.length; to++) {
    best[to] = { cost: Infinity, from: to - 1 };
    for (let from = to - 1; from >= 0; from--) {
      const h = height(from, to);
      // The first row of an album is the lead, so it may be taller.
      const off = Math.log(h / (from ? wish : wish * 1.35));
      const cost = best[from].cost + off * off + (h > max ? 1 : 0);
      if (cost < best[to].cost) best[to] = { cost, from };
      if (h < wish / 3) break;
    }
  }
  const out: Box[] = [];
  for (let to = ratios.length; to > 0; to = best[to].from) {
    const { from } = best[to];
    const whole = height(from, to);
    // A little too tall is better than a gap at the end of the row.
    const h = whole > max * 1.15 ? max : whole;
    const row = ratios.slice(from, to).map((r) => ({ w: Math.floor(h * r * 100) / 100, h: Math.round(h * 100) / 100, space: 0 }));
    // A row that had to stop at the tallest height keeps its free space, so the next row cannot slip into it.
    const used = row.reduce((n, b) => n + b.w, 0) + gap * (row.length - 1);
    if (width - used > 1) row[row.length - 1].space = Math.floor(width - used);
    out.unshift(...row);
  }
  return out;
}
