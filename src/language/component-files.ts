import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { languageId } from "./code-files";
import { generateSvelte } from "./generate-svelte";
import { generateTemplate } from "./generate-template";
import { generateVue } from "./generate-vue";
import type { GeneratedCode } from "./generated-code";
import type { OpenFile } from "./language-server";
import { aliasedPaths } from "./path-aliases";
import { withRunes } from "./rune-modules";

const GENERATORS: Partial<Record<string, (source: string) => GeneratedCode[]>> = {
  ".vue": (source) => [generateVue(source)],
  ".svelte": (source) => [generateSvelte(source)],
  ".astro": (source) => generateTemplate(source, false),
  ".mdx": (source) => generateTemplate(source, true),
};
const IMPORT = /(?:\bfrom|\bimport(?:\s*\()?)\s*(["'])([^"'\n]+\.(?:vue|svelte|astro|mdx))\1/g;

const generatorOf = (path: string) => GENERATORS[extname(path).toLowerCase()];

export const isComponentFile = (path: string) => generatorOf(path) !== undefined;

/** Whether names in this file can have a definition. */
export function hasDefinitions(path: string): boolean {
  return languageId(path) !== undefined || isComponentFile(path);
}

export interface GeneratedFile {
  /** The path for the language server. There is no such file on the disk. */
  path: string;
  origin: string;
  code: GeneratedCode;
}

/** Makes files such as `Box.vue` known to the language server, as the TypeScript in `Box.vue.ts` next to them. */
export class ComponentFiles {
  /** Files that are not open, but that an open one imports. */
  private readonly imported = new Set<string>();
  private readonly generated = new Map<string, { content: string; files: GeneratedFile[] }>();

  constructor(private readonly root: string) {}

  /** The files to send: the open ones, and those they import, with generated code instead of the components. */
  async filesFor(open: OpenFile[]): Promise<OpenFile[]> {
    for (const { path, content } of open) if (hasDefinitions(path)) await this.addImports(path, content);
    const isOpen = new Set(open.map(({ path }) => path));
    const closed = await Promise.all([...this.imported].filter((path) => !isOpen.has(path)).map(readOpenFile));
    const files = [...open, ...closed.filter((file) => file !== null)];
    const components = new Set(files.map(({ path }) => path).filter(generatorOf));
    for (const path of this.generated.keys()) if (!components.has(path)) this.generated.delete(path);
    return files.flatMap((file) => this.generate(file)?.map(({ path, code }) => ({ path, content: code.text })) ?? [withRunes(file)]);
  }

  /** Remembers the components that a file imports. Returns whether there are new ones. */
  async addImports(path: string, content?: string): Promise<boolean> {
    const text = content ?? (await readOpenFile(path))?.content ?? "";
    const folder = dirname(path);
    let isNew = false;
    for (const [, , name] of text.matchAll(IMPORT)) {
      const paths = name.startsWith(".") ? [resolve(folder, name)] : await aliasedPaths(name, folder, this.root);
      const found = paths.find((each) => !this.imported.has(each) && existsSync(each));
      if (!found) continue;
      this.imported.add(found);
      isNew = true;
    }
    return isNew;
  }

  /** Where a place of this file is for the language server, or null if that is no code. */
  toGenerated(path: string, offset: number): { file: GeneratedFile; offset: number } | null {
    for (const file of this.generated.get(path)?.files ?? []) {
      const at = file.code.toGenerated(offset);
      if (at !== null) return { file, offset: at };
    }
    return null;
  }

  /** Like `toGenerated`, but for the caret. */
  caretToGenerated(path: string, caret: number): { file: GeneratedFile; offset: number } | null {
    for (const file of this.generated.get(path)?.files ?? []) {
      const at = file.code.caretToGenerated(caret);
      if (at !== null) return { file, offset: at };
    }
    return null;
  }

  /** The generated file with this path, if there is one. */
  generatedAt(path: string): GeneratedFile | undefined {
    for (const { files } of this.generated.values()) {
      const file = files.find((each) => each.path === path);
      if (file) return file;
    }
    return undefined;
  }

  private generate({ path, content }: OpenFile): GeneratedFile[] | null {
    const generator = generatorOf(path);
    if (!generator) return null;
    const known = this.generated.get(path);
    if (known?.content === content) return known.files;
    // Another file can already have the name, such as `Timer.svelte.ts` next to `Timer.svelte`.
    const needsTsx = /<script[^>]*\slang=["']?[jt]sx/.test(content) || existsSync(`${path}.ts`);
    const ending = needsTsx ? "tsx" : "ts";
    const files = generator(content).map((code, index) => ({
      path: `${path}${index === 0 ? "" : `.script${index}`}.${ending}`,
      origin: path,
      code,
    }));
    this.generated.set(path, { content, files });
    return files;
  }
}

async function readOpenFile(path: string): Promise<OpenFile | null> {
  try {
    return { path, content: await readFile(path, "utf8") };
  } catch {
    return null;
  }
}
