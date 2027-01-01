import type { Fold } from "../highlighting/find-folds";

/** Lines in a row that are on screen. */
export interface VisibleRun {
  line: number;
  count: number;
}

/** Converts between the lines of a text and the rows that are left of them when some blocks are folded. */
export class HiddenLines {
  /** Each hides the lines after `start` up to `end`. They are in order and do not touch each other. */
  private readonly _gaps: Fold[] = [];

  constructor(folds: readonly Fold[]) {
    for (const { start, end } of [...folds].sort((a, b) => a.start - b.start)) {
      const last = this._gaps.at(-1);
      if (last && start <= last.end) last.end = Math.max(last.end, end);
      else this._gaps.push({ start, end });
    }
  }

  isHidden(line: number): boolean {
    return this._gaps.some(({ start, end }) => line > start && line <= end);
  }

  /** The row of a line, or for a hidden one the row of the line that stands for it. */
  rowOf(line: number): number {
    let hidden = 0;
    for (const { start, end } of this._gaps) {
      if (line <= start) break;
      hidden += Math.min(line, end) - start;
    }
    return line - hidden;
  }

  lineAt(row: number): number {
    let line = row;
    for (const { start, end } of this._gaps) {
      if (line <= start) break;
      line += end - start;
    }
    return line;
  }

  countRows(lineCount: number): number {
    return lineCount === 0 ? 0 : this.rowOf(lineCount - 1) + 1;
  }

  /** The closest line above that is not hidden. */
  visibleBefore(line: number): number {
    return this.lineAt(this.rowOf(line));
  }

  /** What fills the rows from `row` on. */
  runs(row: number, height: number, lineCount: number): VisibleRun[] {
    const runs: VisibleRun[] = [];
    const end = Math.min(row + height, this.countRows(lineCount));
    for (let next = row; next < end; next++) {
      const line = this.lineAt(next);
      const last = runs.at(-1);
      if (last && last.line + last.count === line) last.count++;
      else runs.push({ line, count: 1 });
    }
    return runs;
  }
}
