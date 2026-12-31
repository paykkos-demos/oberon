import { useAppArea } from "../shared/app-area";
import { CONTEXT_MENU_ITEMS, useContextMenuStore } from "./context-menu-store";
import { menuWidth } from "./menu-width";
import { MenuList } from "./MenuList";

/** The main view, which the menu is placed in, starts below it. */
const MENU_BAR_HEIGHT = 1;
const MENU_HEIGHT = CONTEXT_MENU_ITEMS.length + 2;
const MENU_WIDTH = menuWidth(CONTEXT_MENU_ITEMS);

export function ContextMenu() {
  const { open, anchor, highlightedIndex, closeMenu, setHighlight, activate } = useContextMenuStore();
  const { margin, width, height } = useAppArea();

  if (!open || anchor === null) return null;

  return (
    <MenuList
      items={CONTEXT_MENU_ITEMS}
      highlightedIndex={highlightedIndex}
      top={Math.max(0, Math.min(anchor.y - margin, height - MENU_BAR_HEIGHT - MENU_HEIGHT))}
      left={Math.max(0, Math.min(anchor.x - margin, width - MENU_WIDTH))}
      onHighlight={setHighlight}
      onActivate={activate}
      onClose={closeMenu}
    />
  );
}
