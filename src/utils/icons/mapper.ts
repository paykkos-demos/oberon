/**
 * The filename -> icon mapper: resolves which Seti icon (from the `seti-ui`
 * package — the same icon set VSCode's Seti theme uses) a given file or directory
 * path maps to.
 *
 * Resolution is name-first, then extension: a well-known filename (e.g.
 * "package.json" -> "npm") wins over its extension, so files like lockfiles and
 * config files get the icon their ecosystem associates with them.
 */
import { extname } from "node:path";

/**
 * Extension -> Seti icon name. Mirrors the mapping the Seti/Atom file-icons
 * theme uses, so the icon shown for a file matches what VSCode's Seti theme shows.
 * Keys are lowercase extensions without the leading dot.
 */
const extensionToIcon: Record<string, string> = {
  // TypeScript / JavaScript
  ts: "typescript",
  tsx: "react",
  mjs: "javascript",
  cjs: "javascript",
  js: "javascript",
  jsx: "react",
  // Stylesheets
  css: "css",
  scss: "sass",
  less: "less",
  // Data / config
  json: "json",
  yaml: "yml",
  yml: "yml",
  toml: "config",
  xml: "xml",
  csv: "csv",
  // Markup / docs
  md: "markdown",
  mdx: "markdown",
  html: "html",
  htm: "html",
  vue: "vue",
  svelte: "svelte",
  // Languages
  py: "python",
  rb: "ruby",
  go: "go",
  rs: "rust",
  java: "java",
  c: "c",
  h: "c",
  cpp: "cpp",
  hpp: "cpp",
  cs: "c-sharp",
  php: "php",
  swift: "swift",
  kotlin: "kotlin",
  dart: "dart",
  lua: "lua",
  perl: "perl",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  fish: "shell",
  ps1: "powershell",
  sql: "db",
  // Media / binary
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  svg: "svg",
  ico: "image",
  webp: "image",
  mp3: "audio",
  wav: "audio",
  mp4: "video",
  mov: "video",
  pdf: "pdf",
  zip: "zip",
  gz: "zip",
  tar: "zip",
  git: "git",
  lock: "lock",
  log: "info",
  env: "config",
  ini: "config",
  cfg: "config",
  conf: "config",
  // Misc code
  tex: "tex",
  graphql: "graphql",
  proto: "config",
  tf: "terraform",
  hcl: "terraform",
};

/**
 * Filename -> Seti icon name, for well-known files that have no useful extension
 * (or where the name is a stronger signal than the extension). Checked before
 * the extension map.
 */
const filenameToIcon: Record<string, string> = {
  "package.json": "npm",
  "package-lock.json": "npm",
  "yarn.lock": "yarn",
  "bun.lockb": "npm",
  "bun.lock": "npm",
  "tsconfig.json": "tsconfig",
  ".gitignore": "git_ignore",
  ".gitattributes": "git",
  ".editorconfig": "editorconfig",
  "dockerfile": "docker",
  "license": "license",
  "readme": "markdown",
  "readme.md": "markdown",
  "makefile": "makefile",
  "docker-compose.yml": "docker",
};

/** Default icon for files whose type isn't recognized. */
const defaultIcon = "default";

/** Resolve the Seti icon name for a file path (by name, then extension). */
export function iconNameForFile(filePath: string): string {
  const parts = filePath.split("/");
  const base = parts[parts.length - 1] ?? filePath;
  const ext = extname(base).slice(1).toLowerCase();
  return filenameToIcon[base] ?? extensionToIcon[ext] ?? defaultIcon;
}
