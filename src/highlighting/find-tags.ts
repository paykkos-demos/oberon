import { tagSyntax } from "./languages";
import { scanMarkup } from "./scan-markup";
import { ScriptScanner } from "./scan-script";
import { TemplateScanner } from "./scan-template";
import type { TagName } from "./tags";

/** The names of all tags in the source, in order. */
export function findTags(source: string, language: string): TagName[] {
  switch (tagSyntax(language)) {
    case "script":
      return new ScriptScanner(source, true).scan().tags;
    case "markup":
      return scanMarkup(source, language).tags;
    case "template":
      return new TemplateScanner(source, language === "mdx").scan().tags;
    case null:
      return [];
  }
}

/**
 * If the range lies in a tag name, that range and the same part of the partner's name, or else null.
 * In `Foo.Bar`, the range can be only `Bar`.
 */
export function rangesInTags(source: string, language: string, start: number, end: number) {
  const tag = findTags(source, language).find((each) => start >= each.start && end <= each.end);
  if (!tag) return null;
  const names = tag.partner ? [tag, tag.partner] : [tag];
  return names.map((name) => ({ start: name.start + start - tag.start, end: name.start + end - tag.start }));
}
