/** The name in an opening or closing tag. */
export interface TagName {
  name: string;
  start: number;
  end: number;
  /** The name in the tag that belongs to this one, or null for a tag on its own. */
  partner: TagName | null;
}

export function pairTags(open: TagName, close: TagName): void {
  open.partner = close;
  close.partner = open;
}

/** Whether the tag stands for a component of the program, not for an element of the document. */
export const isComponent = (name: string) => /^[A-Z]|\./.test(name);

/** The end of a quoted value. Without a closing quote, it ends with the line. */
export function endOfQuoted(source: string, index: number): number {
  const close = source.indexOf(source[index], index + 1);
  if (close !== -1) return close + 1;
  const lineEnd = source.indexOf("\n", index);
  return lineEnd === -1 ? source.length : lineEnd;
}

/** Elements of HTML that have no content. */
export const isVoid = (name: string) =>
  /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(name);

/** The start of the closing tag after `index`, or the end of the source. */
export function endOfRaw(source: string, index: number, name: string): number {
  const end = source.slice(index).search(new RegExp(`</${name}(?![\\w-])`, "i"));
  return end === -1 ? source.length : index + end;
}
