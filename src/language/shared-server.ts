import { ComponentFiles } from "./component-files";
import { LanguageServer } from "./language-server";
import { languageServerPath } from "./server-path";

let server: LanguageServer | undefined;
let components: ComponentFiles | undefined;

/** The server for the open folder, and the component files it was told about. Starts it if needed. */
export function serverFor(root: string): { server: LanguageServer; components: ComponentFiles } | null {
  if (!server?.running || server.root !== root || !components) {
    stopLanguageServer();
    const program = languageServerPath();
    if (program === undefined) return null;
    server = new LanguageServer(program, root);
    components = new ComponentFiles(root);
  }
  return { server, components };
}

export function stopLanguageServer(): void {
  server?.stop();
  server = undefined;
}
