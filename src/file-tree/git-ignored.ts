import { spawnSync } from "node:child_process";

export function gitIgnoredPaths(root: string, paths: string[]): Set<string> {
  if (paths.length === 0) return new Set();
  const result = spawnSync("git", ["check-ignore", "--stdin"], {
    cwd: root,
    input: paths.join("\n"),
    encoding: "utf8",
  });
  if (result.status !== 0 || typeof result.stdout !== "string") return new Set();
  return new Set(result.stdout.split("\n").filter((line) => line.length > 0));
}
