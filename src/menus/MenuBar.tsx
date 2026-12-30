import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import { MENU_ITEMS, useMenuBarStore, type MenuItemId } from "./menu-bar-store";
import { MenuList } from "./MenuList";

const DROPDOWN_TOP = 1;
const DROPDOWN_LEFT = 2;

export interface MenuBarProps {
  onActivate: (id: MenuItemId) => void;
}

export function MenuBar({ onActivate }: MenuBarProps) {
  const { open, highlightedIndex, toggleMenu, closeMenu, setHighlight } = useMenuBarStore();
  const [hovered, setHovered] = useState(false);

  return (
    <>
      <box flexDirection="row" height={1} flexShrink={0} backgroundColor={palette.panel}>
        <box
          ref={handPointer}
          paddingLeft={2}
          paddingRight={2}
          backgroundColor={open ? palette.surfaceFocus : hovered ? palette.surfaceHover : palette.panel}
          onMouseOver={() => setHovered(true)}
          onMouseOut={() => setHovered(false)}
          onMouseUp={toggleMenu}
        >
          <text
            fg={open || hovered ? palette.text : palette.textDim}
            attributes={open ? TextAttributes.BOLD : undefined}
          >
            File
          </text>
        </box>
      </box>

      {open && (
        <MenuList
          items={MENU_ITEMS}
          highlightedIndex={highlightedIndex}
          top={DROPDOWN_TOP}
          left={DROPDOWN_LEFT}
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
