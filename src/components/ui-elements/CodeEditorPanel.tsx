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
 * decides what a click means. The panel reports a click via `onSelect`.
 */
import { useCallback, useEffect, useRef } from "react";
import { useRenderer } from "@opentui/react";
import { SyntaxStyle, type TextareaRenderable } from "@opentui/core";
import { createHighlighter, type Highlighter } from "ts-syntax-highlighter";
import { syntaxStyles } from "../../syntax";
import { palette } from "../../theme";
import { tokenStyleId } from "../../token-style";
import { ScrollArea } from "./ScrollArea";

/**
 * How long the buffer must stay quiet before it is re-tokenized. Re-painting the
 * whole document on every keystroke would be wasteful; waiting for a short pause
 * means the tokenizer runs once per burst of typing, not once per character.
 */
const DEBOUNCE_MS = 150;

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
      paddingX={1}
      paddingY={0}
      flexGrow={1}
      onMouseUp={onSelect}
    >
      <ScrollArea vertical horizontal>
        <textarea
          ref={textareaRef}
          focused={focused}
          initialValue={content}
          syntaxStyle={syntaxStyle}
          textColor={textColor}
          backgroundColor={backgroundColor}
          flexShrink={1}
          minHeight={0}
        />
      </ScrollArea>
    </box>
  );
}