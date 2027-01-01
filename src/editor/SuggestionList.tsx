import { useRef, useState, type RefObject } from "react";
import type { BoxRenderable } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";
import type { Suggestion } from "../language/suggestion";
import { positionOf } from "../language/text-offsets";
import { keepSelection } from "../shared/Backdrop";
import { MenuScroll, SCROLLBAR_WIDTH } from "../shared/MenuScroll";
import { handPointer } from "../shared/mouse-pointer";
import { palette } from "../shared/theme";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import { columnOf } from "./text-positions";
import { listWidth, placeAtWord, rowTexts, type ListPlace } from "./suggestion-layout";

export const PAGE_ROWS = 12;
const PLACE_FPS = 30;
const BORDER_AND_PADDING = 4;

export interface ShownSuggestions {
  /** The best first. Empty if there are none for a question that the user asked with a key. */
  items: Suggestion[];
  index: number;
  /** Where the word at the caret starts, as an index in the text. */
  from: number;
}

interface SuggestionListProps {
  shown: ShownSuggestions;
  textareaRef: RefObject<IndependentScrollEditor | null>;
  /** The panel, which the list stays inside of. */
  panelRef: RefObject<BoxRenderable | null>;
  onHighlight: (index: number) => void;
  onAccept: (suggestion: Suggestion) => void;
  /** Called when the place in the text is not visible any more. */
  onClose: () => void;
}

const NO_SUGGESTIONS = "no suggestions";

/**
 * The suggestions below the word at the caret, or above it without space there. It is no overlay like the menus: typing
 * goes on while it is open, so it neither dims the app nor takes the focus.
 */
export function SuggestionList({ shown, textareaRef, panelRef, onHighlight, onAccept, onClose }: SuggestionListProps) {
  const { items, index, from } = shown;
  const contentWidth = items.length > 0 ? listWidth(items) + SCROLLBAR_WIDTH : NO_SUGGESTIONS.length;
  const size = { width: contentWidth + BORDER_AND_PADDING, rows: Math.max(1, Math.min(PAGE_ROWS, items.length)) };

  const findPlace = (): ListPlace | null => {
    const textarea = textareaRef.current;
    const panel = panelRef.current;
    if (!textarea || !panel) return null;
    const text = textarea.plainText;
    const { line, character } = positionOf(text, from);
    const { offsetX, offsetY, height } = textarea.editorView.getViewport();
    const row = textarea.rowOf(line) - offsetY;
    if (row < 0 || row >= height) return null;
    const column = columnOf(textarea, text.split("\n")[line] ?? "", character) - offsetX;
    return placeAtWord({ x: textarea.x + column, y: textarea.y + row }, panel, size);
  };
  const [place, setPlace] = useState<ListPlace | null>(findPlace);
  const placedRef = useRef<ShownSuggestions | null>(null);

  // The text scrolls to the caret only when the next frame is drawn, and a resize moves everything.
  useAnimationTick(PLACE_FPS, () => {
    const next = findPlace();
    if (!next && placedRef.current === shown) return onClose();
    placedRef.current = shown;
    setPlace((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
  });
  if (!place) return null;

  return (
    <box
      position="absolute"
      {...place}
      zIndex={100}
      border
      borderStyle="rounded"
      borderColor={palette.highlight}
      backgroundColor={palette.panel}
      onMouseDown={(event) => {
        keepSelection(event);
        event.stopPropagation();
      }}
      onMouseUp={(event) => event.stopPropagation()}
      onMouseScroll={(event) => event.stopPropagation()}
    >
      {items.length === 0 ? (
        <text fg={palette.muted} marginLeft={1} selectable={false}>{NO_SUGGESTIONS}</text>
      ) : (
        <MenuScroll items={items} highlightedIndex={index}>
          {(item, each) => {
            const isHighlighted = each === index;
            const { label, hint } = rowTexts(item, place.width - BORDER_AND_PADDING - SCROLLBAR_WIDTH);
            return (
              <box
                key={each}
                ref={handPointer}
                flexDirection="row"
                flexShrink={0}
                justifyContent="space-between"
                backgroundColor={isHighlighted ? palette.surfaceHover : palette.panel}
                // Not `onMouseOver`: the list can open under a pointer that rests there.
                onMouseMove={() => onHighlight(each)}
                onMouseUp={() => onAccept(item)}
              >
                <text fg={isHighlighted ? palette.text : palette.textDim} selectable={false}>{label}</text>
                <text fg={isHighlighted ? palette.accent : palette.muted} selectable={false}>{hint}</text>
              </box>
            );
          }}
        </MenuScroll>
      )}
    </box>
  );
}
