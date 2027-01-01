import type { Highlighter } from "ts-syntax-highlighter";
import { overlay, toLines, toParts, type Part } from "./parts";
import { MARKDOWN, TemplateScanner } from "./scan-template";
import { embeddedParts, type Tokenize } from "./tokenize-markup";
import { blank, markRegexps } from "./tokenize-script";

/** The opposite of the parts: what is between them. */
function gapsOf(parts: Part[], end: number): Part[] {
  const gaps: Part[] = [];
  let index = 0;
  for (const part of [...parts, { start: end, end }]) {
    if (part.start > index) gaps.push({ start: index, end: part.start, type: "text" });
    index = Math.max(index, part.end);
  }
  return gaps;
}

/** Highlights Astro or MDX. `tokenize` highlights the Markdown, and the styles and scripts inside. */
export function tokenizeTemplate(highlighter: Highlighter, source: string, language: string, tokenize: Tokenize) {
  const { parts, regexps, embedded } = new TemplateScanner(source, language === "mdx").scan();
  const inner = embedded.map(({ start, end }) => ({ start, end, type: "embedded" }));
  const all = [...parts, ...inner].sort((a, b) => a.start - b.start);
  const code = toParts(highlighter.highlightSync(blank(source, all), "typescript").tokens, source);
  const visible = all.filter(({ type }) => type !== "stray");
  const colored = overlay(markRegexps(code, regexps), visible).filter(({ type }) => type !== "embedded" && type !== MARKDOWN);
  const result = [...colored, ...embeddedParts(highlighter, source, embedded, tokenize)].sort((a, b) => a.start - b.start);
  if (language !== "mdx") return toLines(source, result);

  const markdown = parts.filter(({ type }) => type === MARKDOWN);
  const text = blank(source, gapsOf(markdown, source.length));
  return toLines(source, overlay(toParts(tokenize(highlighter, text, "markdown"), text), result));
}
