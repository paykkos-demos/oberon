import { useMemo } from "react";
import { menuWidth } from "../menus/menu-width";
import { MenuRow } from "../menus/MenuRow";
import { useAppArea } from "../shared/app-area";
import { Backdrop } from "../shared/Backdrop";
import { MenuScroll, SCROLLBAR_WIDTH } from "../shared/MenuScroll";
import { useOverlay } from "../shared/overlay-store";
import { palette } from "../shared/theme";
import { useAgentStore } from "./agent-store";
import { useModelMenuStore } from "./model-menu-store";

const MAX_ROWS = 12;
const BORDER = 2;

function OpenModelMenu() {
  const { anchor, highlightedIndex, closeMenu, setHighlight, activate } = useModelMenuStore();
  const models = useAgentStore((state) => state.models);
  const items = useMemo(() => models.map(({ key, name, provider }) => ({ id: key, label: name, keys: provider })), [models]);
  const area = useAppArea();
  const overlayRef = useOverlay();

  const height = Math.min(items.length, MAX_ROWS, Math.max(1, area.height - 1 - BORDER)) + BORDER;
  const width = Math.min(area.width, Math.max(anchor.width, menuWidth(items) + SCROLLBAR_WIDTH));

  return (
    <>
      <Backdrop onClick={closeMenu} />
      <box
        ref={overlayRef}
        position="absolute"
        // The main view starts one row below the top of the app, so this is the row below the field.
        top={Math.max(0, Math.min(anchor.y - area.margin, area.height - 1 - height))}
        left={Math.max(0, Math.min(anchor.x - area.margin, area.width - width))}
        width={width}
        height={height}
        zIndex={1000}
        border
        borderStyle="rounded"
        borderColor={palette.highlight}
        backgroundColor={palette.panel}
        onMouseUp={(event) => event.stopPropagation()}
      >
        <MenuScroll items={items} highlightedIndex={highlightedIndex}>
          {(item, index) => (
            <MenuRow
              key={item.id}
              item={item}
              highlighted={index === highlightedIndex}
              onHighlight={() => setHighlight(index)}
              onActivate={() => {
                setHighlight(index);
                activate();
              }}
            />
          )}
        </MenuScroll>
      </box>
    </>
  );
}

/** The list of models below the field. It is part of the main view, so that it reaches over all panels. */
export function ModelMenu() {
  return useModelMenuStore((state) => state.open) ? <OpenModelMenu /> : null;
}
