import type { MarkupEvent } from "../highlighting/markup";
import { scanMarkup } from "../highlighting/scan-markup";
import { isComponent, type TagName } from "../highlighting/tags";
import { addScripts, topLevelMatches } from "./code-text";
import { declaredNames } from "./declared-names";
import { GeneratedCode } from "./generated-code";

const HELPERS = `
declare function __store<T>(store: T): T extends { subscribe(run: (value: infer V) => any, ...rest: any[]): any } ? V : any;
declare function __each<T>(items: Iterable<T> | ArrayLike<T> | null | undefined): T[];
type __Stores<T> = {
  [K in keyof T as 0 extends 1 & T[K] ? never : T[K] extends { subscribe(run: any, ...rest: any[]): any } ? \`$\${K & string}\` : never]: T[K]
};
declare function __stores<T>(names: T): __Stores<T>;
type __Svelte = typeof import("svelte");
export default {} as any;
`;
/** A store such as `$count`, and a declaration such as `$: double = count * 2`. */
const DOLLAR = /(?<![\w$.])\$(?:([A-Za-z_][\w$]*)|:\s*([A-Za-z_$][\w$]*)(?=\s*=[^=>]))/g;
/** A name that no script declares is one of these too, which is still being typed. */
const RUNES = /^(?:state|derived|effect|props|bindable|inspect|host)$/;
/** Directives whose name is that of a variable. */
const NAMED_DIRECTIVE = /^(?:use|transition|in|out|animate):([\w$.]+)/;
/** Directives that stand for the variable with their name if they have no value. */
const SHORT_DIRECTIVE = /^(?:bind|class|style):([\w$]+)$/;

class SvelteGenerator {
  private readonly code: GeneratedCode;
  /** The code of the `{#await}` blocks around, for the type of `{:then value}`. */
  private readonly promises: string[] = [];
  /** What the scripts declare, which a store such as `$count` has to be one of. */
  private names = new Set<string>();
  private slotNames: Array<{ start: number; end: number }> = [];

  constructor(private readonly source: string) {
    this.code = new GeneratedCode(source);
  }

  generate(): GeneratedCode {
    const { code } = this;
    const markup = scanMarkup(this.source, "svelte");
    const scripts = markup.embedded.filter(({ element }) => element === "script");
    this.names = declaredNames(scripts.map(({ start, end }) => this.source.slice(start, end)).join("\n"));
    addScripts(code, markup, (start, end) => this.copy(start, end));
    code.add(`{__stores({ ${[...this.names].join(", ")} }).`);
    code.membersAt = code.text.length;
    code.add("__member;\n");
    for (const event of markup.events) this.addEvent(event);
    return code.add("}").add(HELPERS);
  }

  private copy(start: number, end: number): GeneratedCode {
    this.code.copyReplaced(start, end, DOLLAR, ([text, store, declared], at) => {
      const nameEnd = at + text.length;
      if (declared) this.code.add("let ").copy(nameEnd - declared.length, nameEnd);
      else if (RUNES.test(store) || !this.names.has(store)) this.code.copy(at, nameEnd);
      else this.code.add("__store(").copyAs(store, at, nameEnd).add(")");
    });
    return this.code;
  }

  private addEvent(event: MarkupEvent): void {
    if (event.type === "block") this.addBlock(event.word, event.start, event.end);
    else if (event.type === "expression") this.addExpression(event.start, event.end);
    else if (event.type === "attribute") this.addAttribute(event);
    else if (event.type === "children") {
      if (event.tag.partner) this.code.add("{");
      for (const { start, end } of this.slotNames) this.code.add("let ").copy(start, end).add(": any;");
      this.slotNames = [];
    } else {
      if (event.type === "close" && event.tag.partner) this.code.add("}");
      this.addComponent(event.tag);
    }
  }

  private addComponent({ name, start, end }: TagName): void {
    if (isComponent(name)) this.code.copy(start, end).add(";\n");
  }

