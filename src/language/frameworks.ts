import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { OpenFile } from "./language-server";
import { findCompilerOption } from "./project-config";

type Framework = "react" | "solid" | "svelte" | "vue";

/** The packages that a file of a framework imports. Others, such as `eslint-plugin-vue`, say nothing about the file. */
const CORE: Partial<Record<string, Framework>> = {
  react: "react",
  "react-dom": "react",
  "solid-js": "solid",
  "@solidjs/web": "solid",
  svelte: "svelte",
  vue: "vue",
};
/** Parts of the names of packages that are made for one framework, such as `@tanstack/vue-query`. */
const NAME_PARTS: Partial<Record<string, Framework>> = {
  react: "react",
  solid: "solid",
  solidjs: "solid",
  svelte: "svelte",
  sveltejs: "svelte",
  vue: "vue",
  vueuse: "vue",
  pinia: "vue",
};
const IMPORT = /(?:\bfrom|\bimport(?:\s*\()?)\s*(["'])([^"'\n]+)\1/g;
const JSX_SOURCE = /@jsxImportSource\s+(\S+)/;

/** The package in `vue/server-renderer` or `@solidjs/web/storage`. Null for paths. */
const packageOf = (module: string) => /^(?:@[\w.-]+\/)?\w[\w.-]*/.exec(module)?.[0] ?? null;
const coreOf = (module: string | undefined) => CORE[packageOf(module ?? "") ?? ""];

/** The frameworks that a file is written for. Null if that is open, as in Astro, which can use all of them. */
async function frameworksOf({ path, content }: OpenFile, root: string): Promise<Set<Framework> | null> {
  if (/\.(?:astro|mdx)$/i.test(path)) return null;
  const modules = [...content.matchAll(IMPORT)].map(([, , module]) => module);
  const found = new Set([...modules, JSX_SOURCE.exec(content)?.[1]].map(coreOf).filter((each) => each !== undefined));
  if (/\.svelte(?:\.[jt]s)?$/i.test(path)) found.add("svelte");
  if (/\.vue$/i.test(path)) found.add("vue");
  if (/\.[jt]sx$/i.test(path) && ![...found].some((each) => each !== "svelte")) {
    const source = await findCompilerOption(
      dirname(path),
      root,
      ({ jsx, jsxImportSource }) => jsxImportSource ?? (jsx?.startsWith("react") ? "react" : null),
    );
    const framework = coreOf(source ?? undefined);
    // Without a hint, it could be any framework with JSX.
    if (!framework) return null;
    found.add(framework);
  }
  return found.size > 0 ? found : null;
}

/** Whether the name is a package, and not an alias for a folder of the project, such as `@components/vue`. */
function isInstalled(name: string, folder: string): boolean {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, "node_modules", name))) return true;
    if (at === dirname(at)) return false;
  }
}

/** Tells whether a module is made for another framework than the file, so that its names are not suggested for import. */
export async function foreignModules(file: OpenFile, root: string): Promise<(module: string) => boolean> {
  const own = await frameworksOf(file, root);
  if (!own) return () => false;
  const known = new Map<string, boolean>();
  return (module) => {
    const name = packageOf(module);
    if (name === null) return false;
    let isForeign = known.get(name);
    if (isForeign === undefined) {
      const made = name.split(/[@/.-]/).flatMap((part) => NAME_PARTS[part] ?? []);
      isForeign = made.length > 0 && !made.some((each) => own.has(each)) && isInstalled(name, dirname(file.path));
      known.set(name, isForeign);
    }
    return isForeign;
  };
}
