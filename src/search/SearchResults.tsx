import { useRef } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { ScrollArea } from "../shared/ScrollArea";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import { useVisibleRows } from "../shared/use-visible-rows";
import type { SearchMatch } from "./find-matches";
import { MatchRow } from "./MatchRow";
import type { ResultRow } from "./result-rows";
import { ResultFileRow } from "./ResultFileRow";

export interface SearchResultsProps {
  rows: ResultRow[];
  openedKey: string | null;
  focused: boolean;
  surface: string;
  onToggleFile: (path: string) => void;
  onOpenMatch: (key: string, path: string, match: SearchMatch) => void;
  onSelect: () => void;
}

export function SearchResults(props: SearchResultsProps) {
  const { rows, openedKey, focused, surface, onToggleFile, onOpenMatch, onSelect } = props;
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const { start, end } = useVisibleRows(scrollRef, rows.length);

  return (
    <ScrollArea {...bars} focused={focused} surface={surface} onSelect={onSelect}>
      <box flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingX={1}>
        {/* Not focusable: a click on a result would take the keys away from the text field. */}
        <scrollbox ref={scrollRef} scrollY flexGrow={1} focusable={false} scrollbarOptions={NO_BARS}>
          <box height={start} flexShrink={0} />
          {rows.slice(start, end).map((row) =>
            "file" in row ? (
              <ResultFileRow
                key={row.key}
                file={row.file}
                background={surface}
                open={row.isOpen}
                onToggle={() => onToggleFile(row.key)}
              />
            ) : (
              <MatchRow
                key={row.key}
                match={row.match}
                opened={row.key === openedKey}
                onPress={() => onOpenMatch(row.key, row.path, row.match)}
              />
            ),
          )}
          <box height={rows.length - end} flexShrink={0} />
        </scrollbox>
      </box>
    </ScrollArea>
  );
}
