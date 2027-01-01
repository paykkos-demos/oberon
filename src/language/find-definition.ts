import { fileURLToPath, pathToFileURL } from "node:url";
import { LanguageServer, type OpenFile } from "./language-server";
import { ComponentFiles, isComponentFile, type GeneratedFile } from "./component-files";
import { isEnclosingKeyword } from "./keywords";
import { languageServerPath } from "./server-path";
import { offsetOf, positionOf } from "./text-offsets";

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

/** A place in a file as the language server knows it. */
interface Place {
  path: string;
  position: TextPosition;
}

interface LocationLink {
  originSelectionRange?: TextRange;
  targetUri: string;
  targetSelectionRange: TextRange;
}

/** Generated code can lead to other generated code, and a package's index to components that were not read yet. */
const MAX_QUESTIONS = 5;

let server: LanguageServer | undefined;
let components: ComponentFiles | undefined;

function serverFor(root: string): LanguageServer | undefined {
  if (server?.running && server.root === root) return server;
  stopLanguageServer();
  const program = languageServerPath();
  server = program === undefined ? undefined : new LanguageServer(program, root);
  components = new ComponentFiles(root);
  return server;
}

export function stopLanguageServer(): void {
  server?.stop();
  server = undefined;
}

function contains({ start, end }: TextRange, { line, character }: TextPosition): boolean {
  return line === start.line && line === end.line && character >= start.character && character <= end.character;
}

/** The range in the file that the user sees, or null if the code is only generated. */
function toSource(file: GeneratedFile, { start, end }: TextRange): TextRange | null {
  const { text, source } = file.code;
  const range = file.code.toSource(offsetOf(text, start), offsetOf(text, end));
  return range && { start: positionOf(source, range.start), end: positionOf(source, range.end) };
}

export async function findDefinition(
  root: string,
  files: OpenFile[],
  path: string,
  position: TextPosition,
): Promise<Definition | null> {
  const running = serverFor(root);
  const known = components;
  if (!running || !known) return null;
  const content = files.find((file) => file.path === path)?.content ?? "";
  let firstOrigin: TextRange | null = null;
  /** The place in generated code that the last answer led to. */
  let next: Place | null = null;

  for (let question = 0; question < MAX_QUESTIONS; question++) {
    const sent = await known.filesFor(files);
    const place = next ?? placeFor(known, path, content, position);
    if (!place) return null;
    const links = await ask(running, place, sent);

    next = null;
    let found: Definition | null = null;
    for (const link of links) {
      if (!link.originSelectionRange || !link.targetUri.startsWith("file:")) continue;
      const from = known.generatedAt(place.path);
      const origin: TextRange | null = firstOrigin ?? (from ? toSource(from, link.originSelectionRange) : link.originSelectionRange);
      if (!origin) continue;
      const linkPath = fileURLToPath(link.targetUri);
      const generated = known.generatedAt(linkPath);
      const target = generated ? toSource(generated, link.targetSelectionRange) : link.targetSelectionRange;
      const targetPath = generated?.origin ?? linkPath;
      if (!target && targetPath === path) {
        firstOrigin = origin;
        next ??= { path: linkPath, position: link.targetSelectionRange.start };
        continue;
      }
      if (target && targetPath === path && (contains(target, position) || isEnclosingKeyword(content, origin, target))) continue;
      // Without a place in the component, it is the component itself.
      found = { origin, path: targetPath, position: target?.start ?? { line: 0, character: 0 } };
      break;
    }
    if (found) {
      const contentOf = (each: string) => files.find((file) => file.path === each)?.content;
      let hasNew = await known.addImports(found.path, contentOf(found.path));
      // An import leads to itself if its file exports a component that the server does not know yet.
      const importedName = found.path === path ? importedNameAt(content, offsetOf(content, found.position)) : null;
      const importPlace = importedName === null ? null : placeFor(known, path, content, positionOf(content, importedName));
      for (const { targetUri } of importPlace ? await ask(running, importPlace, sent) : []) {
        if (!targetUri.startsWith("file:")) continue;
        const target = fileURLToPath(targetUri);
        if (!known.generatedAt(target)) hasNew = (await known.addImports(target, contentOf(target))) || hasNew;
      }
      if (!hasNew) return found;
    }
    if (!found && !next) return null;
  }
  return null;
}

async function ask(running: LanguageServer, place: Place, files: OpenFile[]): Promise<LocationLink[]> {
  const params = { textDocument: { uri: pathToFileURL(place.path).href }, position: place.position };
  const links = await running.request("textDocument/definition", params, files);
  return Array.isArray(links) ? (links as LocationLink[]) : [];
}

/** Where the file name starts in the import around this place, or null outside of imports. */
function importedNameAt(content: string, offset: number): number | null {
  for (const match of content.matchAll(/\bimport\b[^;'"]*?\bfrom\s*["']/g)) {
    const end = match.index + match[0].length;
    if (offset >= match.index && offset < end) return end;
  }
  return null;
}

function placeFor(known: ComponentFiles, path: string, content: string, position: TextPosition): Place | null {
  if (!isComponentFile(path)) return { path, position };
  const place = known.toGenerated(path, offsetOf(content, position));
  return place && { path: place.file.path, position: positionOf(place.file.code.text, place.offset) };
}
