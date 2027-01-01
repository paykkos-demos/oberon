import { findLanguage, findLanguageForFilename } from "ts-syntax-highlighter";

/** Names and file endings that the library does not know, or for which it forgets that the code can hold tags. */
const NAMES: Partial<Record<string, string>> = {
  tsx: "tsx",
  jsx: "jsx",
  xhtml: "html",
  svelte: "svelte",
  astro: "astro",
  mdx: "mdx",
  ...Object.fromEntries(
    ["svg", "xsd", "xsl", "xslt", "plist", "rss", "atom", "xaml", "csproj", "kml", "gpx"].map((name) => [name, "xml"]),
  ),
};

/** The language with this name, or null. */
export function languageNamed(name: string): string | null {
  return NAMES[name.toLowerCase()] ?? findLanguage(name)?.id ?? null;
}

export function languageOfFile(fileName: string): string {
  const ending = fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase();
  return NAMES[ending] ?? findLanguageForFilename(fileName)?.id ?? "text";
}

/** Markdown, also with JSX inside. */
export function isMarkdown(language: string): boolean {
  return language === "mdx" || findLanguage(language)?.id === "markdown";
}

/** How to find the tags of a language: as markup, inside a script, as a template with JSX around its code, or not at all. */
export function tagSyntax(language: string): "markup" | "script" | "template" | null {
  if (language === "svelte") return "markup";
  if (language === "astro" || language === "mdx") return "template";
  if (language === "tsx" || language === "jsx") return "script";
  const id = findLanguage(language)?.id;
  if (id === "html" || id === "xml" || id === "vue") return "markup";
  // In TypeScript without JSX, `<T>` at the start of an expression is a type.
  return id === "javascript" ? "script" : null;
}
