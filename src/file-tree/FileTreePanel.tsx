import { useEffect, useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { palette } from "../shared/theme";
import type { TreeEntry } from "./read-directory";
import type { TreeReveal } from "./selection-store";
import { TreeRow } from "./TreeRow";
import { useRevealRow } from "./use-reveal-row";
import { useRowClicks, type RowActions } from "./use-row-clicks";
import { useTreeScrollBars } from "./use-tree-scroll-bars";

export interface FileTreePanelProps extends RowActions {
  entries: TreeEntry[];
  openPaths: ReadonlySet<string>;
  selectedPaths: ReadonlySet<string>;
  cursorPath: string | null;
  revealed: TreeReveal | null;
  width: number;
  focused: boolean;
  onSelect: () => void;
}

export function FileTreePanel({
  entries,
  openPaths,
  selectedPaths,
  cursorPath,
  revealed,
  width,
  focused,
  onSelect,
  ...actions
}: FileTreePanelProps) {
  const surface = focused ? palette.surfaceFocus : palette.panel;
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const clicks = useRowClicks(actions);
  const bars = useTreeScrollBars(scrollRef, focused, surface);

  useEffect(() => {
    const box = scrollRef.current;
    if (cursorPath === null || !box) return;
    const left = box.scrollLeft;
    box.scrollChildIntoView(cursorPath, { align: "nearest" });
    box.scrollLeft = left;
  }, [cursorPath]);
  useRevealRow(scrollRef, entries, revealed);

  return (
    <box
      border
      borderStyle="rounded"
      borderColor={focused ? palette.highlight : palette.borderDim}
      title=" file tree "
      titleColor={focused ? palette.text : palette.textDim}
      titleAlignment="center"
      backgroundColor={surface}
      flexDirection="column"
      paddingX={1}
      paddingY={0}
      flexShrink={0}
      width={width}
      onMouseDown={(event) => {
        onSelect();
        clicks.onPanelMouseDown(event);
      }}
      onMouseUp={(event) => {
        onSelect();
        clicks.onPanelMouseUp(event);
      }}
      onMouseScroll={onSelect}
    >
      <scrollbox
        ref={scrollRef}
        scrollX
        scrollY
        flexGrow={1}
        onMouse={bars.onMouse}
        verticalScrollbarOptions={bars.vertical}
        horizontalScrollbarOptions={bars.horizontal}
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
      <box position="absolute" left={-1} top={-1} width={1} height={1} renderAfter={bars.paint} />
    </box>
  );
}
