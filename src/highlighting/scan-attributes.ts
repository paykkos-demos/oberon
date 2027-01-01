import type { Markup } from "./markup";
import { ScriptScanner } from "./scan-script";
import { endOfQuoted } from "./tags";

const TAG_END = /[/?]?>/y;
const ATTRIBUTE = /[^\s=<>"']+?(?=[\s=<>"']|[/?]>|$(?![\s\S]))/y;
const UNQUOTED = /[^\s"'<>]+/y;
/** Attributes of Vue that hold code. */
const VUE_DIRECTIVE = /^(?:[:@#]|v-)/;
const VUE_EXPRESSION = /\{\{([\s\S]*?)\}\}/y;
/** The start of a Svelte block, such as `{#if`, `{:else if` or `{@render`. */
const SVELTE_BLOCK = /\{\s*([#:@/][a-z]+(?:\s+if\b)?)/y;

/** Reads the attributes of tags, and the expressions of Vue and Svelte, which can be in them too. */
export class AttributeScanner implements Markup {
  readonly parts: Markup["parts"] = [];
  readonly tags: Markup["tags"] = [];
  readonly embedded: Markup["embedded"] = [];
  readonly events: Markup["events"] = [];
  protected readonly isXml: boolean;
  protected readonly isVue: boolean;
  protected readonly isSvelte: boolean;
  protected index = 0;

  constructor(protected readonly source: string, protected readonly language: string) {
    this.isXml = language === "xml";
    this.isVue = language === "vue";
    this.isSvelte = language === "svelte";
  }

  protected match(pattern: RegExp): RegExpExecArray | null {
    pattern.lastIndex = this.index;
    return pattern.exec(this.source);
  }

  protected add(type: string, end: number): void {
    if (end > this.index) this.parts.push({ start: this.index, end, type });
    this.index = end;
  }

  private addCode(end: number): void {
    if (end > this.index) this.embedded.push({ start: this.index, end, language: "typescript" });
    this.index = end;
  }

  protected startsExpression(index: number): boolean {
    return this.isVue ? this.source.startsWith("{{", index) : this.isSvelte && this.source[index] === "{";
  }

  /** Reads Vue's `{{ }}` or Svelte's `{ }`, if there is one. While it is still being typed, it ends with the line. */
  protected readExpression(): boolean {
    const { source, index } = this;
    if (!this.startsExpression(index)) return false;
    const vue = this.isVue ? this.match(VUE_EXPRESSION) : null;
    if (this.isVue && !vue) return false;
    const width = this.isVue ? 2 : 1;
    const word = this.isSvelte ? (this.match(SVELTE_BLOCK)?.[1] ?? "") : "";
    const lineEnd = source.indexOf("\n", index);
    let end = vue ? index + 2 + vue[1].length : ScriptScanner.endOfCode(source, index + 1);
    if (end === -1) end = lineEnd === -1 ? source.length : lineEnd;
    this.add("operator", index + width);
    if (word) {
      this.index = source.indexOf(word, this.index);
      this.add("keyword", this.index + word.length);
      this.events.push({ type: "block", word: word.replace(/\s+/, " "), start: this.index, end });
    } else this.events.push({ type: "expression", start: this.index, end });
    this.addCode(end);
    if (source[end] === "}") this.add("operator", end + width);
    return true;
  }

  /** Reads a quoted value. That of a Vue directive is code, and in Svelte it can hold expressions. */
  private readQuoted(name: string): void {
    const { source, index } = this;
    const quote = source[index];
    const attribute = this.events.at(-1);
    if (this.isSvelte) {
      let start = index;
      this.index++;
      while (this.index < source.length && source[this.index] !== quote) {
        if (source[this.index] === "{") {
          const expression = this.index;
          this.index = start;
          this.add("string", expression);
          this.readExpression();
          start = this.index;
        } else this.index++;
      }
      const end = Math.min(source.length, this.index + 1);
      this.index = start;
      return this.add("string", end);
    }
    const end = endOfQuoted(source, index);
    const isClosed = end > index + 1 && source[end - 1] === quote;
    if (attribute?.type === "attribute") attribute.value = { start: index + 1, end: isClosed ? end - 1 : end };
    if (!this.isVue || !isClosed || !(VUE_DIRECTIVE.test(name) || name === "generic")) return this.add("string", end);
    this.add("string", index + 1);
    this.addCode(end - 1);
    this.add("string", end);
  }

  /** Reads up to the end of the tag, which it returns. It is empty if the next tag starts before. */
  protected readAttributes(): string {
    const { source } = this;
    let isValue = false;
    let name = "";
    while (this.index < source.length) {
      const char = source[this.index];
      const end = this.match(TAG_END)?.[0];
      if (char === "<") return "";
      if (end) {
        this.add("punctuation", this.index + end.length);
        return end;
      }
      if (/\s/.test(char)) {
        this.index++;
        continue;
      }
      if (this.isSvelte && this.readExpression()) {
        isValue = false;
        continue;
      }
      if (char === '"' || char === "'") this.readQuoted(name);
      else if (char === "=") {
        const attribute = this.events.at(-1);
        if (attribute?.type === "attribute") attribute.hasValue = true;
        this.add("operator", this.index + 1);
      } else if (isValue) this.add("string", this.index + (this.match(UNQUOTED)?.[0].length ?? 1));
      else {
        name = this.match(ATTRIBUTE)?.[0] ?? char;
        this.events.push({ type: "attribute", start: this.index, end: this.index + name.length, hasValue: false, value: null });
        this.add("attribute", this.index + name.length);
      }
      isValue = char === "=";
    }
    return "";
  }
}
