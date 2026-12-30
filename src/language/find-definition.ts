import { fileURLToPath, pathToFileURL } from "node:url";
import { LanguageServer, type OpenFile } from "./language-server";
import { isEnclosingKeyword } from "./keywords";
import { languageServerPath } from "./server-path";

export interface TextPosition {
  line: number;
  character: number;
}

export interface TextRange {
  start: TextPosition;
  end: TextPosition;
}

export interface Definition {
  origin: TextRange;
  path: string;
  position: TextPosition;
}

interface LocationLink {
  originSelectionRange?: TextRange;
  targetUri: string;
  targetSelectionRange: TextRange;
}

let server: LanguageServer | undefined;

function serverFor(root: string): LanguageServer | undefined {
  if (server?.running && server.root === root) return server;
  stopLanguageServer();
  const program = languageServerPath();
  server = program === undefined ? undefined : new LanguageServer(program, root);
  return server;
}

export function stopLanguageServer(): void {
  server?.stop();
  server = undefined;
}

function contains({ start, end }: TextRange, { line, character }: TextPosition): boolean {
  return line === start.line && line === end.line && character >= start.character && character <= end.character;
}

export async function findDefinition(
  root: string,
  files: OpenFile[],
  path: string,
  position: TextPosition,
): Promise<Definition | null> {
  const uri = pathToFileURL(path).href;
  const params = { textDocument: { uri }, position };
  const links = await serverFor(root)?.request("textDocument/definition", params, files);
  if (!Array.isArray(links)) return null;

  const content = files.find((file) => file.path === path)?.content ?? "";
  for (const { originSelectionRange: origin, targetUri, targetSelectionRange: target } of links as LocationLink[]) {
    if (!origin || !targetUri.startsWith("file:")) continue;
    const targetPath = fileURLToPath(targetUri);
    if (targetPath === path && (contains(target, position) || isEnclosingKeyword(content, origin, target))) continue;
    return { origin, path: targetPath, position: target.start };
  }
  return null;
}
