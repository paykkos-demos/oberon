import { Backdrop, keepSelection } from "../shared/Backdrop";
import { useOverlay } from "../shared/overlay-store";
import { palette } from "../shared/theme";
import { menuWidth, type MenuEntry } from "./menu-width";
import { MenuRow } from "./MenuRow";

interface MenuListProps<Item> {
  items: readonly Item[];
  highlightedIndex: number;
  top: number;
  left: number;
  onHighlight: (index: number) => void;
  onActivate: (item: Item) => void;
  onClose: () => void;
}

export function MenuList<Item extends MenuEntry>({
  items,
  highlightedIndex,
  top,
  left,
  onHighlight,
  onActivate,
  onClose,
}: MenuListProps<Item>) {
  const overlayRef = useOverlay();

  return (
    <>
      <Backdrop onClick={onClose} />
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
    </>
  );
}
