import { embeddedLanguage } from "./embedded-language";
import { addText, type Part } from "./parts";
import { endOfQuoted, isComponent, pairTags, type TagName } from "./tags";

const COMMENT = /<!--[\s\S]*?(?:-->|$(?![\s\S]))/y;
const CDATA = /<!\[CDATA\[[\s\S]*?(?:\]\]>|$(?![\s\S]))/y;
const TAG_START = /(<\/?|<\?|<!)([A-Za-z_][\w.:-]*)/y;
const TAG_END = /[/?]?>/y;
const ATTRIBUTE = /[^\s=<>"']+?(?=[\s=<>"']|[/?]>|$(?![\s\S]))/y;
const UNQUOTED = /[^\s"'<>]+/y;
const EXPRESSION = /\{\{([\s\S]*?)\}\}/y;
const VOID = /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;
/** Elements whose content has no tags. */
const RAW = /^(?:script|style|textarea|title)$/i;

export interface Markup {
  parts: Part[];
  tags: TagName[];
  /** Code in another language, such as that of a `<script>`. */
  embedded: Array<{ start: number; end: number; language: string }>;
}

/** Finds the tags of HTML, XML or Vue. */
export function scanMarkup(source: string, language: string): Markup {
  const parts: Part[] = [];
  const tags: TagName[] = [];
  const embedded: Markup["embedded"] = [];
  const open: TagName[] = [];
  const isXml = language === "xml";
  const isVue = language === "vue";
  const keyOf = (name: string) => (language === "html" ? name.toLowerCase() : name);
  let index = 0;

  const match = (pattern: RegExp) => {
    pattern.lastIndex = index;
    return pattern.exec(source);
  };
  const add = (type: string, end: number) => {
    if (end > index) parts.push({ start: index, end, type });
    index = end;
  };

  /** Reads up to the end of the tag, which it returns. It is empty if the next tag starts before. */
  const readAttributes = (): string => {
    let isValue = false;
    while (index < source.length) {
      const char = source[index];
      const end = match(TAG_END)?.[0];
      if (char === "<") return "";
      if (end) {
        add("punctuation", index + end.length);
        return end;
      }
      if (/\s/.test(char)) {
        index++;
        continue;
      }
      if (char === '"' || char === "'") add("string", endOfQuoted(source, index));
      else if (char === "=") add("operator", index + 1);
      else if (isValue) add("string", index + (match(UNQUOTED)?.[0].length ?? 1));
      else add("attribute", index + (match(ATTRIBUTE)?.[0].length ?? 1));
      isValue = char === "=";
    }
    return "";
  };

  /** Skips the content of an element that has no tags inside. */
  const readRaw = (name: string, tagText: string) => {
    const end = source.slice(index).search(new RegExp(`</${name}(?![\\w-])`, "i"));
    const bodyEnd = end === -1 ? source.length : index + end;
    const inner = embeddedLanguage(name, tagText);
    if (inner) embedded.push({ start: index, end: bodyEnd, language: inner });
    else addText(parts, source, index, bodyEnd);
    index = bodyEnd;
  };

  const close = (tag: TagName) => {
    const at = open.findLastIndex(({ name }) => keyOf(name) === keyOf(tag.name));
    if (at === -1) return;
    pairTags(open[at], tag);
    // Elements such as `<li>` may have no closing tag.
    open.length = at;
  };

  const readTag = (start: string, name: string) => {
    const from = index;
    add("punctuation", index + start.length);
    if (start === "<!" || start === "<?") {
      add("keyword", index + name.length);
      readAttributes();
      return;
    }
    const tag: TagName = { name, start: index, end: index + name.length, partner: null };
    tags.push(tag);
    add(!isXml && isComponent(name) && isVue ? "component" : "tag", tag.end);
    const end = readAttributes();
    if (start === "</") close(tag);
    else if (end !== "/>" && (isXml || !VOID.test(name))) {
      open.push(tag);
      if (!isXml && RAW.test(name) && end === ">") readRaw(name, source.slice(from, index));
    }
  };

  while (index < source.length) {
    const special = match(COMMENT) ?? match(CDATA);
    const tag = special ? null : match(TAG_START);
    const expression = isVue && !special && !tag ? match(EXPRESSION) : null;
    if (special) add(special[0].startsWith("<!--") ? "comment" : "string", index + special[0].length);
    else if (tag) readTag(tag[1], tag[2]);
    else if (expression) {
      add("operator", index + 2);
      embedded.push({ start: index, end: index + expression[1].length, language: "typescript" });
      index += expression[1].length;
      add("operator", index + 2);
    } else {
      let end = index + 1;
      while (end < source.length && source[end] !== "<" && !(isVue && source.startsWith("{{", end))) end++;
      addText(parts, source, index, end);
      index = end;
    }
  }
  return { parts, tags, embedded };
}
