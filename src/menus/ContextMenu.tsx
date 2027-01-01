import { useEffect, useRef } from "react";
import { useAppArea } from "../shared/app-area";
import { useContextMenuStore } from "./context-menu-store";
import { contextMenuPosition, submenuPosition } from "./menu-position";
import { MenuBox, MenuList } from "./MenuList";

/** How long a submenu stays open while the pointer is on another entry, which may only be on its way to the submenu. */
const SUBMENU_CLOSE_MS = 250;

function OpenContextMenu({ anchor }: { anchor: { x: number; y: number } }) {
  const menu = useContextMenuStore();
  const { items, highlightedIndex, isSubmenuOpen, submenuIndex, activate } = menu;
  const area = useAppArea();
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stopTimer = () => clearTimeout(timerRef.current);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const position = contextMenuPosition(items, { x: anchor.x - area.margin, y: anchor.y - area.margin }, area);
  const children = isSubmenuOpen ? items[highlightedIndex].children : undefined;

  const highlight = (index: number) => {
    stopTimer();
    if (isSubmenuOpen && index === highlightedIndex) return;
    if (isSubmenuOpen) timerRef.current = setTimeout(() => menu.setHighlight(index), SUBMENU_CLOSE_MS);
    else menu.setHighlight(index);
  };

  return (
    // Above the modals, because their text fields have this menu too.
    <box position="absolute" top={0} left={0} width="100%" height="100%" zIndex={3000}>
      <MenuList
        {...position}
        items={items}
        highlightedIndex={highlightedIndex}
        onHighlight={highlight}
        onActivate={(item) => activate(item.id)}
        onClose={menu.closeMenu}
      />
      {children && (
        <MenuBox
          {...submenuPosition(position, items, highlightedIndex, area)}
          items={children}
          highlightedIndex={submenuIndex}
          onHighlight={(index) => {
            stopTimer();
            menu.setSubmenuHighlight(index);
          }}
          onActivate={(item) => activate(item.id)}
        />
      )}
    </box>
  );
}

export function ContextMenu() {
  const anchor = useContextMenuStore((state) => (state.open ? state.anchor : null));
  return anchor && <OpenContextMenu anchor={anchor} />;
}
