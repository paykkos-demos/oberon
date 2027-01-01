import { readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";

interface Config {
  extends?: string | string[];
  references?: Array<{ path?: string }>;
  compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> };
}

interface Aliases {
  folder: string;
  paths: Record<string, string[]>;
}

/** The `paths` of a `tsconfig.json`, or of one that it names. Packages that it extends are not read. */
async function aliasesIn(file: string, seen: Set<string>): Promise<Aliases | null> {
  if (seen.has(file)) return null;
  seen.add(file);
  let config: Config;
  try {
    config = Bun.JSONC.parse(await readFile(file, "utf8")) as Config;
  } catch {
    return null;
  }
  const folder = dirname(file);
  const { paths, baseUrl } = config.compilerOptions ?? {};
  if (paths) return { folder: baseUrl === undefined ? folder : resolve(folder, baseUrl), paths };
  const others = [config.extends ?? [], ...(config.references ?? []).map(({ path }) => path ?? [])].flat();
  for (const other of others) {
    if (!other.startsWith(".")) continue;
    const path = resolve(folder, other);
    const found = (await aliasesIn(path.endsWith(".json") ? path : `${path}.json`, seen)) ?? (await aliasesIn(join(path, "tsconfig.json"), seen));
    if (found) return found;
  }
  return null;
}

async function aliasesFor(folder: string, root: string): Promise<Aliases | null> {
  const seen = new Set<string>();
  for (let at = folder; !relative(root, at).startsWith(".."); at = dirname(at)) {
    for (const name of ["tsconfig.json", "jsconfig.json"]) {
      const found = await aliasesIn(join(at, name), seen);
      if (found) return found;
    }
    if (at === dirname(at)) break;
  }
  return null;
}

/** The files that an import such as `@/Box.vue` can stand for, by the `paths` of the nearest `tsconfig.json` up to `root`. */
export async function aliasedPaths(name: string, folder: string, root: string): Promise<string[]> {
  const aliases = await aliasesFor(folder, root);
  return Object.entries(aliases?.paths ?? {}).flatMap(([pattern, targets]) => {
    const [before, after] = pattern.split("*");
    if (after === undefined) return name === pattern ? targets.map((target) => resolve(aliases!.folder, target)) : [];
    if (!name.startsWith(before) || !name.endsWith(after)) return [];
    const rest = name.slice(before.length, name.length - after.length);
    return targets.map((target) => resolve(aliases!.folder, target.replace("*", () => rest)));
  });
}
