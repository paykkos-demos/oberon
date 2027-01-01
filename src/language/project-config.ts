import { readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";

export interface CompilerOptions {
  baseUrl?: string;
  paths?: Record<string, string[]>;
  jsx?: string;
  jsxImportSource?: string;
}

interface Config {
  extends?: string | string[];
  references?: Array<{ path?: string }>;
  compilerOptions?: CompilerOptions;
}

/** Takes what is needed from the options of a config in `folder`, or returns null to look further. */
type Pick<T> = (options: CompilerOptions, folder: string) => T | null;

/** Looks in a `tsconfig.json`, and in those that it names. Packages that it extends are not read. */
async function findIn<T>(file: string, pick: Pick<T>, seen: Set<string>): Promise<T | null> {
  if (seen.has(file)) return null;
  seen.add(file);
  let config: Config;
  try {
    config = Bun.JSONC.parse(await readFile(file, "utf8")) as Config;
  } catch {
    return null;
  }
  const folder = dirname(file);
  const own = pick(config.compilerOptions ?? {}, folder);
  if (own !== null) return own;
  const others = [config.extends ?? [], ...(config.references ?? []).map(({ path }) => path ?? [])].flat();
  for (const other of others) {
    if (!other.startsWith(".")) continue;
    const path = resolve(folder, other);
    const found = (await findIn(path.endsWith(".json") ? path : `${path}.json`, pick, seen)) ?? (await findIn(join(path, "tsconfig.json"), pick, seen));
    if (found !== null) return found;
  }
  return null;
}

/** Looks in the `tsconfig.json` and `jsconfig.json` files from `folder` up to `root`, the nearest first. */
export async function findCompilerOption<T>(folder: string, root: string, pick: Pick<T>): Promise<T | null> {
  const seen = new Set<string>();
  for (let at = folder; !relative(root, at).startsWith(".."); at = dirname(at)) {
    for (const name of ["tsconfig.json", "jsconfig.json"]) {
      const found = await findIn(join(at, name), pick, seen);
      if (found !== null) return found;
    }
    if (at === dirname(at)) break;
  }
  return null;
}
