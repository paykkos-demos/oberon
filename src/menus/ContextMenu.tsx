import { useAppArea } from "../shared/app-area";
import { useContextMenuStore } from "./context-menu-store";
import { menuWidth } from "./menu-width";
import { MenuList } from "./MenuList";

/** The menu opens in the row below the pointer. */
const ROWS_BELOW = 1;
const BORDER = 2;

export function ContextMenu() {
  const { open, items, anchor, highlightedIndex, closeMenu, setHighlight, activate } = useContextMenuStore();
  const { margin, width, height } = useAppArea();

  if (!open || anchor === null) return null;

  return (
    // Above the modals, because their text fields have this menu too.
    <box position="absolute" top={0} left={0} width="100%" height="100%" zIndex={3000}>
      <MenuList
        items={items}
        highlightedIndex={highlightedIndex}
        top={Math.max(0, Math.min(anchor.y - margin + ROWS_BELOW, height - items.length - BORDER))}
        left={Math.max(0, Math.min(anchor.x - margin, width - menuWidth(items)))}
        onHighlight={setHighlight}
        onActivate={(item) => activate(item.id)}
        onClose={closeMenu}
      />
    </box>
  );
}
