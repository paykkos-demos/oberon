import path from "node:path";
import { createNameStore } from "./name-store";

/** The id of the text element with the new name. */
export const RENAME_FIELD_ID = "rename-name";

export interface RenameTarget {
  path: string;
  isDirectory: boolean;
}

/** The file or folder to rename, and its new name. */
export const useRenameStore = createNameStore<RenameTarget>(RENAME_FIELD_ID, (target) =>
  // A text field has no line breaks, which a name can have outside of Windows.
  path.basename(target.path).replace(/[\r\n]/g, ""),
);
