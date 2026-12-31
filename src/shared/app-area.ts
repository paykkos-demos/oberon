import { createContext, useContext } from "react";
import { useTerminalDimensions } from "@opentui/react";

/** The empty rows and columns on all sides of the app. */
export const APP_MARGIN = 1;

/** The margin around the current component's view. It is 0 for a view that is mounted without `App`. */
export const AppMargin = createContext(0);

/** The part of the window inside the margin. Mouse events count from the window's corner, so subtract `margin` from them. */
export function useAppArea(): { margin: number; width: number; height: number } {
  const terminal = useTerminalDimensions();
  const margin = useContext(AppMargin);
  return {
    margin,
    width: Math.max(0, terminal.width - 2 * margin),
    height: Math.max(0, terminal.height - 2 * margin),
  };
}
