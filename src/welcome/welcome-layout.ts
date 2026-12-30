import type { SceneSize } from "./scene-size";

/** In cells. The scene keeps this shape at every size. */
const FULL_SCENE: SceneSize = { width: 64, height: 24 };
const MIN_SCENE_HEIGHT = 3;

export const PANEL_PADDING_X = 3;
export const PANEL_PADDING_Y = 1;
export const PANEL_GAP = 1;
const BORDER = 1;
const BUTTON: SceneSize = { width: 16, height: 3 };

const FRAME_WIDTH = 2 * (BORDER + PANEL_PADDING_X);
const FRAME_HEIGHT = 2 * (BORDER + PANEL_PADDING_Y);

export interface WelcomeLayout {
  /** The size of the scene in cells, or null if there is no room for it. */
  scene: SceneSize | null;
  /** Whether the panel's frame fits around the button. */
  isFramed: boolean;
}

/** The button always comes first, then the space around it, and the scene gets what is left. */
export function welcomeLayout(columns: number, rows: number): WelcomeLayout {
  const isFramed = columns >= BUTTON.width + FRAME_WIDTH && rows >= BUTTON.height + FRAME_HEIGHT;
  const shape = FULL_SCENE.width / FULL_SCENE.height;
  const height = Math.min(
    FULL_SCENE.height,
    rows - FRAME_HEIGHT - PANEL_GAP - BUTTON.height,
    Math.floor((columns - FRAME_WIDTH) / shape),
  );
  if (!isFramed || height < MIN_SCENE_HEIGHT) return { scene: null, isFramed };
  return { scene: { width: Math.round(height * shape), height }, isFramed };
}
