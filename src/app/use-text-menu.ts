import type { MouseEvent } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { useContextMenuStore } from "../menus/context-menu-store";
import { TEXT_MENU_ITEMS } from "../menus/text-menu-items";
import { writeClipboard } from "../shared/clipboard";
import { isHistoryElement } from "../shared/report-edit";
import { placeCaret } from "../shared/text-clipboard";
import { isInOutput, runOn, selectedOutput } from "./text-commands";

const COPY_ITEMS = TEXT_MENU_ITEMS.filter((item) => item.id === "copy");

/** Entries that would do nothing are left out. */
const itemsFor = (canCopy: boolean, canEdit: boolean) =>
  TEXT_MENU_ITEMS.filter(({ id }) => (canCopy || (id !== "cut" && id !== "copy")) && (canEdit || (id !== "cut" && id !== "paste")));

/** Opens the context menu for a right-click on any text with a caret, or on a selection in the agent's output. */
export function useTextMenu(): (event: MouseEvent) => void {
  const renderer = useRenderer();
  return (event) => {
    if (event.button !== 2) return;
    const { target, x, y } = event;
    const { openMenuWith } = useContextMenuStore.getState();
    if (isHistoryElement(target)) {
      placeCaret(renderer, target, x, y);
      openMenuWith(itemsFor(target.copiesLines || target.hasSelection(), !target.isReadOnly), { x, y }, (id) => runOn(target, id));
    } else if (isInOutput(target)) {
      const text = selectedOutput(renderer);
      if (text !== "") openMenuWith(COPY_ITEMS, { x, y }, () => void writeClipboard(text));
    }
  };
}
