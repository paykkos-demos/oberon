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
 * The spans a tab was painted with travel with it: every paint caches them under the
 * tab's path, and a tab that is re-entered has its spans restored synchronously,
 * before the next frame is drawn. A tab switch therefore never shows a window of
 * unhighlighted text while the debounce waits.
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
import type { EditorTab, ScrollOffset } from "../../store/editor";
import { TabBar } from "./TabBar";
// Importing the module for its side effect registers the `independent-scroll-editor`
// tag with the reconciler's component catalogue. This import must survive as a
// bare side-effect import: the class is only ever used as a type below, and a
// binding used solely in type positions is erased at transpile time, which would
// leave the tag unregistered.
import "./IndependentScrollEditor";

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

/**
 * One tab's last paint, cached while the tab is inactive. The cache is keyed by path
 * and validated by content: an entry is only restored when its text still matches the
 * tab's, so a stale entry — text edited while the tab was away, and therefore never
 * re-tokenized — is never re-applied, and the debounced repaint takes over instead.
 */
interface HighlightCacheEntry {
  /** The text the spans below were computed from. */
  content: string;
  /** Spans per logical line, in the order they were painted. */
  lines: Array<Array<{ start: number; end: number; styleId: number }>>;
}

export interface CodeEditorPanelProps {
  /**
   * Whether this panel currently holds focus. A focused panel is drawn with a
   * highlight border and a raised surface; an unfocused one gets a dim border
   * and a flat panel background.
   */
  focused: boolean;
  /**
   * The open files, in the order they were opened, and the path of the one the
   * editor shows. The parent owns the tabs; the panel only paints them.
   */
  tabs: EditorTab[];
  /** The path of the tab the editor shows, or null when no file is open. */
  activePath: string | null;
  /**
   * Each open tab's saved scroll position, keyed by its path. The panel restores
   * the incoming tab's offset from here when it loads the tab, and reports the
   * outgoing tab's offset back through `onScrollOffset` when it leaves it.
   */
  scrollOffsets: Record<string, ScrollOffset>;
  /**
   * Make the pressed tab active. The parent decides what that means.
   */
  onActivate: (path: string) => void;
  /**
   * Close the pressed tab. The parent decides what that means.
   */
  onClose: (path: string) => void;
  /**
   * The typed text, written back on every keystroke. The panel owns the live
   * buffer; this is how an edit reaches the parent, which stores it.
   */
  onContent: (content: string) => void;
  /**
   * Record a tab's scroll position. Called when the panel leaves a tab — to save
   * the outgoing tab's offset before its content is replaced — and when it
   * unmounts — to save the offset the textarea is holding. The parent stores it,
   * the same way it stores the typed text.
   */
  onScrollOffset: (path: string, offset: ScrollOffset) => void;
  /** Called when the panel is clicked. The parent decides what that means. */
  onSelect: () => void;
}

/**
 * The code-editor panel: a bordered, titled pane showing a syntax-highlighted,
 * editable buffer.
 */
