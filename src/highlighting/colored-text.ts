import { createTextAttributes, parseColor, StyledText, type TextChunk } from "@opentui/core";
import { createHighlighter, type Highlighter } from "ts-syntax-highlighter";
import { syntaxStyles } from "./syntax-styles";
import { tokenStyleName, type TokenStyleName } from "./token-style";
import { tokenizeSource } from "./tokenize";

let highlighter: Highlighter | null = null;
let loading: Promise<void> | null = null;

/** Null until `loadHighlighter` has finished. */
export const loadedHighlighter = () => highlighter;

/** Loads the highlighter that `coloredText` and the code editor need. All callers share one. */
export function loadHighlighter(): Promise<void> {
  loading ??= createHighlighter({ cache: false }).then((loaded) => {
    highlighter = loaded;
  });
  return loading;
}

export function chunkOf(text: string, name: TokenStyleName): TextChunk {
  const { fg, bold, italic, strikethrough } = syntaxStyles[name];
  return {
    __isChunk: true,
    text,
    fg: fg === undefined ? undefined : parseColor(fg),
    attributes: createTextAttributes({ bold, italic, strikethrough }),
  };
}

/** Text that is only shown, in the colors of the code editor. It has no colors until the highlighter is loaded. */
export function coloredText(source: string, language: string): StyledText {
  const lines = source.split("\n");
  const tokens = highlighter ? tokenizeSource(highlighter, source, language) : [];
  const chunks = lines.flatMap((line, index) => {
    const end = index < lines.length - 1 ? "\n" : "";
    const parts = tokens[index]?.tokens ?? [];
    // Never lose text to the colors.
    if (parts.map((token) => token.content).join("") !== line) return [chunkOf(line + end, "default")];
    return [...parts.map((token) => chunkOf(token.content, tokenStyleName(token))), chunkOf(end, "default")];
  });
  return new StyledText(chunks.filter(({ text }) => text !== ""));
}
