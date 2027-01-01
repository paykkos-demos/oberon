import { addText, type Part } from "./parts";
import { endOfComment, endOfLiteral, startsTag, strayIn } from "./script-syntax";
import { endOfQuoted, isComponent, pairTags, type TagName } from "./tags";

/** Where the scanner is. Each frame lies inside the one before it. */
export type Frame =
  | { mode: "code"; braces: number }
  | { mode: "template"; start: number }
  | { mode: "tag"; tag: TagName; isClosing: boolean }
  | { mode: "children"; tag: TagName | null };

const LOOK_BACK = 40;
const TAG_NAME = /[\w$.:-]*/y;
const ATTRIBUTE = /[^\s=<>{}"'`/]+/y;

/** Finds the template literals and JSX tags of a script, from `index` on. What is between the parts is code. */
export class ScriptScanner {
  /** The type `stray` is a character that the library would take for the start of a string or comment. */
  readonly parts: Part[] = [];
  readonly tags: TagName[] = [];
  readonly regexps: Array<{ start: number; end: number }> = [];
  protected codeEnd: number;
  protected readonly frames: Frame[] = [{ mode: "code", braces: 0 }];

  constructor(protected readonly source: string, private readonly hasTags: boolean, protected index = 0) {
    this.codeEnd = index;
  }

  /** Reads on until fewer than `depth` frames are open, or to the end. */
  scan(depth = 1): this {
    while (this.index < this.source.length && this.frames.length >= depth) {
      const frame = this.frames[this.frames.length - 1];
      if (frame.mode === "code") this.readCode(frame);
      else if (frame.mode === "template") this.readTemplate(frame);
      else if (frame.mode === "tag") this.readTag(frame);
      else this.readChildren();
    }
    return this;
  }

  /** Whether the code is outside of all its braces, templates and tags. */
  get isComplete(): boolean {
    const [base] = this.frames;
    return this.frames.length === 1 && base.mode === "code" && base.braces === 0;
  }

  /** The index of the `}` that ends the code at `index`, or -1. */
  static endOfCode(source: string, index: number): number {
    const scanner = new ScriptScanner(source, false, index);
    scanner.frames.push({ mode: "code", braces: 0 });
    scanner.scan(2);
    return scanner.frames.length === 1 ? scanner.index - 1 : -1;
  }

  protected add(type: string, end: number): void {
    if (end > this.index) this.parts.push({ start: this.index, end, type });
    this.index = end;
  }

  protected match(pattern: RegExp): string {
    pattern.lastIndex = this.index;
    return pattern.exec(this.source)?.[0] ?? "";
  }

  /** Starts the code of a `${` or `{`. */
  protected enterCode(length: number): void {
    this.add("operator", this.index + length);
    this.codeEnd = this.index;
    this.frames.push({ mode: "code", braces: 0 });
  }

  private readCode(frame: Frame & { mode: "code" }): void {
    const { source, index } = this;
    const char = source[index];
    const before = () => source.slice(Math.max(0, this.codeEnd - LOOK_BACK), this.codeEnd);
    const commentEnd = endOfComment(source, index);
    const end = commentEnd === -1 ? endOfLiteral(source, index, before) : commentEnd;
    if (end !== -1) {
      const isRegexp = commentEnd === -1 && char === "/";
      if (isRegexp) this.regexps.push({ start: index, end });
      for (const at of strayIn(source.slice(index, end), isRegexp)) {
        this.parts.push({ start: index + at, end: index + at + 1, type: "stray" });
      }
      this.index = end;
      if (commentEnd === -1) this.codeEnd = end;
      return;
    }
    if (char === "`") {
      this.frames.push({ mode: "template", start: index });
      this.index++;
    } else if (char === "}" && frame.braces === 0 && this.frames.length > 1) {
      this.frames.pop();
      this.add("operator", index + 1);
      const outer = this.frames[this.frames.length - 1];
      if (outer.mode === "template") outer.start = this.index;
    } else if (char === "<" && this.hasTags && startsTag(source, index, before)) {
      this.openTag();
    } else {
      if (char === '"' || char === "'") this.parts.push({ start: index, end: index + 1, type: "stray" });
      if (char === "{") frame.braces++;
      if (char === "}") frame.braces = Math.max(0, frame.braces - 1);
      this.index++;
      if (/\S/.test(char)) this.codeEnd = this.index;
    }
  }

  private readTemplate({ start }: Frame & { mode: "template" }): void {
    const { source } = this;
    let end = this.index;
    while (end < source.length && source[end] !== "`" && !source.startsWith("${", end)) {
      end += source[end] === "\\" ? 2 : 1;
    }
    const isClosed = source[end] === "`";
    this.index = start;
    this.add("template", Math.min(source.length, isClosed ? end + 1 : end));
    if (isClosed) this.leave();
    else if (this.index < source.length) this.enterCode(2);
  }

  /** Ends a template or an element. */
  protected leave(): void {
    this.frames.pop();
    this.codeEnd = this.index;
  }

  protected openTag(): void {
    const isClosing = this.source[this.index + 1] === "/";
    this.add("punctuation", this.index + (isClosing ? 2 : 1));
    const name = this.match(TAG_NAME);
    const tag: TagName = { name, start: this.index, end: this.index + name.length, partner: null };
    if (name !== "") this.tags.push(tag);
    this.add(isComponent(name) ? "component" : "tag", tag.end);
    this.frames.push({ mode: "tag", tag, isClosing });
    if (isClosing || this.source[this.index] !== "<") return;
    // Type arguments, as in `<List<string> items={x}>`, stay code.
    let depth = 0;
    do {
      if (this.source[this.index] === "<") depth++;
      if (this.source[this.index] === ">") depth--;
      this.index++;
    } while (depth > 0 && this.index < this.source.length);
  }

  private readTag({ tag, isClosing }: Frame & { mode: "tag" }): void {
    const { source, index } = this;
    const char = source[index];
    const commentEnd = isClosing ? -1 : endOfComment(source, index);
    if (/\s/.test(char)) this.index++;
    else if (commentEnd !== -1) this.add("comment", commentEnd);
    else if (source.startsWith("/>", index) && !isClosing) {
      this.add("punctuation", index + 2);
      this.leave();
    } else if (char === "<" && /=\s*$/.test(source.slice(Math.max(0, index - LOOK_BACK), index))) this.openTag();
    else if (char === ">" || char === "<" || isClosing) {
      // Anything else than `>` belongs to what follows a tag that is still being typed.
      if (char === ">") this.add("punctuation", index + 1);
      this.frames.pop();
      if (isClosing) this.closeElement(tag);
      else this.openElement(tag);
    } else if (char === "{") this.enterCode(1);
    else if (char === '"' || char === "'") this.add("string", endOfQuoted(source, index));
    else if (char === "`") {
      this.frames.push({ mode: "template", start: index });
      this.index++;
    }
    else if (char === "=") this.add("operator", index + 1);
    else this.add("attribute", index + Math.max(1, this.match(ATTRIBUTE).length));
  }

  /** Called after the `>` of an opening tag. */
  protected openElement(tag: TagName): void {
    this.frames.push({ mode: "children", tag });
  }

  /** Called for a closing tag without an opening one. */
  protected closeUnknown(): void {
    this.leave();
  }

  /** Leaves the element that the tag closes. If a tag between them is missing, that is the nearest one with its name. */
  private closeElement(tag: TagName): void {
    for (let at = this.frames.length - 1; at >= 0; at--) {
      const frame = this.frames[at];
      if (frame.mode !== "children") break;
      if (frame.tag?.name !== tag.name) continue;
      pairTags(frame.tag, tag);
      this.frames.length = at + 1;
      this.leave();
      return;
    }
    this.closeUnknown();
  }

  protected readChildren(): void {
    const { source, index } = this;
    if (source[index] === "{") return this.enterCode(1);
    if (/^<[/>A-Za-z_$]/.test(source.slice(index, index + 2))) return this.openTag();
    let end = index + 1;
    while (end < source.length && source[end] !== "<" && source[end] !== "{") end++;
    addText(this.parts, source, index, end);
    this.index = end;
  }
}
