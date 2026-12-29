import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { extend, useRenderer, useAnimationTick } from "@opentui/react";
import {
  ScrollBarRenderable,
  SyntaxStyle,
  parseColor,
  type MouseEvent,
  type OptimizedBuffer,
  type SliderRenderable,
} from "@opentui/core";
import { createHighlighter, type Highlighter } from "ts-syntax-highlighter";
import { syntaxStyles } from "../../syntax";
import { palette } from "../../theme";
import { tokenStyleId } from "../../token-style";
import { tokenizeSource } from "../../tokenize";
import type { CaretPosition, EditorTab, ScrollOffset } from "../../store/editor";
import { TabBar } from "./TabBar";
import { isOnThumb, partColor, thumbSpan, type ScrollBarPart } from "./scroll-bar";
import type { IndependentScrollEditor } from "./IndependentScrollEditor";
import "./IndependentScrollEditor";

extend({ "scroll-bar": ScrollBarRenderable });

const DEBOUNCE_MS = 150;
const SCROLL_POLL_FPS = 30;
const GUTTER_PADDING = 1;
const BAR_MARGIN = 1;

interface ScrollSample {
  offsetY: number;
  height: number;
  totalLines: number;
}

interface HighlightCacheEntry {
  content: string;
  lines: Array<Array<{ start: number; end: number; styleId: number }>>;
}

export interface CodeEditorPanelProps {
  focused: boolean;
  tabs: EditorTab[];
  activePath: string | null;
  scrollOffsets: Record<string, ScrollOffset>;
  carets: Record<string, CaretPosition>;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
  onContent: (content: string) => void;
  onScrollOffset: (path: string, offset: ScrollOffset) => void;
  onCaret: (path: string, caret: CaretPosition) => void;
  onSelect: () => void;
}

function syncBar(bar: ScrollBarRenderable | null, scrollSize: number, viewportSize: number, position: number): void {
  if (!bar) return;
  bar.scrollSize = scrollSize;
  bar.viewportSize = viewportSize;
  bar.scrollPosition = position;
  // The slider caps its viewport size to the scroll range it has when the size is
  // set, and never revisits it, so the thumb comes out too small for content under
  // twice the viewport or after a smaller file. Set it against the full size.
  const { slider } = bar;
  if (scrollSize > viewportSize && slider.viewPortSize !== viewportSize) {
    const range = slider.max;
    slider.max = scrollSize;
    slider.viewPortSize = viewportSize;
    slider.max = range;
  }
}

/**
 * Redraw a horizontal slider at half a cell's height, as the lower half block. A
 * cell is about twice as tall as it is wide, so this matches the thickness of the
 * vertical bar. The thumb is placed as the slider places its own, in half columns,
 * then rounded to whole ones: a cell holds two colors, and the surface above the
 * bar already takes one.
 */
function paintSlim(slider: SliderRenderable, buffer: OptimizedBuffer, surface: string): void {
  const { x, y, width, min, max, value, viewPortSize } = slider;
  const span = thumbSpan(width, viewPortSize, max - min, value - min);
  const cells = Math.ceil(span.size / 2);
  const start = Math.min(width - cells, Math.floor(span.start / 2));
  const background = parseColor(surface);
  for (let i = 0; i < width; i++) {
    const inThumb = i >= start && i < start + cells;
    buffer.setCell(x + i, y, "▄", inThumb ? slider.foregroundColor : slider.backgroundColor, background);
  }
}

/** The part of a bar the pointer is on, or null for the bare track. */
function partAt(bar: ScrollBarRenderable, event: MouseEvent): ScrollBarPart | null {
  const { startArrow, endArrow, slider } = bar;
  const isOn = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) =>
    event.x >= x && event.x < x + width && event.y >= y && event.y < y + height;
  if (isOn(startArrow)) return "start";
  if (isOn(endArrow)) return "end";
  if (!isOn(slider)) return null;
  const vertical = bar.orientation === "vertical";
  const length = vertical ? slider.height : slider.width;
  const cell = vertical ? event.y - slider.y : event.x - slider.x;
  const span = thumbSpan(length, slider.viewPortSize, slider.max - slider.min, slider.value - slider.min);
  return isOnThumb(cell, span) ? "thumb" : null;
}

