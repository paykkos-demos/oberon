import { Backdrop, keepSelection } from "../shared/Backdrop";
import { useOverlay } from "../shared/overlay-store";
import { palette } from "../shared/theme";
import { menuWidth, type MenuEntry } from "./menu-width";
import { MenuRow } from "./MenuRow";

interface MenuListProps<Item> {
  items: readonly Item[];
  /** Null while no entry is highlighted. */
  highlightedIndex: number | null;
  top: number;
  left: number;
  onHighlight: (index: number) => void;
  onActivate: (item: Item) => void;
}

/** The entries in their frame. The menu below it, if there is one, has the backdrop. */
export function MenuBox<Item extends MenuEntry>({
  items,
  highlightedIndex,
  top,
  left,
  onHighlight,
  onActivate,
}: MenuListProps<Item>) {
  const overlayRef = useOverlay();

  return (
    <box
      ref={overlayRef}
      position="absolute"
      top={top}
      left={left}
      width={menuWidth(items)}
      zIndex={1000}
      border
      borderStyle="rounded"
      borderColor={palette.highlight}
      backgroundColor={palette.panel}
      flexDirection="column"
      paddingX={1}
      onMouseDown={keepSelection}
      onMouseUp={(event) => event.stopPropagation()}
    >
      {items.map((item, index) => (
        <MenuRow
          key={item.id}
          item={item}
          highlighted={index === highlightedIndex}
          onHighlight={() => onHighlight(index)}
          onActivate={() => onActivate(item)}
        />
      ))}
    </box>
  );
}

export function MenuList<Item extends MenuEntry>({ onClose, ...props }: MenuListProps<Item> & { onClose: () => void }) {
  return (
    <>
      <Backdrop onClick={onClose} />
      <MenuBox {...props} />
    </>
  );
}
