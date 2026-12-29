import { palette } from "../shared/theme";

interface MenuListProps<Item> {
  items: readonly Item[];
  highlightedIndex: number;
  top: number;
  left: number;
  width?: number;
  onHighlight: (index: number) => void;
  onActivate: (item: Item) => void;
  onClose: () => void;
}

export function MenuList<Item extends { id: string; label: string }>({
  items,
  highlightedIndex,
  top,
  left,
  width,
  onHighlight,
  onActivate,
  onClose,
}: MenuListProps<Item>) {
  return (
    <>
      <box position="absolute" top={0} left={0} width="100%" height="100%" zIndex={999} onMouseUp={onClose} />
      <box
        position="absolute"
        top={top}
        left={left}
        width={width}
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
              flexDirection="row"
              backgroundColor={highlighted ? palette.surfaceHover : palette.panel}
              onMouseOver={() => onHighlight(index)}
              onMouseUp={() => onActivate(item)}
            >
              <text fg={highlighted ? palette.text : palette.textDim}>{item.label}</text>
            </box>
          );
        })}
      </box>
    </>
  );
}
