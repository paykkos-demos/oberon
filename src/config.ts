/**
 * The app's config: the single source of truth for the tunable options, the
 * same way `theme.ts` is for colors.
 *
 * ## Exclusion rules
 *
 * `files.exclude` mirrors VSCode's setting of the same name: a map of glob
 * pattern to whether the rule is enabled. A rule's pattern is matched
 * against the entry's path relative to the tree root — the same domain
 * VSCode uses (paths relative to the workspace folder). An entry that
 * matches an enabled rule is hidden from the file tree, and a hidden
 * directory is not traversed, so its whole subtree disappears with it.
 */
import { matchGlob } from "./utils/glob";

/** Exclusion rules: glob pattern -> whether the rule is enabled. */
export type ExcludeRules = Record<string, boolean>;

/**
 * The exclusion rules, mirroring VSCode's `files.exclude` defaults: the
 * version-control folders, at any depth.
 */
const excludeRules: ExcludeRules = {
  "**/.git": true,
  "**/.svn": true,
  "**/.hg": true,
};

/** The config object, read by the stores and views. */
export const config = {
  files: {
    exclude: excludeRules,
  },
};

/**
 * True if the given path — `/`-separated, relative to the tree root — is
 * excluded by the rules. A rule set to `false` is disabled and matches
 * nothing.
 */
export function isExcluded(relPath: string): boolean {
  for (const [pattern, enabled] of Object.entries(config.files.exclude)) {
    if (!enabled) continue;
    if (matchGlob(pattern, relPath)) return true;
  }
  return false;
}