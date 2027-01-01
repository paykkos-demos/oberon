import type { Markup, MarkupEvent } from "../highlighting/markup";
import { scanMarkup } from "../highlighting/scan-markup";
import { isComponent, type TagName } from "../highlighting/tags";
import { addScripts } from "./code-text";
import { GeneratedCode } from "./generated-code";

type Attribute = MarkupEvent & { type: "attribute" };

const HELPERS = `
type __Value<T> = T extends import("vue").Ref<infer V> ? V : T;
type __Item<T> = T extends number ? number : T extends Iterable<infer I> ? I : T[keyof T];
declare function __value<T>(value: T): __Value<T>;
declare function __each<T>(items: T): __Item<__Value<T>>[];
declare const __define: typeof import("vue").defineComponent;
`;
const PROPS = /(?:(?:const|let)\s+([\w$]+)\s*=\s*)?(?:withDefaults\s*\(\s*)?\bdefineProps\b/;
const WORD = /[A-Za-z_$][\w$]*/g;
/** What a script declares: a variable, several of them in a pattern, or imports. */
const DECLARATIONS =
  /\b(?:(?:const|let|var|function\*?|class|enum)\s+([\w$]+)|(?:const|let|var)\s*([{[][^=;]*[}\]])\s*=|import\s+([^'"]+?)\s+from\b)/g;
/** A name in front of its member. A ref has to be unwrapped there, which Vue does in templates. */
const OWNER = /(?<![\w$])(?<!(?<!\.\.)\.)([A-Za-z_$][\w$]*)(?=\s*(?:\?\.|\.(?!\.)|\[))/g;
const BUILT_IN_DIRECTIVE = /^v-(?:text|html|show|if|else|else-if|for|on|bind|model|slot|pre|once|memo|cloak)(?![\w-])/;

const RESERVED = new Set(
  (
    "await break case catch class const continue default delete do else false finally for function if in instanceof let " +
    "new null of return super switch this throw true try typeof undefined var void while yield"
  ).split(" "),
);

const camelCase = (name: string) => name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

class VueGenerator {
  private readonly code: GeneratedCode;
  private readonly markup: Markup;
  /** How many blocks the closing tag of an element ends. */
  private readonly blocks = new Map<TagName, number>();
  /** The object with what the template can use besides the names of the script. */
  private instance = "";

  constructor(private readonly source: string) {
    this.code = new GeneratedCode(source);
    this.markup = scanMarkup(source, "vue");
  }

  generate(): GeneratedCode {
    const { code, markup } = this;
    addScripts(code, markup, (start, end) => this.addScript(start, end));
    code.add("{");
    this.addInstanceNames();
    const { events } = markup;
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      if (event.type === "expression") this.addExpression(event.start, event.end);
      else if (event.type === "close") {
        code.add("}".repeat(this.blocks.get(event.tag) ?? 0));
        this.addComponent(event.tag);
      } else if (event.type === "open") {
        const attributes: Attribute[] = [];
        for (let next = events[i + 1]; next?.type === "attribute"; next = events[++i + 1]) attributes.push(next);
        this.addElement(event.tag, attributes);
      }
    }
    code.add("}").add(HELPERS);
    return /\bexport\s+default\b/.test(code.text) ? code : code.add("export default {} as any;\n");
  }

  private addScript(start: number, end: number): void {
    const { code } = this;
    const text = this.source.slice(start, end);
    const options = /\bexport\s+default\s+(?=\{|defineComponent\b)/.exec(text);
    const props = PROPS.exec(text);
    if (options) {
      const from = start + options.index;
      const isPlain = text[options.index + options[0].length] === "{";
      const last = start + text.replace(/[\s;]+$/, "").length;
      code.copy(start, from).add(`const __options = ${isPlain ? "__define(" : ""}`);
      code.copy(from + options[0].length, last).add(`${isPlain ? ")" : ""};\nexport default __options;`);
      this.instance = "({} as InstanceType<typeof __options>)";
    } else if (props && props[1] === undefined && !/[=,(]\s*$/.test(text.slice(0, props.index))) {
      code.copy(start, start + props.index).add("const __props = ").copy(start + props.index, end);
      this.instance = "__props";
    } else {
      code.copy(start, end);
      this.instance ||= props?.[1] ?? "";
    }
  }

  /** Declares the names in the template that no script has, such as props. */
  private addInstanceNames(): void {
    if (this.instance === "") return;
    const scripts = this.markup.embedded.filter(({ element }) => element === "script");
    const isOptions = this.instance !== "__props" && this.instance.startsWith("(");
    const declared = new Set<string>();
    for (const { start, end } of isOptions ? [] : scripts) {
      for (const [, name, pattern, imports] of this.source.slice(start, end).matchAll(DECLARATIONS)) {
        for (const [word] of (name ?? pattern ?? imports).matchAll(WORD)) declared.add(word);
      }
    }
    const used = this.markup.embedded
      .filter(({ element }) => element === undefined)
      .flatMap(({ start, end }) => this.source.slice(start, end).match(WORD) ?? []);
    const names = [...new Set(used)].filter((name) => /^[a-z]/.test(name) && !RESERVED.has(name) && !declared.has(name));
    this.code.add(`const { ${names.join(", ")} } = ${this.instance};\n`);
  }

  private copy(start: number, end: number): GeneratedCode {
    this.code.copyReplaced(start, end, OWNER, ([name], at) => {
      if (RESERVED.has(name)) this.code.copy(at, at + name.length);
      else this.code.add("__value(").copy(at, at + name.length).add(")");
    });
    return this.code;
  }

  private addExpression(start: number, end: number): void {
    this.code.add("[");
    this.copy(start, end).add("\n];\n");
  }

  /** A component can be written as `<MyBox>` or `<my-box>`. */
  private addComponent({ name, start, end }: TagName): void {
    if (isComponent(name)) this.code.copy(start, end).add(";\n");
    else if (name.includes("-")) this.code.copyAs(camelCase(`-${name}`), start, end).add(";\n");
  }

  private addElement(tag: TagName, attributes: Attribute[]): void {
    const { code } = this;
    let blocks = 1;
    code.add("{");
    const nameOf = ({ start, end }: Attribute) => this.source.slice(start, end);
    const loop = attributes.find((attribute) => nameOf(attribute) === "v-for");
    if (loop?.value && this.addLoop(loop.value)) blocks++;
    this.addComponent(tag);
    for (const attribute of attributes) {
      const name = nameOf(attribute);
      const { start, value } = attribute;
      if (attribute === loop || /^(?:#|v-slot)/.test(name)) continue;
      if (value && /^(?:@|v-on:)/.test(name)) {
        code.add("(async ($event: any) => {");
        this.copy(value.start, value.end).add("\n});\n");
      } else if (value && /^(?::|v-)/.test(name)) this.addExpression(value.start, value.end);
      else if (!attribute.hasValue && /^:[\w-]+$/.test(name)) {
        code.copyAs(camelCase(name.slice(1)), start + 1, attribute.end).add(";\n");
      }
      if (name.startsWith("v-") && !BUILT_IN_DIRECTIVE.test(name)) {
        const directive = name.split(/[:.]/)[0];
        code.copyAs(camelCase(directive), start, start + directive.length).add(";\n");
      }
    }
    const slot = attributes.find((attribute) => /^(?:#|v-slot)/.test(nameOf(attribute)))?.value;
    if (slot) code.add("{const ").copy(slot.start, slot.end).add(": any = null;");
    if (tag.partner) {
      this.blocks.set(tag, 0);
      this.blocks.set(tag.partner, blocks + (slot ? 1 : 0));
    } else code.add("}".repeat(blocks + (slot ? 1 : 0)));
  }

  /** `v-for="(item, index) in items"` */
  private addLoop({ start, end }: { start: number; end: number }): boolean {
    const { code } = this;
    const match = /^\s*(\([\s\S]*?\)|\{[\s\S]*?\}|\[[\s\S]*?\]|[\w$]+)\s+(?:in|of)\s/.exec(this.source.slice(start, end));
    if (!match) return false;
    const from = start + match[0].indexOf(match[1]);
    const isList = match[1].startsWith("(");
    const names = isList ? /^\(\s*(\{[\s\S]*\}|\[[\s\S]*\]|[^,)]*)([\s\S]*)\)$/.exec(match[1]) : null;
    const item = names ? names[1] : match[1];
    const itemStart = names ? start + match[0].indexOf(item, match[0].indexOf("(") + 1) : from;
    code.add("for (const ").copy(itemStart, itemStart + item.length).add(" of __each(");
    this.copy(start + match[0].length, end).add(")) {");
    for (const word of names?.[2].matchAll(WORD) ?? []) {
      const at = itemStart + item.length + word.index;
      code.add("let ").copy(at, at + word[0].length).add(": any;");
    }
    return true;
  }
}

/** The scripts of a Vue component, and behind them the code of its template as statements. */
export function generateVue(source: string): GeneratedCode {
  return new VueGenerator(source).generate();
}
