import { useTerminalDimensions } from "@opentui/react";
import { CONTEXT_MENU_ITEMS, useContextMenuStore } from "./context-menu-store";
import { palette } from "../shared/theme";

const MENU_BORDER = palette.highlight;
const MENU_SURFACE = palette.panel;
const MENU_TITLE_COLOR = palette.textDim;

export function ContextMenu() {
  const open = useContextMenuStore((s) => s.open);
  const anchor = useContextMenuStore((s) => s.anchor);
  const highlightedIndex = useContextMenuStore((s) => s.highlightedIndex);
  const closeMenu = useContextMenuStore((s) => s.closeMenu);
  const setHighlight = useContextMenuStore((s) => s.setHighlight);
  const activate = useContextMenuStore((s) => s.activate);

  const { width: termWidth, height: termHeight } = useTerminalDimensions();

  if (!open || anchor === null) return null;

  const menuHeight = CONTEXT_MENU_ITEMS.length + 2;
  const menuWidth = Math.max(
    ...CONTEXT_MENU_ITEMS.map((item) => item.label.length),
  ) + 4;

  const top = Math.max(0, Math.min(anchor.y, termHeight - menuHeight));
  const left = Math.max(0, Math.min(anchor.x, termWidth - menuWidth));

  return (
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
        top={top}
        left={left}
        zIndex={1000}
        border
        borderStyle="rounded"
        borderColor={MENU_BORDER}
        backgroundColor={MENU_SURFACE}
        flexDirection="column"
        paddingX={1}
        paddingY={0}
        width={menuWidth}
        onMouseUp={(e) => e.stopPropagation()}
      >
        {CONTEXT_MENU_ITEMS.map((item, index) => {
          const highlighted = index === highlightedIndex;
          return (
            <box
              key={item.id}
              flexDirection="row"
              backgroundColor={highlighted ? palette.surfaceHover : MENU_SURFACE}
              onMouseOver={() => setHighlight(index)}
              onMouseUp={() => activate()}
            >
              <text fg={highlighted ? palette.text : palette.textDim}>
                {item.label}
              </text>
            </box>
          );
        })}
      </box>
    </>
  );
}
