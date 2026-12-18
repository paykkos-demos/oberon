/**
 * The code-editor panel element: a titled, bordered pane that shows a real,
 * editable, syntax-highlighted source buffer.
 *
 * The panel is a `TextareaRenderable` wrapped in the same chrome the file-tree
 * panel uses. It grows to fill the space its parent gives it, so the parent
 * decides how much width it gets.
 *
 * Unlike `<code>`, a `<textarea>` does not highlight on its own: it renders the
 * raw text of its buffer. The highlighting is applied here, by hand. The panel
 * owns a `ts-syntax-highlighter` instance; on every content change it waits for a
 * short quiet period (the debounce below), re-tokenizes the whole buffer, and
 * paints each token through the `SyntaxStyle` built from `syntax.ts`. The
 * highlighter is created once and the style is a native resource owned by the
 * renderer's scene, released when the panel unmounts.
 *
 * The panel has two visual states, decided by the parent via the `focused`
 * prop:
 *  - focused:   highlight border, raised surface, bright title and text
 *  - unfocused: dim border, flat panel background, dim title and text
 *
 * Like `Button`, the panel only renders state; the parent owns focus and
 * decides what a mouse interaction means. The panel reports any mouse
 * interaction — press, release, or wheel — via `onSelect`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRenderer, useAnimationTick } from "@opentui/react";
import { SyntaxStyle, type TextareaRenderable, type MouseEvent } from "@opentui/core";
import { createHighlighter, type Highlighter } from "ts-syntax-highlighter";
import { syntaxStyles } from "../../syntax";
import { palette } from "../../theme";
import { tokenStyleId } from "../../token-style";

/**
 * How long the buffer must stay quiet before it is re-tokenized. Re-painting the
 * whole document on every keystroke would be wasteful; waiting for a short pause
 * means the tokenizer runs once per burst of typing, not once per character.
 */
const DEBOUNCE_MS = 150;

/**
 * How often the scroll indicators and the gutter re-read the textarea's viewport.
 * The textarea is a native renderable with no "scrolled" event, so the only way to
 * keep the drawn track, thumb, and line numbers in step with it is to poll. A tick
 * faster than the eye can follow keeps the thumb and the numbers from lagging a
 * frame behind a wheel or key scroll.
 */
const SCROLL_POLL_FPS = 30;

/**
 * The gutter's own horizontal padding, in cells, on each side of the numbers. The
 * left pad keeps the digits off the frame's edge; the right pad keeps them off the
 * code. Both are fixed, so the gutter's width is decided purely by how many digits
 * the widest line number needs.
 */
const GUTTER_PADDING = 1;

/**
 * The scroll geometry the indicators are drawn from, sampled from the textarea on
 * each tick. The textarea stays the single source of truth: nothing here is cached or
 * mirrored, it is read fresh every time the indicators need to paint.
 */
interface ScrollSample {
  /** Current scroll offsets, in rows / columns. */
  offsetX: number;
  offsetY: number;
  /** Size of the visible window, in columns / rows. */
  width: number;
  height: number;
  /** Total content size, in columns / rows. */
  totalCols: number;
  totalLines: number;
}

export interface CodeEditorPanelProps {
  /**
   * Whether this panel currently holds focus. A focused panel is drawn with a
   * highlight border and a raised surface; an unfocused one gets a dim border
   * and a flat panel background.
   */
  focused: boolean;
  /**
   * The source text to display, and the language it is written in. The parent
   * owns the content; the panel only paints it.
   */
  content: string;
  /**
   * The language the content is written in, e.g. "typescript". It selects the
   * grammar the tokenizer parses the buffer with.
   */
  filetype: string;
  /** Called when the panel is clicked. The parent decides what that means. */
  onSelect: () => void;
}

/**
 * The code-editor panel: a bordered, titled pane showing a syntax-highlighted,
 * editable buffer.
 */
