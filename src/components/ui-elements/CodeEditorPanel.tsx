import { useCallback, useEffect, useRef, useState } from "react";
import { useRenderer, useAnimationTick } from "@opentui/react";
import { SyntaxStyle, type TextareaRenderable, type MouseEvent } from "@opentui/core";
import { createHighlighter, type Highlighter } from "ts-syntax-highlighter";
import { syntaxStyles } from "../../syntax";
import { palette } from "../../theme";
import { tokenStyleId } from "../../token-style";
import type { EditorTab, ScrollOffset } from "../../store/editor";
import { TabBar } from "./TabBar";
import "./IndependentScrollEditor";

const DEBOUNCE_MS = 150;
const SCROLL_POLL_FPS = 30;
const GUTTER_PADDING = 1;

interface ScrollSample {
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  totalCols: number;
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
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
  onContent: (content: string) => void;
  onScrollOffset: (path: string, offset: ScrollOffset) => void;
  onSelect: () => void;
}

export function CodeEditorPanel({ focused, tabs, activePath, scrollOffsets, onActivate, onClose, onContent, onScrollOffset, onSelect }: CodeEditorPanelProps) {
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
  const textareaRef = useRef<TextareaRenderable | null>(null);
  const highlightCacheRef = useRef<Record<string, HighlightCacheEntry>>({});
  const filetypeRef = useRef(filetype);
  filetypeRef.current = filetype;
  const onContentRef = useRef(onContent);
  onContentRef.current = onContent;
  const onScrollOffsetRef = useRef(onScrollOffset);
  onScrollOffsetRef.current = onScrollOffset;
  const loadedPathRef = useRef<string | null>(null);

  const borderColor = focused ? palette.highlight : palette.borderDim;
  const titleColor = focused ? palette.text : palette.textDim;
  const backgroundColor = focused ? palette.surfaceFocus : palette.panel;
  const textColor = focused ? palette.text : palette.textDim;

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

  const barPressRef = useRef<{ axis: "x" | "y"; offset: number; at: number } | null>(null);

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
      }
      textarea.editBuffer.setText(content);
      loadedPathRef.current = activePath;
      if (activePath !== null) {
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
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      syntaxStyle.destroy();
    };
  }, [syntaxStyle]);

  const trackColor = palette.muted;
  const thumbColor = focused ? palette.accent : palette.muted;
  const arrowColor = focused ? palette.accent : palette.textDim;
  const canScrollX = scroll.totalCols > scroll.width;
  const canScrollY = scroll.totalLines > scroll.height;

  const trackPaint = (axis: "x" | "y", pos: number, viewSize: number, totalSize: number, h: number): string => {
    if (totalSize <= 0 || h <= 0) return "";
    const trackSize = 2 * h;
    const range = totalSize - viewSize;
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
        out += start === cellStart ? "▌" : "▐";
      } else if (coverage > 0) {
        out += start === cellStart ? "▀" : "▄";
      } else {
        out += " ";
      }
    }
    return out;
  };

  const gutterDigits = scroll.totalLines > 0 ? Math.floor(Math.log10(scroll.totalLines)) + 1 : 1;
  const gutterWidth = gutterDigits + GUTTER_PADDING * 2;

  const gutterNumbers: string[] = [];
  for (let row = 0; row < scroll.height; row++) {
    const lineNum = scroll.offsetY + row + 1;
    gutterNumbers.push(lineNum <= scroll.totalLines ? lineNum.toString() : "");
  }

  const gutterColor = focused ? palette.textDim : palette.muted;
  const verticalTrackHeight = scroll.height - 2 + (canScrollX ? 1 : 0);
  const verticalGlyphs =
    canScrollY && verticalTrackHeight > 0
      ? trackPaint("y", scroll.offsetY, scroll.height, scroll.totalLines, verticalTrackHeight)
      : "";
  const horizontalTrackWidth = scroll.width + gutterWidth - 2;
  const horizontalGlyphs =
    canScrollX && horizontalTrackWidth > 0
      ? trackPaint("x", scroll.offsetX, scroll.width, scroll.totalCols, horizontalTrackWidth)
      : "";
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
      const thumbStart = total === 0 ? 0 : (offset / total) * length;
      const thumbSize = total === 0 ? 0 : (visible / total) * length;
      if (press && (event.type === "drag" || event.type === "up" || event.type === "drag-end")) {
        if (event.type !== "drag-end" && along !== press.at) {
          press.at = along;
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