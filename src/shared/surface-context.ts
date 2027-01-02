import { createContext } from "react";
import { palette } from "./theme";

/** The color behind the content of a panel. Pictures need it, because they cover what is behind them. */
export const SurfaceContext = createContext<string>(palette.panel);