export function CodeEditorPanel({ focused, content, filetype, onSelect }: CodeEditorPanelProps) {
  const renderer = useRenderer();

  // The syntax style is a native resource owned by the renderer's scene, so it is
  // built once per renderer rather than per render. It is released when the panel
  // unmounts — after the buffer that reads from it has been torn down.
  const syntaxStyleRef = useRef<SyntaxStyle | null>(null);
  if (syntaxStyleRef.current === null) {
    syntaxStyleRef.current = SyntaxStyle.fromStyles(syntaxStyles, renderer.nativeScene);
  }
  const syntaxStyle = syntaxStyleRef.current;

  // The highlighter and the pending re-tokenize timer are owned by the panel and
  // live for its lifetime. Both are cleaned up on unmount.
  const highlighterRef = useRef<Highlighter | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<TextareaRenderable | null>(null);

  // The language the buffer is tokenized with. It is read through a ref so the
  // debounce callback always sees the latest value without re-arming the timer.
  const filetypeRef = useRef(filetype);
  filetypeRef.current = filetype;

  const borderColor = focused ? palette.highlight : palette.borderDim;
  const titleColor = focused ? palette.text : palette.textDim;
  const backgroundColor = focused ? palette.surfaceFocus : palette.panel;
  const textColor = focused ? palette.text : palette.textDim;

  // ── Scroll indicators ─────────────────────────────────────────────────────
  // The indicators are drawn from the textarea's live scroll state. The textarea is
  // a native renderable with no "scrolled" event, so the panel polls its viewport on
  // a shared animation tick and keeps the drawn track and thumb in step with it.
  const [scroll, setScroll] = useState<ScrollSample>({
    offsetX: 0,
    offsetY: 0,
    width: 0,
    height: 0,
    totalCols: 0,
    totalLines: 0,
  });

  useAnimationTick(SCROLL_POLL_FPS, () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const view = textarea.editorView;
    const vp = view.getViewport();
    setScroll({
      offsetX: vp.offsetX,
      offsetY: vp.offsetY,
      width: vp.width,
      height: vp.height,
      totalCols: view.getLogicalLineInfo().lineWidthColsMax,
      totalLines: view.getTotalVirtualLineCount(),
    });
  });

  // An active bar press: the axis it belongs to, the grab offset within the thumb (in
  // cells, from the thumb's leading edge), and the pointer position it was taken at.
  // Mirrors the native ScrollBox's `barPress` state: it is set on `down` and cleared on
  // `up`, and while it is set, drag events scrub the scroll instead of re-jumping. A null
  // ref means no press is in progress.
  const barPressRef = useRef<{ axis: "x" | "y"; offset: number; at: number } | null>(null);

  // Move the scroll to a fraction of the maximum offset along an axis, reading the
  // geometry fresh so the target is exact. The fraction is the pointer's position along
  // the track divided by the track's length; the maximum is the total content size
  // minus the visible window.
  //
  // Changing the viewport alone does not repaint: the textarea is a native renderable
  // that only redraws when it is marked dirty. Every scroll change is therefore paired
  // with a requestRender on the renderable, the same way the library's own wheel
  // handler pairs setViewport with requestRender.
  const scrollTo = useCallback((axis: "x" | "y", fraction: number) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const view = textarea.editorView;
    const vp = view.getViewport();
    const total = axis === "y" ? view.getTotalVirtualLineCount() : view.getLogicalLineInfo().lineWidthColsMax;
    const visible = axis === "y" ? vp.height : vp.width;
    const max = Math.max(0, total - visible);
    const target = Math.max(0, Math.min(max, Math.round(fraction * max)));
    if (axis === "y") {
      if (target !== vp.offsetY) {
        view.setViewport(vp.offsetX, target, vp.width, vp.height, true);
        textarea.requestRender();
      }
    } else {
      if (target !== vp.offsetX) {
        view.setViewport(target, vp.offsetY, vp.width, vp.height, true);
        textarea.requestRender();
      }
    }
  }, []);

  // Resolve a style name to the numeric id the native buffer paints with. The
  // style table is registered on the syntax style; an unknown name falls back to
  // the table's default so a token is never left unstyled.
  const resolveStyleId = useCallback((styleName: string): number | null => {
    const style = syntaxStyleRef.current;
    if (!style) return null;
    return style.getStyleId(styleName);
  }, []);

  // Re-tokenize the whole buffer and paint every token. Called once on mount and
  // again after each quiet period of typing.
  const repaint = useCallback(() => {
    const textarea = textareaRef.current;
    const highlighter = highlighterRef.current;
    if (!textarea || !highlighter) return;

    const source = textarea.plainText;
    const lines = source.split("\n");

    textarea.clearAllHighlights();

    const result = highlighter.highlightSync(source, filetypeRef.current);
    for (const tokenLine of result.tokens) {
      const line = lines[tokenLine.line - 1];
      if (line === undefined) continue;
      for (const token of tokenLine.tokens) {
        if (token.content.length === 0) continue;
        const styleId = tokenStyleId(token, resolveStyleId);
        if (styleId === null) continue;
        const start = textarea.editBuffer.measureText(line.slice(0, token.offset));
        const end = start + textarea.editBuffer.measureText(token.content);
        textarea.addHighlight(tokenLine.line - 1, { start, end, styleId });
      }
    }
  }, [resolveStyleId]);

  // Schedule a re-tokenize after the buffer has been quiet for DEBOUNCE_MS. Each
  // keystroke resets the timer, so the tokenizer runs once per burst of typing.
  const scheduleRepaint = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      repaint();
    }, DEBOUNCE_MS);
  }, [repaint]);

  // Create the highlighter, paint the initial content, and wire the debounced
  // re-tokenize to the buffer's content-change event. The cleanup cancels any
  // pending timer and releases the syntax style.
  useEffect(() => {
    let cancelled = false;

    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.editBuffer.setSyntaxStyle(syntaxStyle);

    createHighlighter({ cache: false }).then((highlighter) => {
      if (cancelled) {
        highlighterRef.current = highlighter;
        return;
      }
      highlighterRef.current = highlighter;
      repaint();
    });

    // The renderable emits content-changed through its own listener; hook the
    // debounced re-tokenize onto it. The React wrapper assigns onContentChange
    // directly, so we set the handler on the renderable rather than via a prop.
    const existing = textarea.onContentChange;
    textarea.onContentChange = (event) => {
      existing?.(event);
      scheduleRepaint();
    };

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [repaint, scheduleRepaint, syntaxStyle]);

  // Release the syntax style when the panel unmounts, after the buffer that reads
  // from it has been torn down.
  useEffect(() => {
    return () => {
      syntaxStyle.destroy();
    };
  }, [syntaxStyle]);

  // ── Track / thumb geometry ────────────────────────────────────────────────
  // The track is the whole 1-cell strip; the thumb is the visible fraction of it.
  // Both axes are laid out the same way: a dim track box whose children are three
  // flex segments whose grow weights are the line (or column) counts above, within
  // and below the visible window. Because the weights sum to the total, the
  // distribution is exact and no parallel scroll state is kept — every number is read
  // from the textarea on the tick above.
  //
  // A strip is only drawn when its axis can actually scroll: an axis that fits
  // entirely shows no track at all, rather than an empty rail. When there is
  // something to scroll, the tones follow the panel's focus state, the same way
  // the border and title do: focused, the track and thumb are the two bright tones
  // (muted track, accent thumb) and the arrows take the accent; unfocused, the
  // thumb collapses to the flat muted tone, but the arrows keep a bright tone of
  // their own, so the controls never disappear into the rail. The track is always
  // muted — it is the "empty rail" the thumb slides along, in both states.
  const trackColor = palette.muted;
  const thumbColor = focused ? palette.accent : palette.muted;
  const arrowColor = focused ? palette.accent : palette.textDim;

  // Whether each axis can actually scroll, i.e. whether its track is drawn at all.
  const canScrollX = scroll.totalCols > scroll.width;
  const canScrollY = scroll.totalLines > scroll.height;

  // ── Gutter ────────────────────────────────────────────────────────────────
  // The gutter is a fixed-width column on the left that paints the numbers of the
  // lines currently in view. It reads the same scroll sample the tracks do, so the
  // numbers and the thumbs can never drift apart: both are redrawn from one read of
  // the viewport on the same tick.
  //
  // The width is decided by the widest line number the buffer can show — the digit
  // count of the total line count — plus the fixed padding on each side. Because it
  // is derived from the total (not the visible window), the width is stable for a
  // given buffer: it does not jitter as the scroll position crosses a power of ten.
  const gutterDigits = scroll.totalLines > 0 ? Math.floor(Math.log10(scroll.totalLines)) + 1 : 1;
  const gutterWidth = gutterDigits + GUTTER_PADDING * 2;

  // The numbers of the lines currently in view, one per row, right-aligned. The
  // visible window is exactly the viewport the textarea reports, so the gutter draws
  // the numbers of the lines the textarea is actually showing — nothing more, nothing
  // less. A line past the end of the buffer (which can only happen if the viewport
  // is taller than the buffer) is left blank rather than numbered.
  const gutterNumbers: string[] = [];
  for (let row = 0; row < scroll.height; row++) {
    const lineNum = scroll.offsetY + row + 1;
    gutterNumbers.push(lineNum <= scroll.totalLines ? lineNum.toString() : "");
  }

  // The gutter's numbers follow the panel's focus state, one tone dimmer than the
  // code itself, so the code stays the brightest thing on the surface: focused, the
  // numbers are the dim-text tone; unfocused, they collapse to the muted tone.
  const gutterColor = focused ? palette.textDim : palette.muted;

  // ── Track / thumb interaction ──────────────────────────────────────────────
  // One handler owns the whole strip and dispatches on the event's type, exactly
  // like the native ScrollBox's `handleBarMouse`: a fresh `down` either jumps the
  // scroll to the pointer (a click on empty track) or starts a drag (a click on the
  // thumb); a `drag` or `up` then scrubs while the press is in progress; a `drag-end`
  // neither scrubs nor clears. The mouse event's coordinates are absolute terminal
  // cells, so the track's own origin is subtracted to get a position along the
  // track — the same convention the native `thumbPointer` uses.
  //
  // The strip halts propagation so the click never reaches the panel's focus handler,
  // so it reports the selection itself before stopping the event.
  const onBarMouse = useCallback(
    (axis: "x" | "y", event: MouseEvent) => {
      const press = barPressRef.current;
      const track = event.currentTarget;
      if (!track) return;
      const length = axis === "y" ? track.height : track.width;
      const along = axis === "y" ? event.y - track.y : event.x - track.x;
      const total = axis === "y" ? scroll.totalLines : scroll.totalCols;
      const offset = axis === "y" ? scroll.offsetY : scroll.offsetX;
      const visible = axis === "y" ? scroll.height : scroll.width;
      // The thumb is the visible fraction of the track: its leading edge sits at
      // offset / total of the length and it spans visible / total of it, the same
      // fractions the three flex segments are given.
      const thumbStart = total === 0 ? 0 : (offset / total) * length;
      const thumbSize = total === 0 ? 0 : (visible / total) * length;

      // While a press is in progress, a drag or a release scrubs the scroll — but
      // only when the pointer has actually moved, exactly like the native
      // `dragThumb`, which returns early when the pointer sits on the cell it last
      // saw. A release at the very cell it pressed is therefore a no-op, so a pure
      // click on the thumb keeps its grab and a pure click on the track keeps its
      // jump instead of being scrubbed back. A drag-end neither scrubs nor clears,
      // it only stops the event.
      if (press && (event.type === "drag" || event.type === "up" || event.type === "drag-end")) {
        if (event.type !== "drag-end" && along !== press.at) {
          press.at = along;
          // The pointer's position minus the grab offset is the thumb's new leading
          // edge; the range the leading edge can actually move is the track minus the
          // thumb, so a drag past either end pins the thumb there rather than
          // scrolling into negative offset or past the maximum.
          const span = Math.max(0, length - thumbSize);
          const lead = Math.max(0, Math.min(span, along - press.offset));
          const fraction = span === 0 ? 0 : lead / span;
          scrollTo(axis, fraction);
        }
        if (event.type === "up") {
          barPressRef.current = null;
        }
        event.stopPropagation();
        return;
      }

      if (event.type !== "down" || event.button !== 0) return;

      // A fresh press reports the selection, then either jumps the scroll to the
      // pointer (a click on empty track) or records the grab offset and starts a drag
      // (a click on the thumb, which never jumps).
      onSelect();
      const inThumb = along >= thumbStart && along < thumbStart + thumbSize;
      if (!inThumb) {
        const fraction = length === 0 ? 0 : along / length;
        scrollTo(axis, fraction);
      }
      barPressRef.current = {
        axis,
        offset: Math.max(0, Math.min(thumbSize, along - thumbStart)),
        at: along,
      };
      event.stopPropagation();
    },
    [scroll, scrollTo, onSelect],
  );

  // An arrow button nudges the scroll by exactly one line (or one column) in its
  // direction. The offset is read fresh from the native view — never from the cached
  // `scroll` sample, which lags a tick behind a click — then clamped to the same
  // [0, total - visible] range the track thumb is bounded by, so an arrow press at the
  // edge is a no-op rather than an overshoot.
  //
  // As with the track, changing the viewport alone does not repaint: the nudge is
  // paired with a requestRender on the renderable, so the buffer redraws at the new
  // offset instead of continuing to paint the old one.
  const nudge = useCallback((axis: "x" | "y", delta: number) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const view = textarea.editorView;
    const vp = view.getViewport();
    if (axis === "y") {
      const max = Math.max(0, view.getTotalVirtualLineCount() - vp.height);
      const next = Math.max(0, Math.min(max, vp.offsetY + delta));
      if (next !== vp.offsetY) {
        view.setViewport(vp.offsetX, next, vp.width, vp.height, true);
        textarea.requestRender();
      }
    } else {
      const lineWidthMax = view.getLogicalLineInfo().lineWidthColsMax;
      const max = Math.max(0, lineWidthMax - vp.width);
      const next = Math.max(0, Math.min(max, vp.offsetX + delta));
      if (next !== vp.offsetX) {
        view.setViewport(next, vp.offsetY, vp.width, vp.height, true);
        textarea.requestRender();
      }
    }
  }, []);

  // An arrow press reports the selection and halts propagation, exactly like a
  // track press: the arrow is a whole action, so the event must never bubble up to
  // the panel's focus handler or reach the thumb's drag handler. The nudge fires on
  // the press alone — a release never nudges, exactly like the native
  // ScrollBarPart, whose mouseup only halts the timed repeat. The arrow is a fixed
  // 1-cell target at the very end of its strip, so it can never overlap the thumb,
  // which lives between the two arrows.
  const onArrow = useCallback(
    (axis: "x" | "y", delta: number, event: MouseEvent) => {
      onSelect();
      if (event.type === "down") nudge(axis, delta);
      event.stopPropagation();
    },
    [nudge, onSelect],
  );

  return (
    <box
      border={["top", "left"]}
      borderStyle="rounded"
      borderColor={borderColor}
      title=" code editor "
      titleColor={titleColor}
      titleAlignment="center"
      backgroundColor={backgroundColor}
      flexDirection="column"
      flexGrow={1}
      onMouseDown={onSelect}
      onMouseUp={onSelect}
      onMouseScroll={onSelect}
    >
      <box flexDirection="row" flexGrow={1} minHeight={0}>
        {/*
          The gutter is a fixed-width column on the left that paints the numbers of the
          lines currently in view. It is its own column, so a horizontal scroll moves
          the code beneath it but never the numbers: the gutter is pinned left.
        */}
        <box
          flexDirection="column"
          width={gutterWidth}
          flexShrink={0}
          paddingX={GUTTER_PADDING}
          backgroundColor={backgroundColor}
        >
          {gutterNumbers.map((num, row) => (
            <text key={row} fg={gutterColor} textAlign="right" height={1}>
              {num}
            </text>
          ))}
        </box>
        {/*
          The text wrapper carries the padding, not the frame: the frame's edges must
          stay occupied by the tracks, so the padding sits one level in, around the
          buffer alone.
        */}
        <box
          flexDirection="column"
          flexGrow={1}
          flexShrink={1}
          flexBasis={0}
          minHeight={0}
          paddingX={1}
        >
          <textarea
            ref={textareaRef}
            focused={focused}
            initialValue={content}
            syntaxStyle={syntaxStyle}
            textColor={textColor}
            backgroundColor={backgroundColor}
            wrapMode="none"
            flexGrow={1}
            flexShrink={1}
            flexBasis={0}
            minHeight={0}
          />
        </box>
        {/* Vertical track: the right edge, drawn only while the buffer can actually
          scroll vertically. A dim 1-cell column with a bright thumb, bookended by
          fixed 1-cell arrow buttons. The arrows are their own hit targets at the
          very top and bottom of the strip; the three flex segments (above, thumb,
          below) live between them inside a track-region box that owns the mouse
          handlers, so an arrow can never overlap the thumb. */}
        {canScrollY && (
          <box
            flexDirection="column"
            width={1}
            flexShrink={0}
            backgroundColor={trackColor}
          >
            <text
              fg={arrowColor}
              height={1}
              flexShrink={0}
              onMouseUp={(e) => onArrow("y", -1, e)}
              onMouseDown={(e) => onArrow("y", -1, e)}
            >
              ▲
            </text>
            <box
              flexDirection="column"
              flexGrow={1}
              flexShrink={0}
              onMouseDown={(e) => onBarMouse("y", e)}
              onMouseUp={(e) => onBarMouse("y", e)}
              onMouseDrag={(e) => onBarMouse("y", e)}
              onMouseDragEnd={(e) => onBarMouse("y", e)}
            >
              <box flexGrow={scroll.offsetY} flexShrink={0} />
              <box
                flexGrow={Math.max(0, scroll.height)}
                flexShrink={0}
                minHeight={scroll.height > 0 ? 1 : 0}
                backgroundColor={thumbColor}
              />
              <box
                flexGrow={Math.max(0, scroll.totalLines - scroll.offsetY - scroll.height)}
                flexShrink={0}
              />
            </box>
            <text
              fg={arrowColor}
              height={1}
              flexShrink={0}
              onMouseUp={(e) => onArrow("y", 1, e)}
              onMouseDown={(e) => onArrow("y", 1, e)}
            >
              ▼
            </text>
          </box>
        )}
      </box>
      {/* Horizontal track: the bottom edge, drawn only while the buffer can actually
        scroll horizontally. A dim 1-cell row with a bright thumb, bookended by
        fixed 1-cell arrow buttons at its very left and right. The arrows are their
        own hit targets; the three flex segments (left, thumb, right) live between
        them inside a track-region box that owns the mouse handlers. */}
      {canScrollX && (
        <box
          flexDirection="row"
          height={1}
          flexShrink={0}
          backgroundColor={trackColor}
        >
          <text
            fg={arrowColor}
            width={1}
            flexShrink={0}
            onMouseUp={(e) => onArrow("x", -1, e)}
            onMouseDown={(e) => onArrow("x", -1, e)}
          >
            ◀
          </text>
          <box
            flexDirection="row"
            flexGrow={1}
            flexShrink={0}
            onMouseDown={(e) => onBarMouse("x", e)}
            onMouseUp={(e) => onBarMouse("x", e)}
            onMouseDrag={(e) => onBarMouse("x", e)}
            onMouseDragEnd={(e) => onBarMouse("x", e)}
          >
            <box flexGrow={scroll.offsetX} flexShrink={0} />
            <box
              flexGrow={Math.max(0, scroll.width)}
              flexShrink={0}
              minWidth={scroll.width > 0 ? 1 : 0}
              backgroundColor={thumbColor}
            />
            <box
              flexGrow={Math.max(0, scroll.totalCols - scroll.offsetX - scroll.width)}
              flexShrink={0}
            />
          </box>
          <text
            fg={arrowColor}
            width={1}
            flexShrink={0}
            onMouseUp={(e) => onArrow("x", 1, e)}
            onMouseDown={(e) => onArrow("x", 1, e)}
          >
            ▶
          </text>
        </box>
      )}
    </box>
  );
}