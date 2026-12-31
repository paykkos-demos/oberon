import type { TextCommand } from "../shared/clipboard-keys";
import { primaryKeyName } from "../shared/primary-modifier";
import type { MenuEntry } from "./menu-width";

export interface TextMenuItem extends MenuEntry {
  id: TextCommand;
}

/** In the Edit menu, and in the context menu of texts. `textCommandForKey` handles the keys named here. */
export const TEXT_MENU_ITEMS = [
  { id: "cut", label: "Cut", keys: `${primaryKeyName()}+X` },
  { id: "copy", label: "Copy", keys: `${primaryKeyName()}+C` },
  { id: "paste", label: "Paste", keys: `${primaryKeyName()}+V` },
  { id: "select-all", label: "Select All", keys: `${primaryKeyName()}+A` },
] as const satisfies readonly TextMenuItem[];

export const isTextCommand = (id: string): id is TextCommand => TEXT_MENU_ITEMS.some((item) => item.id === id);