  private addExpression(start: number, end: number): void {
    if (/^\s*(?:const|let)\s/.test(this.source.slice(start, end))) this.copy(start, end).add(";\n");
    else {
      this.code.add("[");
      this.copy(start, end).add("\n];\n");
    }
  }

  private addAttribute({ start, end, hasValue }: MarkupEvent & { type: "attribute" }): void {
    const text = this.source.slice(start, end);
    const name = (NAMED_DIRECTIVE.exec(text) ?? (hasValue ? null : SHORT_DIRECTIVE.exec(text)))?.[1];
    if (name) {
      const from = start + text.indexOf(":") + 1;
      this.code.copy(from, from + name.length).add(";\n");
    } else if (!hasValue && text.startsWith("let:")) this.slotNames.push({ start: start + 4, end });
  }

  private addBlock(word: string, start: number, end: number): void {
    const { code } = this;
    const text = this.source.slice(start, end);
    switch (word) {
      case "#if":
        code.add("if (");
        this.copy(start, end).add("\n) {");
        return;
      case ":else if":
        code.add("} else if (");
        this.copy(start, end).add("\n) {");
        return;
      case ":else":
        code.add("} {");
        return;
      case "#each":
        return this.addEach(text, start);
      case "#await":
        return this.addAwait(text, start);
      case ":then":
      case ":catch":
        code.add("}");
        return this.addResult(word, start, end);
      case "#snippet":
        code.add("function ").copy(start, end).add("{");
        return;
      case "@const":
        code.add("const ");
        this.copy(start, end).add(";\n");
        return;
      case "/await":
        this.promises.pop();
        code.add("}");
        return;
      default:
        if (word.startsWith("/")) code.add("}");
        else {
          this.addExpression(start, end);
          if (word.startsWith("#")) code.add("{");
        }
    }
  }

  /** `{#each items as item, index (key)}` */
  private addEach(text: string, start: number): void {
    const { code } = this;
    const as = topLevelMatches(text, /(?<=\s)as\s/y).at(-1);
    const patternStart = as === undefined ? (topLevelMatches(text, /,/y)[0] ?? text.length) : as + 2;
    const [patternEnd = text.length] = as === undefined ? [patternStart] : topLevelMatches(text.slice(patternStart), /[,(]/y).map((at) => at + patternStart);
    const index = /^,(\s*)([\w$]+)/.exec(text.slice(patternEnd));
    const keyStart = patternEnd + (index?.[0].length ?? 0);
    code.add("for (const ");
    if (as === undefined) code.add("_");
    else code.copy(start + patternStart, start + patternEnd);
    code.add(" of __each(");
    this.copy(start, start + (as ?? patternStart)).add(")) {");
    if (index) code.add("let ").copy(start + keyStart - index[2].length, start + keyStart).add(" = 0;");
    if (text.slice(keyStart).trim() !== "") this.addExpression(start + keyStart, start + text.length);
  }

  /** `{#await promise}`, `{#await promise then value}` or `{#await promise catch error}` */
  private addAwait(text: string, start: number): void {
    const [at] = topLevelMatches(text, /(?<=\s)(?:then|catch)\b/y);
    const promiseEnd = at ?? text.length;
    this.promises.push(text.slice(0, promiseEnd));
    this.addExpression(start, start + promiseEnd);
    if (at === undefined) this.code.add("{");
    else {
      const word = text.startsWith("then", at) ? ":then" : ":catch";
      this.addResult(word, start + at + word.length - 1, start + text.length);
    }
  }

  private addResult(word: string, start: number, end: number): void {
    this.code.add("{");
    if (this.source.slice(start, end).trim() === "") return;
    this.code.add("const ").copy(start, end);
    this.code.add(word === ":then" ? ` = await (${this.promises.at(-1) ?? "null"});` : ": any = null;");
  }
}

/** The script of a Svelte component, and behind it the code of its template as statements. */
export function generateSvelte(source: string): GeneratedCode {
  return new SvelteGenerator(source).generate();
}
