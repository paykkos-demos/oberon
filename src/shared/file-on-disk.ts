import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const copies = new Map<string, string>();

export function copyToDisk(file: string): string {
  const existing = copies.get(file);
  if (existing !== undefined) return existing;
  const folder = mkdtempSync(join(tmpdir(), "oberon-"));
  process.once("exit", () => rmSync(folder, { recursive: true, force: true }));
  const copy = join(folder, basename(file));
  writeFileSync(copy, readFileSync(file));
  copies.set(file, copy);
  return copy;
}

export function fileOnDisk(file: string): string | undefined {
  if (!Bun.isStandaloneExecutable) return file;
  try {
    return copyToDisk(file);
  } catch {
    return undefined;
  }
}
