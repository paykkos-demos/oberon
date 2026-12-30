import { handPointer } from "../shared/mouse-pointer";
import { useOverlay } from "../shared/overlay-store";
import { palette } from "../shared/theme";
import { menuWidth, type MenuEntry } from "./menu-width";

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
        {items.map((item, index) => {
          const highlighted = index === highlightedIndex;
          return (
            <box
              key={item.id}
              ref={handPointer}
              flexDirection="row"
              justifyContent="space-between"
              backgroundColor={highlighted ? palette.surfaceHover : palette.panel}
              onMouseOver={() => onHighlight(index)}
              onMouseUp={() => onActivate(item)}
            >
              <text fg={highlighted ? palette.text : palette.textDim}>{item.label}</text>
              {item.keys && <text fg={highlighted ? palette.accent : palette.muted}>{item.keys}</text>}
            </box>
          );
        })}
      </box>
    </>
  );
}
