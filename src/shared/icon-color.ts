import { palette } from "./theme";

/** The color of an icon and its label. Under the pointer or with the focus of the keyboard, it is the same everywhere, also on scrollbars. */
export const iconColor = (isHot: boolean, own: string): string => (isHot ? palette.highlight : own);
