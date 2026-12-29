export interface SceneSize {
  width: number;
  height: number;
}

export interface TerminalSize {
  width: number;
  height: number;
  resolution: SceneSize | null;
}

const ROWS_OF_PIXELS = 192;
const FALLBACK = { width: 256, height: ROWS_OF_PIXELS };

export function sceneSize(columns: number, rows: number, terminal: TerminalSize): SceneSize {
  const { resolution } = terminal;
  if (!resolution || resolution.width === 0 || resolution.height === 0) return FALLBACK;
  const width = (resolution.width / terminal.width) * columns;
  const height = (resolution.height / terminal.height) * rows;
  const divisor = Math.max(1, Math.round(height / ROWS_OF_PIXELS));
  return { width: Math.round(width / divisor), height: Math.round(height / divisor) };
}
