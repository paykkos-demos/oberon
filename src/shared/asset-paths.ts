import { dirname, join } from "node:path";

function assetPath(embeddedName: string, sourcePath: () => string): string {
  return Bun.isStandaloneExecutable ? join(import.meta.dir, embeddedName) : sourcePath();
}

export const welcomeVideo = assetPath("welcome.mp4", () => join(import.meta.dir, "../../assets/welcome.mp4"));

export const iconsFolder = assetPath("icons", () =>
  join(dirname(Bun.resolveSync("seti-ui/package.json", import.meta.dir)), "icons"),
);
