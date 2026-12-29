import { useTerminalDimensions } from "@opentui/react";
import { CONTEXT_MENU_ITEMS, useContextMenuStore } from "./context-menu-store";
import { MenuList } from "./MenuList";

const MENU_HEIGHT = CONTEXT_MENU_ITEMS.length + 2;
const MENU_WIDTH = Math.max(...CONTEXT_MENU_ITEMS.map((item) => item.label.length)) + 4;

export function ContextMenu() {
  const { open, anchor, highlightedIndex, closeMenu, setHighlight, activate } = useContextMenuStore();
  const terminal = useTerminalDimensions();

  if (!open || anchor === null) return null;

  return (
    <MenuList
      items={CONTEXT_MENU_ITEMS}
      highlightedIndex={highlightedIndex}
      top={Math.max(0, Math.min(anchor.y, terminal.height - MENU_HEIGHT))}
      left={Math.max(0, Math.min(anchor.x, terminal.width - MENU_WIDTH))}
      width={MENU_WIDTH}
      onHighlight={setHighlight}
      onActivate={activate}
      onClose={closeMenu}
    />
  );
}
