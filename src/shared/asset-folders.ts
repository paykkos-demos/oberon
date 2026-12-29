import { dirname, join } from "node:path";

function assetFolder(embeddedName: string, sourceFolder: () => string): string {
  return Bun.isStandaloneExecutable ? join(import.meta.dir, embeddedName) : sourceFolder();
}

export const framesFolder = assetFolder("frames", () => join(import.meta.dir, "../../assets/frames"));

export const iconsFolder = assetFolder("icons", () =>
  join(dirname(Bun.resolveSync("seti-ui/package.json", import.meta.dir)), "icons"),
);
