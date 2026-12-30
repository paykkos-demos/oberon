import { matchGlob } from "../shared/glob";

export type ExcludeRules = Record<string, boolean>;

const excludeRules: ExcludeRules = {
  "**/.git": true,
  "**/.svn": true,
  "**/.hg": true,
};

export const config = {
  files: {
    exclude: excludeRules,
  },
};

export function isExcluded(relPath: string): boolean {
  for (const [pattern, enabled] of Object.entries(config.files.exclude)) {
    if (!enabled) continue;
    if (matchGlob(pattern, relPath)) return true;
  }
  return false;
}
