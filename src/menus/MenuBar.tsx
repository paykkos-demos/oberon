import { MENU_NAMES, MENUS, useMenuBarStore, type MenuItem, type MenuItemId } from "./menu-bar-store";
import { MenuBarButton, menuButtonWidth } from "./MenuBarButton";
import { MenuList } from "./MenuList";
import { palette } from "../shared/theme";

const DROPDOWN_TOP = 1;
const DROPDOWN_LEFT = 2;

export interface MenuBarProps {
  onActivate: (id: MenuItemId) => void;
}

export function MenuBar({ onActivate }: MenuBarProps) {
  const { open, activeMenu, highlightedIndex, openMenu, closeMenu, setHighlight } = useMenuBarStore();
  const before = MENU_NAMES.slice(0, MENU_NAMES.indexOf(activeMenu));
  const left = before.reduce((sum, name) => sum + menuButtonWidth(name), DROPDOWN_LEFT);

  return (
    <>
      <box flexDirection="row" height={1} flexShrink={0} backgroundColor={palette.panel}>
        {MENU_NAMES.map((name) => (
          <MenuBarButton key={name} label={name} open={open && name === activeMenu} onClick={() => openMenu(name)} />
        ))}
      </box>

      {open && (
        <MenuList<MenuItem>
          items={MENUS[activeMenu]}
          highlightedIndex={highlightedIndex}
          top={DROPDOWN_TOP}
          left={left}
          onHighlight={setHighlight}
          onActivate={(item) => {
            closeMenu();
            onActivate(item.id);
          }}
          onClose={closeMenu}
        />
      )}
    </>
  );
}