export function CodeEditorPanel({ focused, tabs, activePath, scrollOffsets, carets, onActivate, onClose, onContent, onScrollOffset, onCaret, onSelect }: CodeEditorPanelProps) {
  const renderer = useRenderer();
  const activeTab = tabs.find((t) => t.path === activePath);
  const content = activeTab?.content ?? "";
  const filetype = activeTab?.filetype ?? "text";
  const isEmpty = activePath === null;

  const syntaxStyleRef = useRef<SyntaxStyle | null>(null);
  if (syntaxStyleRef.current === null) {
    syntaxStyleRef.current = SyntaxStyle.fromStyles(syntaxStyles, renderer.nativeScene);
  }
  const syntaxStyle = syntaxStyleRef.current;
  const highlighterRef = useRef<Highlighter | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<IndependentScrollEditor | null>(null);
  const highlightCacheRef = useRef<Record<string, HighlightCacheEntry>>({});
  const filetypeRef = useRef(filetype);
  filetypeRef.current = filetype;
  const onContentRef = useRef(onContent);
  onContentRef.current = onContent;
  const onScrollOffsetRef = useRef(onScrollOffset);
  onScrollOffsetRef.current = onScrollOffset;
  const onCaretRef = useRef(onCaret);
  onCaretRef.current = onCaret;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const loadedPathRef = useRef<string | null>(null);

  const borderColor = focused ? palette.highlight : palette.borderDim;
  const titleColor = focused ? palette.text : palette.textDim;
  const backgroundColor = focused ? palette.surfaceFocus : palette.panel;
  const textColor = focused ? palette.text : palette.textDim;

  const [scroll, setScroll] = useState<ScrollSample>({ offsetY: 0, height: 0, totalLines: 0 });

  const verticalBarRef = useRef<ScrollBarRenderable | null>(null);
  const horizontalBarRef = useRef<ScrollBarRenderable | null>(null);
  // Set while the tick copies the viewport into the bars: they report that as a
  // change too, and only a change the user made may scroll the editor.
  const syncingRef = useRef(false);

  useAnimationTick(SCROLL_POLL_FPS, () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const view = textarea.editorView;
    const vp = view.getViewport();
    const totalLines = view.getTotalVirtualLineCount();
    syncingRef.current = true;
    try {
      syncBar(verticalBarRef.current, totalLines, vp.height, vp.offsetY);
      syncBar(horizontalBarRef.current, view.getLogicalLineInfo().lineWidthColsMax, vp.width, vp.offsetX);
    } finally {
      syncingRef.current = false;
    }
    setScroll({ offsetY: vp.offsetY, height: vp.height, totalLines });
  });

  const scrollVertical = useCallback((position: number) => {
    if (!syncingRef.current) textareaRef.current?.scrollAxisTo("y", position);
  }, []);
  const scrollHorizontal = useCallback((position: number) => {
    if (!syncingRef.current) textareaRef.current?.scrollAxisTo("x", position);
  }, []);

  const resolveStyleId = useCallback((styleName: string): number | null => {
    const style = syntaxStyleRef.current;
    if (!style) return null;
    return style.getStyleId(styleName);
  }, []);

  const repaint = useCallback(() => {
    const textarea = textareaRef.current;
    const highlighter = highlighterRef.current;
    if (!textarea || !highlighter) return;

    const source = textarea.plainText;
    const lines = source.split("\n");

    textarea.clearAllHighlights();

    const painted: HighlightCacheEntry["lines"] = lines.map(() => []);
    for (const tokenLine of tokenizeSource(highlighter, source, filetypeRef.current)) {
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

    const path = loadedPathRef.current;
    if (path !== null) {
      highlightCacheRef.current[path] = { content: source, lines: painted };
    }
  }, [resolveStyleId]);

  const scheduleRepaint = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      repaint();
    }, DEBOUNCE_MS);
  }, [repaint]);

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

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (activePath !== loadedPathRef.current) {
      const view = textarea.editorView;

      const outgoing = loadedPathRef.current;
      if (outgoing !== null) {
        const vp = view.getViewport();
        onScrollOffsetRef.current(outgoing, { x: vp.offsetX, y: vp.offsetY });
        const { row, col } = textarea.logicalCursor;
        onCaretRef.current(outgoing, { row, col });
      }
      textarea.releaseViewport();
      textarea.editBuffer.setText(content);
      loadedPathRef.current = activePath;
      if (activePath !== null) {
        const caret = carets[activePath];
        if (caret) textarea.setCursor(caret.row, caret.col);
        const saved = scrollOffsets[activePath];
        if (saved) textarea.restoreScroll(saved.x, saved.y);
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

  useEffect(() => {
    return () => {
      const path = loadedPathRef.current;
      const textarea = textareaRef.current;
      if (path !== null && textarea) {
        const vp = textarea.editorView.getViewport();
        onScrollOffsetRef.current(path, { x: vp.offsetX, y: vp.offsetY });
        const { row, col } = textarea.logicalCursor;
        onCaretRef.current(path, { row, col });
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      syntaxStyle.destroy();
    };
  }, [syntaxStyle]);

  const [barHover, setBarHover] = useState<{ x: ScrollBarPart | null; y: ScrollBarPart | null }>({ x: null, y: null });
  const draggingRef = useRef(false);

  // The bar stops a press from reaching the panel, so it reports focus itself.
  const barOptions = useMemo(() => {
    const onMouse = (event: MouseEvent) => {
      if (event.type === "down") onSelectRef.current();

      const target = event.currentTarget;
      const bar = [verticalBarRef.current, horizontalBarRef.current].find((each) => each && target?.parent === each);
      if (!bar) return;
      if (event.type === "down") draggingRef.current = event.button === 0 && target === bar.slider;
      if (event.type === "up") draggingRef.current = false;
      // A drag keeps its hold on the thumb wherever the pointer goes.
      const part = draggingRef.current ? "thumb" : event.type === "out" ? null : partAt(bar, event);
      const axis = bar.orientation === "vertical" ? "y" : "x";
      setBarHover((hover) => (hover[axis] === part ? hover : { ...hover, [axis]: part }));
    };
    const foregroundColor = partColor("thumb", null, focused);
    return {
      arrowOptions: { foregroundColor, onMouse },
      trackOptions: {
        backgroundColor: palette.muted,
        foregroundColor,
        onMouse,
      },
    };
  }, [focused]);
  // ▲▼ leave a sliver of their tall cell empty, but ◀▶ fill their narrow one and
  // touch the track, so the horizontal track gets a one-column gap at each end.
  const horizontalTrackOptions = useMemo(
    () => ({
      ...barOptions.trackOptions,
      marginLeft: 1,
      marginRight: 1,
      renderAfter(this: SliderRenderable, buffer: OptimizedBuffer) {
        paintSlim(this, buffer, backgroundColor);
      },
    }),
    [barOptions, backgroundColor],
  );

  // The bars' options color both arrows alike, so a hover is painted part by part.
  useEffect(() => {
    for (const [bar, hovered] of [
      [verticalBarRef.current, barHover.y],
      [horizontalBarRef.current, barHover.x],
    ] as const) {
      if (!bar) continue;
      bar.startArrow.foregroundColor = partColor("start", hovered, focused);
      bar.endArrow.foregroundColor = partColor("end", hovered, focused);
      bar.slider.foregroundColor = partColor("thumb", hovered, focused);
    }
  }, [barHover, focused]);

  const gutterDigits = scroll.totalLines > 0 ? Math.floor(Math.log10(scroll.totalLines)) + 1 : 1;
  const gutterWidth = gutterDigits + GUTTER_PADDING * 2;

  const gutterNumbers: string[] = [];
  for (let row = 0; row < scroll.height; row++) {
    const lineNum = scroll.offsetY + row + 1;
    gutterNumbers.push(lineNum <= scroll.totalLines ? lineNum.toString() : "");
  }

  const gutterColor = focused ? palette.textDim : palette.muted;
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
          <box flexDirection="row" flexGrow={1} minHeight={0}>
        <box flexDirection="column" flexGrow={1} minHeight={0}>
          <box flexDirection="row" flexGrow={1} minHeight={0}>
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
          <scroll-bar
            ref={horizontalBarRef}
            orientation="horizontal"
            showArrows
            height={1}
            marginX={BAR_MARGIN}
            flexShrink={0}
            onChange={scrollHorizontal}
            arrowOptions={barOptions.arrowOptions}
            trackOptions={horizontalTrackOptions}
          />
        </box>
        <scroll-bar
          ref={verticalBarRef}
          orientation="vertical"
          showArrows
          width={1}
          marginY={BAR_MARGIN}
          flexShrink={0}
          onChange={scrollVertical}
          {...barOptions}
        />
        </box>
        </>
      )}
    </box>
  );
}