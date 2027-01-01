import { resolve } from "node:path";
import { findCompilerOption } from "./project-config";

/** The files that an import such as `@/Box.vue` can stand for, by the `paths` of the nearest `tsconfig.json` up to `root`. */
export async function aliasedPaths(name: string, folder: string, root: string): Promise<string[]> {
  const aliases = await findCompilerOption(folder, root, ({ paths, baseUrl }, at) =>
    paths ? { folder: baseUrl === undefined ? at : resolve(at, baseUrl), paths } : null,
  );
  return Object.entries(aliases?.paths ?? {}).flatMap(([pattern, targets]) => {
    const [before, after] = pattern.split("*");
    if (after === undefined) return name === pattern ? targets.map((target) => resolve(aliases!.folder, target)) : [];
    if (!name.startsWith(before) || !name.endsWith(after)) return [];
    const rest = name.slice(before.length, name.length - after.length);
    return targets.map((target) => resolve(aliases!.folder, target.replace("*", () => rest)));
  });
}
