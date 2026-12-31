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
      <box position="absolute" top={0} left={0} width="100%" height="100%" zIndex={999} onMouseUp={onClose} />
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
