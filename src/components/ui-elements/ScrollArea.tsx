/**
 * A reusable scroll container with themed scrollbar indicators.
 *
 * OpenTUI's `<scrollbox>` is a native scroll container: its scroll offset, range,
 * and the scrollbar bars (track, thumb, and the arrow buttons at each end) are all
 * native state of the box's scene node. The mouse semantics come for free from the
 * renderable:
 *
 *   - a press on an arrow scrolls one step and repeats while held,
 *   - a press on the track jumps the content to the corresponding part,
 *   - a drag that started on the track or thumb moves the thumb with the pointer.
 *
 * This component wraps that renderable and paints its bars with the app's palette, so
 * a panel gets a consistent, self-contained scrollbar simply by dropping its content
 * inside a `<ScrollArea>`. It is deliberately thin: it owns no scroll state of its
 * own and forwards everything else to the underlying `<scrollbox>`.
 *
 * The component is orientation-agnostic. Set `horizontal`, `vertical` (or both) to
 * decide which axes can scroll; an axis that is not enabled never shows its bar.
 */
import { type ReactNode } from "react";
import { palette } from "../../theme";

export interface ScrollAreaProps {
  /** The content to scroll. */
  children: ReactNode;
  /**
   * Whether the content can scroll sideways. When enabled, a horizontal scrollbar
   * (track, thumb, and left/right arrows) appears along the bottom edge whenever the
   * content is wider than the visible area.
   */
  horizontal?: boolean;
  /**
   * Whether the content can scroll vertically. When enabled, a vertical scrollbar
   * (track, thumb, and up/down arrows) appears along the right edge whenever the
   * content is taller than the visible area.
   */
  vertical?: boolean;
}

/**
 * The scrollbar's two colors, derived from the palette.
 *
 * The track (the groove the thumb slides in) is the dimmer of the two, and the thumb
 * (the part the pointer grabs) is the brighter one, so the draggable piece reads as the
 * foreground against the groove. The arrows are painted in the same bright foreground
 * as the thumb, on the panel background, so they sit flush with the bar.
 */
function scrollbarColors() {
  return {
    showArrows: true,
    arrowOptions: {
      foregroundColor: palette.textDim,
      backgroundColor: palette.panel,
    },
    trackOptions: {
      backgroundColor: palette.muted,
      foregroundColor: palette.textDim,
    },
  };
}

/**
 * A scroll container with themed scrollbar indicators on the axes it enables.
 *
 * Like the other panel elements, it only renders state; the parent decides what a
 * click means. It reports interaction through the underlying `<scrollbox>`'s own
 * mouse handling, so no extra wiring is needed here.
 */
export function ScrollArea({ children, horizontal = false, vertical = true }: ScrollAreaProps) {
  const bars = scrollbarColors();

  return (
    <scrollbox
      scrollX={horizontal}
      scrollY={vertical}
      horizontalScrollbarOptions={horizontal ? bars : undefined}
      verticalScrollbarOptions={vertical ? bars : undefined}
      flexDirection="column"
      flexShrink={1}
      minHeight={0}
      flexGrow={1}
    >
      {children}
    </scrollbox>
  );
}