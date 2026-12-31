const PANEL_WIDTH = 44;
const BORDER_ROWS = 2;
const PADDING_ROWS = 2;
const BUTTON_ROWS = 3;
/** The current folder and the one to choose. They are always shown. */
export const FIXED_ENTRIES = 2;
/** The empty row above the recent folders, and their title. */
const RECENT_TITLE_ROWS = 2;

export interface WelcomeLayout {
  width: number;
  isFramed: boolean;
  /** The empty rows inside the frame. */
  isPadded: boolean;
  isNoteShown: boolean;
  /** How many recent folders fit. */
  recentCount: number;
}

/** The two entries and the button come first, then the frame, the space inside it, the note, and the recent folders. */
export function welcomeLayout(columns: number, rows: number, hasNote: boolean): WelcomeLayout {
  let free = rows - FIXED_ENTRIES - BUTTON_ROWS;
  const take = (wanted: number) => {
    const fits = free >= wanted;
    if (fits) free -= wanted;
    return fits;
  };
  // The frame comes with an empty row above the button.
  const isFramed = take(BORDER_ROWS + 1);
  const isPadded = isFramed && take(PADDING_ROWS);
  const isNoteShown = hasNote && isPadded && take(1);
  const recentCount = isPadded ? Math.max(0, free - RECENT_TITLE_ROWS) : 0;
  return { width: Math.min(PANEL_WIDTH, columns), isFramed, isPadded, isNoteShown, recentCount };
}
