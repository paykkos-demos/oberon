/** A piece of the source in the generated code. Its text can be another one, such as `MyBox` for `my-box`. */
interface Segment {
  start: number;
  end: number;
  sourceStart: number;
  sourceEnd: number;
}

const isExact = ({ start, end, sourceStart, sourceEnd }: Segment) => end - start === sourceEnd - sourceStart;

/** TypeScript that stands for a file the language server does not understand, and where its pieces come from. */
export class GeneratedCode {
  text = "";
  /** Right behind the dot of an expression whose members the template can use by their names, as in Vue. */
  membersAt: number | null = null;
  /** Names of the template that the code declares as if they were such members. They may not exist. */
  guessedNames: readonly string[] = [];
  private readonly segments: Segment[] = [];

  constructor(readonly source: string) {}

  add(text: string): this {
    this.text += text;
    return this;
  }

  copy(start: number, end: number): this {
    return this.copyAs(this.source.slice(start, end), start, end);
  }

  /** Adds a text that stands for a range of the source. */
  copyAs(text: string, start: number, end: number): this {
    if (text !== "") {
      this.segments.push({ start: this.text.length, end: this.text.length + text.length, sourceStart: start, sourceEnd: end });
    }
    return this.add(text);
  }

  /** Copies a range, but puts what `replace` adds for a match of the pattern in its place. */
  copyReplaced(start: number, end: number, pattern: RegExp, replace: (match: RegExpExecArray, at: number) => void): void {
    let from = start;
    for (const match of this.source.slice(start, end).matchAll(pattern)) {
      const at = start + match.index;
      this.copy(from, at);
      replace(match, at);
      from = at + match[0].length;
    }
    this.copy(from, end);
  }

  toGenerated(offset: number): number | null {
    const segment = this.segments.find(({ sourceStart, sourceEnd }) => offset >= sourceStart && offset < sourceEnd);
    if (!segment) return null;
    return segment.start + Math.min(offset - segment.sourceStart, segment.end - segment.start - 1);
  }

  /** The range in the source, or null for code that is only generated. */
  toSource(start: number, end: number): { start: number; end: number } | null {
    const segment = this.segments.find((each) => start >= each.start && start < each.end);
    if (!segment) return null;
    const { sourceStart, sourceEnd } = segment;
    if (!isExact(segment)) return { start: sourceStart, end: sourceEnd };
    const from = sourceStart + start - segment.start;
    return { start: from, end: Math.min(sourceEnd, from + end - start) };
  }

  /** Like `toGenerated`, but for a caret. That is between two characters, so it also belongs to a piece that ends there. */
  caretToGenerated(offset: number): number | null {
    const exact = this.segments.filter(isExact);
    const segment =
      exact.find(({ sourceStart, sourceEnd }) => offset > sourceStart && offset <= sourceEnd) ??
      exact.find(({ sourceStart }) => offset === sourceStart);
    return segment ? segment.start + offset - segment.sourceStart : null;
  }

  caretToSource(offset: number): number | null {
    const segment = this.segments.find((each) => isExact(each) && offset >= each.start && offset <= each.end);
    return segment ? segment.sourceStart + offset - segment.start : null;
  }

  /** Where the first copied piece starts in the source. */
  get sourceStart(): number | null {
    return this.segments[0]?.sourceStart ?? null;
  }
}
