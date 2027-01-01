import { RGBA } from "@opentui/core";
import { palette } from "../shared/theme";

/** The backgrounds of whole lines, also behind their numbers. */
export const LINE_COLORS = { added: RGBA.fromHex(palette.diffAdded), removed: RGBA.fromHex(palette.diffRemoved), same: null };
