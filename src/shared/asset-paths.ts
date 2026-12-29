import { dirname, join } from "node:path";

function assetPath(embeddedName: string, sourcePath: () => string): string {
  return Bun.isStandaloneExecutable ? join(import.meta.dir, embeddedName) : sourcePath();
}

const picture = (name: string, folder: string) =>
  assetPath(name, () => join(import.meta.dir, "../../assets", folder, name));

export const starsPicture = picture("stars.png", "welcome");
export const uranusPicture = picture("uranus.png", "welcome");
export const moonPicture = picture("moon.png", "icon");

export const iconsFolder = assetPath("icons", () =>
  join(dirname(Bun.resolveSync("seti-ui/package.json", import.meta.dir)), "icons"),
);
