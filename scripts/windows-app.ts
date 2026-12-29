import { Data, NtExecutable, NtExecutableResource, Resource } from "resedit";
import { windowsIcons } from "./icon";

export function brandWindowsProgram(program: Uint8Array): Uint8Array {
  const exe = NtExecutable.from(program);
  const resources = NtExecutableResource.from(exe);

  const icons = windowsIcons().map(({ size, png }) => new Data.RawIconItem(Uint8Array.from(png).buffer, size, size, 32));
  for (const group of Resource.IconGroupEntry.fromEntries(resources.entries)) {
    Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icons);
  }

  for (const info of Resource.VersionInfo.fromEntries(resources.entries)) {
    for (const language of info.getAllLanguagesForStringValues()) {
      info.setStringValues(language, { FileDescription: "Oberon", ProductName: "Oberon" });
    }
    info.outputToResourceEntries(resources.entries);
  }

  resources.outputResource(exe);
  return new Uint8Array(exe.generate());
}
