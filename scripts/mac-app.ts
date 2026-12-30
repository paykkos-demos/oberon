import { join } from "node:path";
import { $ } from "bun";
import { version } from "../package.json";
import { macIcon } from "./icon";

const infoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Oberon</string>
  <key>CFBundleDisplayName</key><string>Oberon</string>
  <key>CFBundleIdentifier</key><string>dev.oberon.app</string>
  <key>CFBundleExecutable</key><string>oberon</string>
  <key>CFBundleIconFile</key><string>oberon.icns</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <key>CFBundleVersion</key><string>${version}</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
</dict>
</plist>
`;

/**
 * The macOS version whose window style WezTerm was made for, as in its own releases. macOS goes by
 * the SDK named in the program. With a new one, it leaves the title bar of WezTerm transparent.
 */
const WINDOW_STYLE = ["macos", "11.0", "12.1"];

export async function finishMacApp(app: string): Promise<void> {
  await Bun.write(join(app, "Contents/Info.plist"), infoPlist);
  await Bun.write(join(app, "Contents/Resources/oberon.icns"), macIcon());
  if (process.platform !== "darwin") {
    console.warn(`${app} is not signed. Only a Mac can sign it.`);
    return;
  }
  const terminal = join(app, "Contents/MacOS/wezterm-gui");
  await $`strip ${terminal}`.quiet();
  await $`vtool -set-build-version ${WINDOW_STYLE} -replace -output ${terminal} ${terminal}`.quiet();
  await $`codesign --force --sign - ${terminal}`.quiet();
  await $`codesign --force --sign - ${app}`.quiet();
}
