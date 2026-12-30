import { useEffect, useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import type { TreeEntry } from "./read-directory";
import type { TreeReveal } from "./selection-store";
import { TreeRow } from "./TreeRow";
import { useRevealRow } from "./use-reveal-row";
import { useRowClicks, type RowActions } from "./use-row-clicks";
import { useTreeBars } from "./use-tree-bars";

/** The scroll box cannot leave its own bars any space at their ends, so `ScrollArea` draws them. */
const NO_BARS = { visible: false };

export interface FileTreeProps extends RowActions {
  entries: TreeEntry[];
  openPaths: ReadonlySet<string>;
  selectedPaths: ReadonlySet<string>;
  cursorPath: string | null;
  revealed: TreeReveal | null;
  focused: boolean;
  onSelect: () => void;
}

export function FileTree({
  entries,
  openPaths,
  selectedPaths,
  cursorPath,
  revealed,
  focused,
  onSelect,
  ...actions
}: FileTreeProps) {
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const clicks = useRowClicks(actions);
  const bars = useTreeBars(scrollRef);

  useEffect(() => {
    const box = scrollRef.current;
    if (cursorPath === null || !box) return;
    const left = box.scrollLeft;
    box.scrollChildIntoView(cursorPath, { align: "nearest" });
    box.scrollLeft = left;
  }, [cursorPath]);
  useRevealRow(scrollRef, entries, revealed);

  return (
    <ScrollArea {...bars} focused={focused} surface={surface} onSelect={onSelect}>
      <box flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1}>
        <scrollbox
          ref={scrollRef}
          scrollX
          scrollY
          flexGrow={1}
          onMouseDown={clicks.onPanelMouseDown}
          onMouseUp={clicks.onPanelMouseUp}
          scrollbarOptions={NO_BARS}
        >
          {entries.map((entry) => (
            <TreeRow
              key={entry.path}
              entry={entry}
              background={surface}
              selected={selectedPaths.has(entry.path)}
              cursor={cursorPath === entry.path}
              open={openPaths.has(entry.path)}
              onToggle={actions.onToggle}
              onMouseUp={clicks.onRowMouseUp}
              onRowClick={actions.onRowClick}
              onRowContextMenu={actions.onRowContextMenu}
              onSelect={onSelect}
            />
          ))}
        </scrollbox>
      </box>
    </ScrollArea>
  );
}
