import type { NativeImage } from "@opentui/core";

interface RowSweepOptions {
  image: NativeImage;
  pixelWidth: number;
  pixelHeight: number;
  rows: number;
  durationMs: number;
  onRow: (row: number, strip: NativeImage) => void;
}

export function startRowSweep({ image, pixelWidth, pixelHeight, rows, durationMs, onRow }: RowSweepOptions): () => void {
  const startedAt = performance.now();
  const rowHeight = pixelHeight / rows;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    image.dispose();
  };

  const showRow = (row: number) => {
    if (finished) return;
    if (row >= rows) {
      finish();
      return;
    }
    const top = Math.round(row * rowHeight);
    const bottom = Math.round((row + 1) * rowHeight);
    onRow(row, image.extract({ left: 0, top, width: pixelWidth, height: Math.max(1, bottom - top) }));
    const nextRowAt = startedAt + ((row + 1) * durationMs) / rows;
    timer = setTimeout(() => showRow(row + 1), Math.max(0, nextRowAt - performance.now()));
  };
  showRow(0);

  return finish;
}
