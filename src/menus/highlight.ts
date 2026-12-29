export function wrapHighlight(index: number, count: number): number {
  return ((index % count) + count) % count;
}

export function clampHighlight(index: number, count: number): number {
  return Math.max(0, Math.min(count - 1, index));
}
