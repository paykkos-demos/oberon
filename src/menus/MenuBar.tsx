import { useState } from "react";
import { TextAttributes } from "@opentui/core";
import { MENU_ITEMS, useMenuBarStore, type MenuItemId } from "./menu-bar-store";
import { palette } from "../shared/theme";

export interface MenuBarProps {
  onOpenFolder: () => void;
  onExit: () => void;
}

const DROPDOWN_BORDER = palette.highlight;
const DROPDOWN_SURFACE = palette.panel;
const DROPDOWN_LEFT = 2;

export function MenuBar({ onOpenFolder, onExit }: MenuBarProps) {
  const open = useMenuBarStore((s) => s.open);
  const highlightedIndex = useMenuBarStore((s) => s.highlightedIndex);
  const toggleMenu = useMenuBarStore((s) => s.toggleMenu);
  const closeMenu = useMenuBarStore((s) => s.closeMenu);
  const setHighlight = useMenuBarStore((s) => s.setHighlight);
  const [hovered, setHovered] = useState(false);

  const activate = (id: MenuItemId) => {
    closeMenu();
    if (id === "open-folder") onOpenFolder();
    else onExit();
  };

  return (
    <>
      <box
        flexDirection="row"
        height={1}
        flexShrink={0}
        backgroundColor={palette.panel}
      >
        <box
          paddingLeft={2}
          paddingRight={2}
          backgroundColor={
            open ? palette.surfaceFocus : hovered ? palette.surfaceHover : palette.panel
          }
          onMouseOver={() => setHovered(true)}
          onMouseOut={() => setHovered(false)}
          onMouseUp={() => toggleMenu()}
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
        <>
          <box
            position="absolute"
            top={0}
            left={0}
            width="100%"
            height="100%"
            zIndex={999}
            onMouseUp={() => closeMenu()}
          />
          <box
            position="absolute"
            top={1}
            left={DROPDOWN_LEFT}
            zIndex={1000}
            border
            borderStyle="rounded"
            borderColor={DROPDOWN_BORDER}
            backgroundColor={DROPDOWN_SURFACE}
            flexDirection="column"
            paddingX={1}
            onMouseUp={(e) => e.stopPropagation()}
          >
            {MENU_ITEMS.map((item, index) => {
              const highlighted = index === highlightedIndex;
              return (
                <box
                  key={item.id}
                  flexDirection="row"
                  backgroundColor={
                    highlighted ? palette.surfaceHover : DROPDOWN_SURFACE
                  }
                  onMouseOver={() => setHighlight(index)}
                  onMouseUp={() => activate(item.id)}
                >
                  <text fg={highlighted ? palette.text : palette.textDim}>
                    {item.label}
                  </text>
                </box>
              );
            })}
          </box>
        </>
      )}
    </>
  );
}
