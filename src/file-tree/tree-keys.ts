import type { KeyEvent } from "@opentui/core";
import { useEditorStore } from "../editor/editor-store";
import { useSelectionStore } from "./selection-store";
import { useTreeStore } from "./tree-store";

function openOrToggle(path: string): void {
  const entry = useTreeStore.getState().entries.find((each) => each.path === path);
  if (entry?.isDirectory) useTreeStore.getState().toggle(path);
  else if (entry) useEditorStore.getState().open(path);
}

export function handleTreeKey(key: KeyEvent): boolean {
  const selection = useSelectionStore.getState();
  const { cursorPath } = selection;
  const order = useTreeStore.getState().entries.map((entry) => entry.path);

  switch (key.name) {
    case "up":
      selection.moveCursor(-1, order);
      return true;
    case "down":
      selection.moveCursor(1, order);
      return true;
    case "home":
      if (order.length > 0) selection.setCursor(order[0]!);
      return true;
    case "end":
      if (order.length > 0) selection.setCursor(order[order.length - 1]!);
      return true;
    case "space":
      if (cursorPath !== null) selection.toggle(cursorPath);
      return true;
    case "v":
      if (cursorPath !== null) selection.extend(cursorPath, order);
      return true;
    case "a":
      selection.selectAll(order);
      return true;
    case "escape":
      selection.clear();
      return true;
    case "return":
    case "linefeed":
      if (cursorPath !== null) openOrToggle(cursorPath);
      return true;
    default:
      return false;
  }
}