export function CodeEditorPanel({ focused, tabs, activePath, scrollOffsets, onActivate, onClose, onContent, onScrollOffset, onSelect }: CodeEditorPanelProps) {
  const renderer = useRenderer();

  // The active tab's buffer, read from the tabs the parent owns. The panel is the
  // only writer to the buffer, and only on a keystroke; everything else reads it.
  const activeTab = tabs.find((t) => t.path === activePath);
  const content = activeTab?.content ?? "";
  const filetype = activeTab?.filetype ?? "text";

  // Whether there is nothing to edit: no tab is active, so there is no buffer to
  // show. When empty the panel drops the textarea, the gutter, and the tracks
  // entirely and shows a dimmed, empty surface, rather than an empty textarea
  // waiting for input — the tab bar above still renders, so the editor's frame
  // stays intact. This is the one piece of state the empty state turns on, read
  // straight from the active path the parent owns.
  const isEmpty = activePath === null;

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

  // The spans every tab has been painted with, keyed by path. Highlighting is derived
  // state, so it travels with the tab rather than the buffer: the cache is written on
  // every paint and read on every tab switch, so an entering tab shows its syntax
  // colors on the very first frame instead of waiting out the debounce.
  const highlightCacheRef = useRef<Record<string, HighlightCacheEntry>>({});

  // The language the buffer is tokenized with. It is read through a ref so the
  // debounce callback always sees the latest value without re-arming the timer.
  const filetypeRef = useRef(filetype);
  filetypeRef.current = filetype;

  // The write-back callback, read through a ref so the content-change handler always
  // sees the latest one. The callback is recreated whenever the active path changes
  // (it writes to that path), and the handler runs on a keystroke, so a ref is the
  // only way the handler is guaranteed to write to the tab that is active *now*.
  const onContentRef = useRef(onContent);
  onContentRef.current = onContent;

  // The scroll write-back callback, read through a ref for the same reason. It is
  // called from the load effect (to save the tab being left) and from the unmount
  // effect (to save the tab being held), both of which run at moments when the
  // callback identity may have changed, so the ref guarantees the latest one.
  const onScrollOffsetRef = useRef(onScrollOffset);
  onScrollOffsetRef.current = onScrollOffset;

  // The path whose content the textarea currently holds. The textarea is uncontrolled:
  // it is loaded with a tab's text once, when that tab becomes active, and it is not
  // reloaded on every render. This ref is the only record of what is loaded, so the
  // load effect below can tell a tab switch (a different path) from a keystroke (the
  // same path, new text) and only load on the former.
  const loadedPathRef = useRef<string | null>(null);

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
        view.setViewport(vp.offsetX, target, vp.width, vp.height, false);
        textarea.requestRender();
      }
    } else {
      if (target !== vp.offsetX) {
        view.setViewport(target, vp.offsetY, vp.width, vp.height, false);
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

  // Re-tokenize the whole buffer and paint every token, then cache the spans under
  // the path whose text they were computed from. Called once on mount and again after
  // each quiet period of typing; the cache is what a later tab switch restores from.
  const repaint = useCallback(() => {
    const textarea = textareaRef.current;
    const highlighter = highlighterRef.current;
    if (!textarea || !highlighter) return;

    const source = textarea.plainText;
    const lines = source.split("\n");

    textarea.clearAllHighlights();

    const painted: HighlightCacheEntry["lines"] = lines.map(() => []);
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
        painted[tokenLine.line - 1]?.push({ start, end, styleId });
      }
    }

    // Cache what was just painted, keyed by the path whose text it was computed from,
    // so switching back to the tab restores the spans synchronously instead of
    // waiting out the debounce again.
    const path = loadedPathRef.current;
    if (path !== null) {
      highlightCacheRef.current[path] = { content: source, lines: painted };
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
  //
  // The effect re-runs whenever the textarea's presence changes (`isEmpty`), so
  // the wiring always follows the live instance: an empty panel has no textarea to
  // wire, and a file opened after the empty state mounts a fresh renderable that
  // this effect then hooks. A tab switch does not change `isEmpty`, so the wiring
  // set up here persists across switches and is never rebuilt per tab.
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
    //
    // Every change — a keystroke or a programmatic load — is written back to the
    // store, so the buffer is never behind and survives a tab switch. The write is
    // idempotent: a load writes back the very text it just installed, and the store
    // skips a no-op write, so the two directions of the sync never feed each other.
    const existing = textarea.onContentChange;
    textarea.onContentChange = (event) => {
      existing?.(event);
      onContentRef.current(textarea.plainText);
      scheduleRepaint();
    };

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isEmpty, repaint, scheduleRepaint, syntaxStyle]);

  // ── Two-way sync: load on tab switch ───────────────────────────────────────
  // The textarea is uncontrolled: it holds whatever text it was last given. The
  // store, on the other hand, is the durable mirror of every open tab. When the
  // active tab changes, the new tab's text has to be pushed into the textarea — the
  // `initialValue` prop is one-shot and cannot do it after mount — so the load is
  // imperative, through `editBuffer.setText`.
  //
  // The load is driven by the active path, not the content: a keystroke also changes
  // the content (the write-back above updates the store), but it must not reload the
  // textarea out from under the caret. Only a change of *path* loads; a change of
  // content on the same path is the user typing and is left alone. The `loadedPath`
  // ref is what tells the two apart.
  //
  // A tab's scroll position travels with it. Leaving a tab, the offset the tab was
  // left at is written back to the store before its content is replaced, and
  // entering a tab, the offset it was left at is read back and applied, so switching
  // to a tab returns to exactly where it was left. The saved offset is clamped to
  // the range the incoming content actually scrolls over, since a resize between the
  // two visits can change what is scrollable.
  //
  // A tab's spans travel with it the same way. Leaving a tab, the spans it was
  // painted with were cached under its path by the last repaint; entering a tab, they
  // are read back and applied synchronously, before the next frame is drawn, so the
  // incoming tab never shows a window of unhighlighted text while the debounce waits.
  // The cache is only re-applied when its text still matches, so an entry that went
  // stale (text edited while the tab was away) is left to the debounced repaint.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (activePath !== loadedPathRef.current) {
      const view = textarea.editorView;
      // Save the tab being left, at the offset it is actually showing, before its
      // content is replaced and the offset is lost.
      const outgoing = loadedPathRef.current;
      if (outgoing !== null) {
        const vp = view.getViewport();
        onScrollOffsetRef.current(outgoing, { x: vp.offsetX, y: vp.offsetY });
      }
      textarea.editBuffer.setText(content);
      loadedPathRef.current = activePath;
      if (activePath !== null) {
        // Restore the tab being entered, at the offset it was left at, clamped to the
        // scroll range the new content has (an offset past the end pins to the end).
        const saved = scrollOffsets[activePath];
        if (saved) {
          const vp = view.getViewport();
          const maxX = Math.max(0, view.getLogicalLineInfo().lineWidthColsMax - vp.width);
          const maxY = Math.max(0, view.getTotalVirtualLineCount() - vp.height);
          view.setViewport(
            Math.max(0, Math.min(maxX, saved.x)),
            Math.max(0, Math.min(maxY, saved.y)),
            vp.width,
            vp.height,
            false,
          );
          textarea.requestRender();
        }
        // Restore the tab's cached spans, synchronously, before the next paint. Each
        // addHighlight marks the renderable dirty, so the spans are on screen from the
        // very first frame after the switch instead of waiting out the debounce.
        const cached = highlightCacheRef.current[activePath];
        if (cached && cached.content === content) {
          for (let lineIdx = 0; lineIdx < cached.lines.length; lineIdx++) {
            for (const hl of cached.lines[lineIdx]) {
              textarea.addHighlight(lineIdx, hl);
            }
          }
        }
      }
    }
  }, [activePath, content]);

  // Persist the held tab's scroll offset when the panel unmounts — a view switch
  // tears the textarea down, and without this the offset the user left it at would
  // be lost. The offset is read from the textarea's live viewport, the same source
  // the indicators poll, so it is exactly what is on screen.
  useEffect(() => {
    return () => {
      const path = loadedPathRef.current;
      const textarea = textareaRef.current;
      if (path !== null && textarea) {
        const vp = textarea.editorView.getViewport();
        onScrollOffsetRef.current(path, { x: vp.offsetX, y: vp.offsetY });
      }
    };
  }, []);

  // Release the syntax style when the panel unmounts, after the buffer that reads
  // from it has been torn down.
  useEffect(() => {
    return () => {
      syntaxStyle.destroy();
    };
  }, [syntaxStyle]);

  // ── Track / thumb geometry ────────────────────────────────────────────────
  // The track is the whole 1-cell strip; the thumb is the visible fraction of it.
  // Both axes are painted the same way: a dim track box whose children are per-cell
  // glyphs, one per cell of the track region, each painted from the native
  // `paintSlider` algorithm. Because the glyphs are computed from the scroll sample,
  // no parallel scroll state is kept — every number is read from the textarea on the
  // tick above.
  //
  // A strip is only drawn when its axis can actually scroll: an axis that fits
  // entirely shows no track at all, rather than an empty rail.
  //
  // The tones replicate the native ScrollBox's scrollbar, which the file-tree panel
  // draws: the track is always the flat muted tone — the "empty rail" the thumb
  // slides along, in both states. The thumb takes the accent when focused and
  // collapses to the muted tone when unfocused, so it fades into the rail once the
  // panel loses focus. The arrows keep a bright tone of their own in both states, so
  // the controls never disappear into the rail.
  const trackColor = palette.muted;
  const thumbColor = focused ? palette.accent : palette.muted;
  const arrowColor = focused ? palette.accent : palette.textDim;

  // Whether each axis can actually scroll, i.e. whether its track is drawn at all.
  const canScrollX = scroll.totalCols > scroll.width;
  const canScrollY = scroll.totalLines > scroll.height;

  // ── Per-cell track geometry ─────────────────────────────────────────────────
  // The native library paints its tracks as a grid of virtual units: the track is
  // scaled so S virtual units (S = the content's size, always a multiple of 2)
  // span H real cells, i.e. every cell covers 2 virtual units and every virtual
  // unit is half a cell. The thumb then covers a virtual range [VS, VE) of that
  // space, and the native's paint loop only visits the cells that range spans —
  // the first cell covering VS, the first cell past VE — and each visited cell
  // decides on its own what to paint:
  //   coverage = min(VE, 2·(i+1)) − max(VS, 2·i)
  //   coverage ≥ 2 → solid (█); coverage 1 → half glyph, the top (▀) or bottom
  //   (▄) half for a vertical track, the left (▌) or right (▐) half horizontally.
  // Cells outside the thumb's span are never touched, so they stay as the
  // background fill (a space).
  //
  // This is a line-for-line mirror of the native `sliderThumb` + `paintSlider`:
  //   - track_size = 2·H (H = the track region's cell count),
  //   - size = floor(track_size·V/S) when the content overflows the viewport,
  //   - start = the thumb's leading virtual unit, rounded with the native's
  //     "floor, then compare the fraction to 0.5" rule (ties toward +∞, no
  //     epsilon), and
  //   - each cell picks its glyph from the coverage of the thumb's virtual range.
  // The asymmetry between the axes is the native's, too: a horizontal track has
  // no "coverage > 0" guard on its half glyphs, a vertical one does.
  const trackPaint = (axis: "x" | "y", pos: number, viewSize: number, totalSize: number, h: number): string => {
    if (totalSize <= 0 || h <= 0) return "";
    // The track is scaled so S virtual units span H real cells: every cell covers
    // 2 virtual units, so the whole track is 2·H virtual units wide.
    const trackSize = 2 * h;
    // The scroll range the thumb's leading edge can travel, in content units.
    const range = totalSize - viewSize;
    // The thumb's size in virtual units. When the content fits the viewport there is
    // no range to move along, so the thumb fills the whole track.
    let virtualSize: number;
    if (range <= 0) {
      virtualSize = trackSize;
    } else {
      const viewport = Math.max(1, viewSize);
      const content = range + viewport;
      virtualSize =
        content <= viewport
          ? trackSize
          : Math.max(1, Math.min(Math.floor((trackSize * viewport) / content), trackSize));
    }
    // The thumb's leading virtual unit. The native rounds with "floor, then compare
    // the fraction to 0.5" — ties toward +∞, and no epsilon is added.
    let virtualStart: number;
    if (range <= 0) {
      virtualStart = 0;
    } else {
      const ratio = (pos - 0) / range;
      const offset = ratio * (trackSize - virtualSize);
      const lower = Math.floor(offset);
      virtualStart = offset - lower < 0.5 ? lower : lower + 1;
    }
    const virtualEnd = virtualStart + virtualSize;
    // The native's paint loop only visits the cells the thumb actually spans: its
    // leading edge is the first cell covering the thumb's start, its trailing edge
    // the first cell past the thumb's end. Everything outside that span stays as
    // the background fill — a space — never a half glyph.
    const firstCell = Math.max(0, Math.floor(virtualStart / 2));
    const endCell = Math.min(h, Math.ceil(virtualEnd / 2));
    let out = "";
    for (let i = 0; i < h; i++) {
      if (i < firstCell || i >= endCell) {
        out += " ";
        continue;
      }
      const cellStart = 2 * i;
      const start = Math.max(virtualStart, cellStart);
      const coverage = Math.min(virtualEnd, cellStart + 2) - start;
      if (coverage >= 2) {
        out += "█";
      } else if (axis === "x") {
        // A horizontal track has no "coverage > 0" guard: the half glyph is chosen
        // purely from whether the thumb starts at the cell's leading virtual unit.
        out += start === cellStart ? "▌" : "▐";
      } else if (coverage > 0) {
        out += start === cellStart ? "▀" : "▄";
      } else {
        out += " ";
      }
    }
    return out;
  };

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

  // ── Per-cell track geometry ────────────────────────────────────────────────
  // The track region is a layout output, not a chosen size: the strip stretches to
  // the panel's height, and the arrows are each 1 cell, so the region between them
  // is however many cells the layout leaves. Both tracks are painted cell-for-cell
  // from one read of the scroll sample on the same tick, so the glyphs and the
  // arrows can never drift apart.
  //
  // The vertical track region is the rows between the two arrow cells. Its height is
  // the strip's own height — the textarea's viewport plus the horizontal track's row
  // when that is shown — minus the two arrow rows.
  const verticalTrackHeight = scroll.height - 2 + (canScrollX ? 1 : 0);
  const verticalGlyphs =
    canScrollY && verticalTrackHeight > 0
      ? trackPaint("y", scroll.offsetY, scroll.height, scroll.totalLines, verticalTrackHeight)
      : "";

  // The horizontal track region is the columns between the two arrow cells. Its
  // width is the strip's own width — the textarea's viewport plus the gutter's
  // column, which is the full content column the track spans — minus the two arrow
  // columns. The vertical strip is a sibling column, not a child of the content
  // column, so the cell it takes is already gone from the textarea's viewport and
  // `scroll.width` reads it out: there is nothing left to add back here.
  const horizontalTrackWidth = scroll.width + gutterWidth - 2;
  const horizontalGlyphs =
    canScrollX && horizontalTrackWidth > 0
      ? trackPaint("x", scroll.offsetX, scroll.width, scroll.totalCols, horizontalTrackWidth)
      : "";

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
        view.setViewport(vp.offsetX, next, vp.width, vp.height, false);
        textarea.requestRender();
      }
    } else {
      const lineWidthMax = view.getLogicalLineInfo().lineWidthColsMax;
      const max = Math.max(0, lineWidthMax - vp.width);
      const next = Math.max(0, Math.min(max, vp.offsetX + delta));
      if (next !== vp.offsetX) {
        view.setViewport(next, vp.offsetY, vp.width, vp.height, false);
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
      border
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
      <TabBar
        focused={focused}
        tabs={tabs}
        activePath={activePath}
        onActivate={onActivate}
        onClose={onClose}
      />
      {/*
        When no file is open there is nothing to edit, so the panel drops the
        textarea, the gutter, and the tracks entirely and shows an empty, dimmed
        surface rather than an empty textarea waiting for input. The tab bar above
        still renders, so the editor's frame stays intact.
      */}
      {isEmpty ? (
        <box
          flexDirection="column"
          alignItems="center"
          justifyContent="center"
          flexGrow={1}
          minHeight={0}
        >
          <text fg={palette.muted}>no file open</text>
        </box>
      ) : (
        <>
          {/*
            The content column is the editor's own area: the gutter + text row on
            top, the horizontal track on its bottom edge. The vertical track is a
            sibling of this column, so the two tracks are structurally symmetric —
            each is a sibling of the content, each on its own edge, and neither
            reaches under the other's column.
          */}
          <box flexDirection="row" flexGrow={1} minHeight={0}>
        <box flexDirection="column" flexGrow={1} minHeight={0}>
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
              paddingX={0}
            >
              <independent-scroll-editor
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
          </box>
          {/* Horizontal track: the bottom edge of the content column, drawn only while
            the buffer can actually scroll horizontally. It replicates the native
            ScrollBox's bar: the arrow cells sit on the panel's own surface (the strip's
            box is transparent, exactly as the native bar's arrows sit on the scrollbox's
            transparent surface), and only the track region between them carries the flat
            muted tone. A dim 1-cell row with a bright thumb, bookended by fixed 1-cell
            arrow buttons at its very left and right. The arrows are their own hit
            targets; the per-cell glyphs live between them inside a track-region box that
            owns the mouse handlers, so an arrow can never overlap the thumb. */}
          {canScrollX && (
            <box
              flexDirection="row"
              height={1}
              flexShrink={0}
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
                backgroundColor={trackColor}
                onMouseDown={(e) => onBarMouse("x", e)}
                onMouseUp={(e) => onBarMouse("x", e)}
                onMouseDrag={(e) => onBarMouse("x", e)}
                onMouseDragEnd={(e) => onBarMouse("x", e)}
              >
                {horizontalGlyphs.split("").map((ch, i) => (
                  <text key={i} fg={thumbColor} width={1} flexShrink={0} selectable={false}>
                    {ch}
                  </text>
                ))}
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
        {/* Vertical track: the right edge, drawn only while the buffer can actually
          scroll vertically. It replicates the native ScrollBox's bar: the arrow cells
          sit on the panel's own surface (the strip's box is transparent, exactly as the
          native bar's arrows sit on the scrollbox's transparent surface), and only the
          track region between them carries the flat muted tone. A dim 1-cell column
          with a bright thumb, bookended by fixed 1-cell arrow buttons. The arrows are
          their own hit targets at the very top and bottom of the strip; the per-cell
          glyphs live between them inside a track-region box that owns the mouse
          handlers, so an arrow can never overlap the thumb. */}
        {canScrollY && (
          <box
            flexDirection="column"
            width={1}
            flexShrink={0}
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
              backgroundColor={trackColor}
              onMouseDown={(e) => onBarMouse("y", e)}
              onMouseUp={(e) => onBarMouse("y", e)}
              onMouseDrag={(e) => onBarMouse("y", e)}
              onMouseDragEnd={(e) => onBarMouse("y", e)}
            >
              {verticalGlyphs.split("").map((ch, i) => (
                <text key={i} fg={thumbColor} height={1} flexShrink={0} selectable={false}>
                  {ch}
                </text>
              ))}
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
        </>
      )}
    </box>
  );
}