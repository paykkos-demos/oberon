import { useMemo, useRef, type RefObject } from "react";
import { parseColor, StyledText, type BoxRenderable, type MouseEvent, type ScrollBoxRenderable } from "@opentui/core";
import { chunkOf, coloredText } from "../highlighting/colored-text";
import { docChunks } from "../highlighting/doc-text";
import type { NameInfo } from "../language/find-info";
import { keepSelection } from "../shared/Backdrop";
import { ScrollArea } from "../shared/ScrollArea";
import { palette } from "../shared/theme";
import { NO_BARS, useScrollBoxBars } from "../shared/use-scroll-box-bars";
import { rowWidth, wrapChunks } from "../shared/wrap-chunks";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { placeAtWord } from "./suggestion-layout";
import { columnOf } from "./text-positions";

const MAX_WIDTH = 80;
const MAX_ROWS = 16;
/** The frame, and a column on both sides. The scrollbar takes the right one. */
const FRAME_AND_PADDING = 4;

const ignoreSelect = () => {};
const stop = (event: MouseEvent) => event.stopPropagation();

interface InfoBoxProps {
  info: NameInfo;
  boxRef: RefObject<BoxRenderable | null>;
  textareaRef: RefObject<IndependentScrollEditor | null>;
  /** The panel, which the box stays inside of. */
  panelRef: RefObject<BoxRenderable | null>;
  onMouseOut: (event: MouseEvent) => void;
}

/** The type and the description right above a name, or below it without space there. It is no overlay and does not dim the app. */
export function InfoBox({ info, boxRef, textareaRef, panelRef, onMouseOut }: InfoBoxProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);
  const bars = useScrollBoxBars(scrollRef);
  const textarea = textareaRef.current;
  const panel = panelRef.current;
  const space = Math.min(MAX_WIDTH, (panel?.width ?? 0) - 2 - FRAME_AND_PADDING);

  const { content, width, rows } = useMemo(() => {
    const signature = wrapChunks(coloredText(info.signature, "typescript").chunks, space);
    const docs = info.docs === "" ? [] : wrapChunks(docChunks(info.docs), space);
    const widest = Math.max(...[...signature, ...docs].map(rowWidth));
    const line = docs.length > 0 ? [[{ ...chunkOf("─".repeat(widest), "default"), fg: parseColor(palette.borderDim) }]] : [];
    const all = [...signature, ...line, ...docs];
    const chunks = all.flatMap((row, index) => (index === 0 ? row : [chunkOf("\n", "default"), ...row]));
    return { content: new StyledText(chunks), width: widest, rows: all.length };
  }, [info, space]);

  if (!textarea || !panel) return null;
  const { line, character } = info.range.start;
  const { offsetX, offsetY } = textarea.editorView.getViewport();
  const word = {
    x: textarea.x + columnOf(textarea, textarea.plainText.split("\n")[line] ?? "", character) - offsetX,
    y: textarea.y + textarea.rowOf(line) - offsetY,
  };
  const size = { width: width + FRAME_AND_PADDING, rows: Math.min(rows, MAX_ROWS) };
  // Not over the tabs, because their icons are images, which the terminal draws above everything.
  const top = textarea.y - 1;
  const area = { x: panel.x, y: top, width: panel.width, height: panel.y + panel.height - top };
  const place = placeAtWord(word, area, size, "above");
  if (!place) return null;

  return (
    <box
      ref={boxRef}
      position="absolute"
      {...place}
      top={place.top + top - panel.y}
      zIndex={100}
      border
      borderStyle="rounded"
      borderColor={palette.muted}
      backgroundColor={palette.panel}
      onMouseDown={(event) => {
        keepSelection(event);
        stop(event);
      }}
      onMouseUp={stop}
      onMouseScroll={stop}
      onMouseOut={onMouseOut}
    >
      <ScrollArea {...bars} focused surface={palette.panel} onSelect={ignoreSelect}>
        <box flexGrow={1} flexShrink={1} flexBasis={0} minHeight={0} paddingLeft={1}>
          <scrollbox ref={scrollRef} scrollY flexGrow={1} scrollbarOptions={NO_BARS}>
            <text content={content} height={rows} flexShrink={0} wrapMode="none" selectable={false} />
          </scrollbox>
        </box>
      </ScrollArea>
    </box>
  );
}
