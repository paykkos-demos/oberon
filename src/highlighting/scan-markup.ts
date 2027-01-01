import { embeddedLanguage } from "./embedded-language";
import type { Markup } from "./markup";
import { addText } from "./parts";
import { AttributeScanner } from "./scan-attributes";
import { endOfRaw, isComponent, isVoid, pairTags, type TagName } from "./tags";

const COMMENT = /<!--[\s\S]*?(?:-->|$(?![\s\S]))/y;
const CDATA = /<!\[CDATA\[[\s\S]*?(?:\]\]>|$(?![\s\S]))/y;
const TAG_START = /(<\/?|<\?|<!)([A-Za-z_][\w.:-]*)/y;
/** Elements whose content has no tags. */
const RAW = /^(?:script|style|textarea|title)$/i;
const RAW_IN_COMPONENTS = /^(?:script|style)$/;

class MarkupScanner extends AttributeScanner {
  private readonly open: TagName[] = [];

  scan(): this {
    while (this.index < this.source.length) this.readContent();
    return this;
  }

  private readContent(): void {
    const { source, index } = this;
    const special = this.match(COMMENT) ?? this.match(CDATA);
    if (special) return this.add(special[0].startsWith("<!--") ? "comment" : "string", index + special[0].length);
    const tag = this.match(TAG_START);
    if (tag) return this.readTag(tag[1], tag[2]);
    if (this.readExpression()) return;
    let end = index + 1;
    while (end < source.length && source[end] !== "<" && !this.startsExpression(end)) end++;
    addText(this.parts, source, index, end);
    this.index = end;
  }

  /** Skips the content of an element that has no tags inside. */
  private readRaw(name: string, tagText: string): void {
    const end = endOfRaw(this.source, this.index, name);
    const language = embeddedLanguage(name, tagText);
    if (language) this.embedded.push({ start: this.index, end, language, element: name });
    else addText(this.parts, this.source, this.index, end);
    this.index = end;
  }

  private close(tag: TagName): void {
    const keyOf = ({ name }: TagName) => (this.language === "html" ? name.toLowerCase() : name);
    const at = this.open.findLastIndex((each) => keyOf(each) === keyOf(tag));
    if (at === -1) return;
    pairTags(this.open[at], tag);
    // Elements such as `<li>` may have no closing tag.
    this.open.length = at;
  }

  private readTag(start: string, name: string): void {
    const from = this.index;
    this.add("punctuation", from + start.length);
    if (start === "<!" || start === "<?") {
      this.add("keyword", this.index + name.length);
      this.readAttributes();
      return;
    }
    const isInComponentFile = this.isVue || this.isSvelte;
    const tag: TagName = { name, start: this.index, end: this.index + name.length, partner: null };
    this.tags.push(tag);
    this.events.push({ type: start === "</" ? "close" : "open", tag });
    this.add(isInComponentFile && isComponent(name) ? "component" : "tag", tag.end);
    const end = this.readAttributes();
    if (start === "</") return this.close(tag);
    this.events.push({ type: "children", tag });
    if (end === "/>" || (!this.isXml && isVoid(name))) return;
    this.open.push(tag);
    const tagText = this.source.slice(from, this.index);
    // Vue's templates can be in another language, such as Pug.
    const isOtherTemplate = this.isVue && name === "template" && /\slang\s*=\s*["']?(?!html)\w/.test(tagText);
    const isRaw = (isInComponentFile ? RAW_IN_COMPONENTS : RAW).test(name) || isOtherTemplate;
    if (!this.isXml && isRaw && end === ">") this.readRaw(name, tagText);
  }
}

/** Finds the tags of HTML, XML, Vue or Svelte, and the code inside. */
export function scanMarkup(source: string, language: string): Markup {
  return new MarkupScanner(source, language).scan();
}
