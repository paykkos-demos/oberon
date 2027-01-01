import { embeddedLanguage } from "./embedded-language";
import { addText } from "./parts";
import { ScriptScanner, type Frame } from "./scan-script";
import { endOfRaw, isVoid, type TagName } from "./tags";

const FRONTMATTER = /^\s*---[^\n]*\n(?:[\s\S]*?\n)??[ \t]*---[ \t]*(?=\r?\n|$(?![\s\S]))/;
const COMMENT = /<!--[\s\S]*?(?:-->|$(?![\s\S]))/y;
const DOCTYPE = /<!(?=\w)/y;
const DOCTYPE_NAME = /\w+/y;
/** An import or export of MDX, at the start of a line. */
const MODULE_CODE = /(?:import|export)\b(?!\s*:)/y;
/** Code blocks and inline code of Markdown, and escaped characters. Nothing in them is a tag or an expression. */
const MARKDOWN_CODE =
  /(?<=(?:^|\n)[ \t>]*(?:[-*+] +|\d+[.)] +)?)(`{3,}|~{3,})[^\n]*(?:\n(?![ \t>]*\1)[^\n]*)*(?:\n[ \t>]*\1[`~]*)?|(?<!`)(`+)(?!`)[\s\S]*?[^`]\2(?!`)|\\[\s\S]/y;
/** What the Markdown of an MDX file gets as its type, until it is highlighted. */
export const MARKDOWN = "markdown";

export interface EmbeddedCode {
  start: number;
  end: number;
  language: string;
  /** The name of the element around it, if it is in one. */
  element?: string;
}

/** Finds the tags and expressions of a template with JSX: Astro, or MDX with Markdown around them. */
export class TemplateScanner extends ScriptScanner {
  /** Code in another language, such as that of a `<style>`. */
  readonly embedded: EmbeddedCode[] = [];
  /** The code outside of the template: Astro's frontmatter, or the imports and exports of MDX. */
  readonly moduleCode: Array<{ start: number; end: number }> = [];
  protected override readonly frames: Frame[] = [{ mode: "children", tag: null }];

  constructor(source: string, private readonly isMdx: boolean) {
    super(source, true);
    const frontmatter = FRONTMATTER.exec(source)?.[0];
    if (frontmatter === undefined) return;
    const start = frontmatter.indexOf("---") + 3;
    const end = frontmatter.lastIndexOf("---");
    this.index = start - 3;
    this.add("comment", start);
    if (isMdx) this.embedded.push({ start, end, language: "yaml" });
    else this.readModuleCode(end);
    this.index = end;
    this.add("comment", end + 3);
  }

  private readModuleCode(end: number): void {
    const { index: start } = this;
    const code = new ScriptScanner(this.source.slice(0, end), true, start).scan();
    this.parts.push(...code.parts);
    this.tags.push(...code.tags);
    this.regexps.push(...code.regexps);
    this.moduleCode.push({ start, end });
    this.index = end;
  }

  /** An import or export goes on to the first empty line outside of its brackets. */
  private endOfModuleCode(): number {
    const blank = /\n[ \t]*(?=\n|$(?![\s\S]))/g;
    blank.lastIndex = this.index;
    for (let match = blank.exec(this.source); match; match = blank.exec(this.source)) {
      const code = new ScriptScanner(this.source.slice(0, match.index), true, this.index).scan();
      if (code.isComplete) return match.index;
    }
    return this.source.length;
  }

  protected override openElement(tag: TagName): void {
    if (!this.isMdx && (isVoid(tag.name) || tag.name === "")) return;
    super.openElement(tag);
    if (this.isMdx) return;
    const tagText = this.source.slice(tag.start - 1, this.index);
    const isRaw = /\sis:raw\b/.test(tagText);
    if (!isRaw && !/^(?:script|style)$/.test(tag.name)) return;
    const end = endOfRaw(this.source, this.index, tag.name);
    const language = isRaw ? null : embeddedLanguage(tag.name, tagText, "typescript");
    if (language) this.embedded.push({ start: this.index, end, language, element: tag.name });
    else addText(this.parts, this.source, this.index, end);
    this.index = end;
  }

  protected override closeUnknown(): void {
    // In HTML, a closing tag too many changes nothing.
  }

  protected override readChildren(): void {
    const { source, index } = this;
    if (this.isMdx) return this.readMarkdown();
    const comment = this.match(COMMENT);
    if (comment) return this.add("comment", index + comment.length);
    if (this.match(DOCTYPE)) {
      this.add("punctuation", index + 2);
      this.add("keyword", this.index + this.match(DOCTYPE_NAME).length);
      const tag = { name: "", start: this.index, end: this.index, partner: null };
      this.frames.push({ mode: "tag", tag, isClosing: false });
      return;
    }
    // A closing bracket can follow a `<` that starts no tag.
    if (source[index] === "<" && !/[/>A-Za-z_$]/.test(source[index + 1] ?? "")) return this.add("text", index + 1);
    super.readChildren();
  }

  private readMarkdown(): void {
    const { source, index } = this;
    const isLineStart = index === 0 || source[index - 1] === "\n";
    if (isLineStart && this.frames.length === 1 && this.match(MODULE_CODE)) return this.readModuleCode(this.endOfModuleCode());
    if (source[index] === "{") return this.enterCode(1);
    if (/^<[/>A-Za-z_$]/.test(source.slice(index, index + 2)) && !/^<\w+:\/\//.test(source.slice(index, index + 20))) {
      return this.openTag();
    }
    let end = index + (this.match(MARKDOWN_CODE).length || 1);
    // A new line can start with a code block, an import or an export.
    const isText = end === index + 1 && source[index] !== "\n";
    while (isText && end < source.length && !/[<{`~\\\n]/.test(source[end])) end++;
    this.add(MARKDOWN, end);
  }
}
