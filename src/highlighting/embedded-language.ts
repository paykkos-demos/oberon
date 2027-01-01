import { languageNamed } from "./languages";

/** The value of an attribute in the text of a tag. */
function attributeOf(tagText: string, name: string): string {
  return new RegExp(`\\s${name}\\s*=\\s*["']?([^\\s"'>]+)`, "i").exec(tagText)?.[1].toLowerCase() ?? "";
}

/**
 * The language inside a `<script>` or `<style>`, or null if it is only text. `tagText` is the whole opening tag, and
 * `script` the language of scripts that do not name theirs.
 */
export function embeddedLanguage(name: string, tagText: string, script = "javascript"): string | null {
  const lang = attributeOf(tagText, "lang");
  if (/^style$/i.test(name)) return languageNamed(lang) ?? "css";
  if (!/^script$/i.test(name)) return null;
  const type = attributeOf(tagText, "type");
  if (/json|importmap|speculationrules/.test(type)) return "json";
  if (/babel|jsx/.test(type)) return "jsx";
  if (type !== "" && !/module|javascript|ecmascript|typescript/.test(type)) return null;
  return languageNamed(lang) ?? (type.includes("typescript") ? "typescript" : script);
}
