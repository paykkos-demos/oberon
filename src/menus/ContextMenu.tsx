import { useAppArea } from "../shared/app-area";
import { useContextMenuStore } from "./context-menu-store";
import { menuWidth } from "./menu-width";
import { MenuList } from "./MenuList";

/** The main view, which the menu is placed in, starts below it. */
const MENU_BAR_HEIGHT = 1;
const BORDER = 2;

export function ContextMenu() {
  const { open, items, anchor, highlightedIndex, closeMenu, setHighlight, activate } = useContextMenuStore();
  const { margin, width, height } = useAppArea();

  if (!open || anchor === null) return null;

  return (
    <MenuList
      items={items}
      highlightedIndex={highlightedIndex}
      top={Math.max(0, Math.min(anchor.y - margin, height - MENU_BAR_HEIGHT - items.length - BORDER))}
      left={Math.max(0, Math.min(anchor.x - margin, width - menuWidth(items)))}
      onHighlight={setHighlight}
      onActivate={(item) => activate(item.id)}
      onClose={closeMenu}
    />
  );
}
