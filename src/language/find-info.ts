import { pathToFileURL } from "node:url";
import { isComponentFile } from "./component-files";
import { findDefinition, placeFor, toSource, type TextPosition, type TextRange } from "./find-definition";
import { isKeywordAt } from "./keywords";
import type { OpenFile } from "./language-server";
import { serverFor } from "./shared-server";
import { offsetOf } from "./text-offsets";

/** What is known about a name in the code. */
export interface NameInfo {
  /** Where the name is. */
  range: TextRange;
  /** Its definition or type, as TypeScript. */
  signature: string;
  /** Its doc comment as Markdown, or an empty text. */
  docs: string;
}

interface Hover {
  contents?: { value?: string };
  range?: TextRange;
}

const ANSWER = /^```\w*\n([\s\S]*?)\n```\n?([\s\S]*)$/;
/** In generated code, this usually only means that Oberon does not know the type. */
const UNKNOWN_TYPE = /^(?:(?:const|let|var|\(parameter\)) [\w$]+: any|type [\w$]+ = any)$/;

/** The type and the description of the name at a position. Null without a server, or if there is no name. */
export async function findInfo(root: string, files: OpenFile[], path: string, position: TextPosition): Promise<NameInfo | null> {
  const shared = serverFor(root);
  const content = files.find((file) => file.path === path)?.content;
  if (!shared || content === undefined || isKeywordAt(content, offsetOf(content, position))) return null;
  const { server, components } = shared;
  const sent = await components.filesFor(files);
  const place = placeFor(components, path, content, position);
  if (!place) return null;

  const params = { textDocument: { uri: pathToFileURL(place.path).href }, position: place.position };
  const answer = (await server.request("textDocument/hover", params, sent)) as Hover | null;
  const [, signature, docs] = ANSWER.exec(answer?.contents?.value ?? "") ?? [];
  if (!answer?.range || signature === undefined || signature === "any") return null;
  const file = components.generatedAt(place.path);
  const range = file ? toSource(file, answer.range) : answer.range;
  if (!range || (file && UNKNOWN_TYPE.test(signature))) return null;

  // The generated code of a component has no type that says anything.
  if (/\bany$/.test(signature)) {
    const definition = await findDefinition(root, files, path, position);
    if (definition && isComponentFile(definition.path) && definition.position.line === 0 && definition.position.character === 0) {
      const name = content.slice(offsetOf(content, range.start), offsetOf(content, range.end));
      return { range, signature: `(component) ${name}`, docs: "" };
    }
  }
  return { range, signature, docs: docs.trim() };
}
