const STEP = 1024;
const UNITS = ["KB", "MB", "GB", "TB"];

/** A size in bytes, as short as possible. */
export function sizeText(bytes: number): string {
  if (bytes < STEP) return `${bytes} B`;
  let value = bytes / STEP;
  let unit = 0;
  while (value >= STEP && unit < UNITS.length - 1) {
    value /= STEP;
    unit++;
  }
  return `${value.toFixed(1)} ${UNITS[unit]}`;
}
