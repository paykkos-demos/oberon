import { extname } from "node:path";

const LANGUAGE_IDS: Partial<Record<string, string>> = {
  ".ts": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".tsx": "typescriptreact",
  ".js": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".jsx": "javascriptreact",
};

export function languageId(file: string): string | undefined {
  return LANGUAGE_IDS[extname(file).toLowerCase()];
}
