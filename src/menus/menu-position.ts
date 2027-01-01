import { menuWidth, type MenuEntry } from "./menu-width";

/** The menu opens in the row below the pointer. */
const ROWS_BELOW = 1;
const BORDER = 2;

interface Position {
  top: number;
  left: number;
}

interface Size {
  width: number;
  height: number;
}

const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

export function contextMenuPosition(items: readonly MenuEntry[], pointer: { x: number; y: number }, area: Size): Position {
  return {
    top: clamp(pointer.y + ROWS_BELOW, area.height - items.length - BORDER),
    left: clamp(pointer.x, area.width - menuWidth(items)),
  };
}

/** Right of its menu, or left of it without space there. Its first entry is beside the entry that opens it. */
export function submenuPosition(menu: Position, items: readonly MenuEntry[], index: number, area: Size): Position {
  const children = items[index].children ?? [];
  const width = menuWidth(children);
  const right = menu.left + menuWidth(items);
  return {
    top: clamp(menu.top + index, area.height - children.length - BORDER),
    left: right + width <= area.width ? right : clamp(menu.left - width, area.width - width),
  };
}
