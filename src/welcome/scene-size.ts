export interface SceneSize {
  width: number;
  height: number;
}

export interface TerminalSize {
  width: number;
  height: number;
  resolution: SceneSize | null;
}

/** About how many pixels a frame has. More of them take longer to draw and to send to the terminal. */
const PIXELS = 320 * 200;
/** The size of a cell if the terminal does not tell it. */
const CELL: SceneSize = { width: 8, height: 16 };
/** The shape the scene was made for. */
const SHAPE = 4 / 3;

/** The size of the frames for the whole window. */
export function sceneSize({ width: columns, height: rows, resolution }: TerminalSize): SceneSize {
  const isKnown = resolution && resolution.width > 0 && resolution.height > 0;
  const { width, height } = isKnown ? resolution : { width: columns * CELL.width, height: rows * CELL.height };
  const divisor = Math.max(1, Math.round(Math.sqrt((width * height) / PIXELS)));
  return { width: Math.max(1, Math.round(width / divisor)), height: Math.max(1, Math.round(height / divisor)) };
}

/** The scene in its own shape, just large enough to fill a frame. What stands out is cut off. */
export function coverSize({ width, height }: SceneSize): SceneSize {
  return { width: Math.max(width, height * SHAPE), height: Math.max(height, width / SHAPE) };
}
