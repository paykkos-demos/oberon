import type { TextChunk } from "@opentui/core";
import { chunkOf, coloredText } from "./colored-text";
import { languageNamed } from "./languages";

const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#-]*)/;
/** Lines that do not continue the one before. `*@param*` starts a tag such as `@param`. */
const BLOCK_START = /^\s*(?:$|#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||\*@)/;
const HEADING_OR_TABLE = /^\s*(?:#{1,6}\s|\|)/;
const TAG = /^\*@/;
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\*(@\w+)\*|\*([^\s*][^*]*)\*|!?\[([^\]]+)\]\([^)]*\)/g;

/** The parts of a line in their colors, without the signs of Markdown. */
function inlineChunks(line: string): TextChunk[] {
  const chunks: TextChunk[] = [];
  let index = 0;
  for (const match of line.matchAll(INLINE)) {
    const [all, code, strong, tag, italic, link] = match;
    chunks.push(chunkOf(line.slice(index, match.index), "default"));
    if (code !== undefined) chunks.push(chunkOf(code, "markup.raw"));
    else if (strong !== undefined) chunks.push(chunkOf(strong.replaceAll("`", ""), "markup.strong"));
    else if (tag !== undefined) chunks.push(chunkOf(tag, "keyword"));
    else if (italic !== undefined) chunks.push(chunkOf(italic, "markup.italic"));
    else chunks.push(chunkOf(link.replaceAll("`", ""), "markup.link"));
    index = match.index + all.length;
  }
  return [...chunks, chunkOf(line.slice(index), "default")];
}

/** A doc comment as the language server sends it, in colors. The lines of a paragraph become a single one, to be wrapped again. */
export function docChunks(markdown: string): TextChunk[] {
  const lines = markdown.split("\n");
  const blocks: TextChunk[][] = [];
  let paragraph: string | null = null;
  let isAfterTag = false;
  let hasGap = false;

  const add = (chunks: TextChunk[]) => {
    if (hasGap && blocks.length > 0) blocks.push([]);
    hasGap = false;
    blocks.push(chunks);
  };
  const endParagraph = () => {
    if (paragraph === null) return;
    const isTag = TAG.test(paragraph);
    // The server puts an empty line between all tags.
    if (isTag && isAfterTag) hasGap = false;
    add(inlineChunks(paragraph));
    isAfterTag = isTag;
    paragraph = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (fence) {
      endParagraph();
      const close = lines.findIndex((each, at) => at > i && each.trim() === fence[1]);
      const end = close === -1 ? lines.length : close;
      add(coloredText(lines.slice(i + 1, end).join("\n"), languageNamed(fence[2]) ?? "text").chunks);
      isAfterTag = false;
      i = end;
    } else if (line.trim() === "") {
      endParagraph();
      hasGap = true;
    } else if (paragraph !== null && !BLOCK_START.test(line) && !HEADING_OR_TABLE.test(paragraph)) paragraph += ` ${line.trim()}`;
    else {
      endParagraph();
      paragraph = line.trimEnd();
    }
  }
  endParagraph();
  return blocks.flatMap((chunks, index) => (index === 0 ? chunks : [chunkOf("\n", "default"), ...chunks]));
}
