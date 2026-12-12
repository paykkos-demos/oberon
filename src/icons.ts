/**
 * File-icon pipeline: turn the Seti icon set (the SVGs shipped by the `seti-ui`
 * package — the same icon set VSCode's Seti theme uses) into raster images that
 * OpenTUI's `<image>` renderable can paint with the sixel protocol.
 *
 * The flow for a single icon is:
 *   1. resolve which Seti icon a given file maps to (by extension, then by name),
 *   2. read that icon's SVG from the package,
 *   3. rasterize the SVG to a PNG via `@resvg/resvg-js`,
 *   4. hand the PNG bytes to OpenTUI, which decodes and paints them.
 *
 * Rasterized PNGs are memoized per (icon, size) so a re-render reuses the same
 * bytes instead of re-running the rasterizer.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const require = createRequire(import.meta.url);

/** Absolute path to the `seti-ui` package's `icons/` directory. */
function setiIconsDir(): string {
  const pkgJson = require.resolve("seti-ui/package.json");
  return join(dirname(pkgJson), "icons");
}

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

// Memoized rasterized PNGs, keyed by "<icon>:<size>".
const pngCache = new Map<string, Uint8Array>();

/**
 * Rasterize a Seti icon's SVG to a PNG of the requested width (height follows the
 * SVG's aspect ratio, which for Seti is square). Returns the PNG bytes, or
 * `undefined` if the icon can't be read or rendered.
 */
function iconPng(iconName: string, size: number): Uint8Array | undefined {
  const cacheKey = `${iconName}:${size}`;
  const cached = pngCache.get(cacheKey);
  if (cached) return cached;

  let svg: string;
  try {
    svg = readFileSync(join(setiIconsDir(), `${iconName}.svg`), "utf8");
  } catch {
    return undefined;
  }

  try {
    const png = new Resvg(svg, {
      fitTo: { mode: "width", value: size },
      background: "rgba(0,0,0,0)",
    }).render().asPng();
    const bytes = new Uint8Array(png);
    pngCache.set(cacheKey, bytes);
    return bytes;
  } catch {
    return undefined;
  }
}

/** Resolve the Seti icon name for a file path (by name, then extension). */
function iconNameForFile(filePath: string): string {
  const parts = filePath.split("/");
  const base = parts[parts.length - 1] ?? filePath;
  const ext = extname(base).slice(1).toLowerCase();
  return filenameToIcon[base] ?? extensionToIcon[ext] ?? defaultIcon;
}

/**
 * The icon for a file as PNG bytes, ready to pass to `<image source={...} />`.
 * Returns `undefined` only if the icon set is missing or the SVG fails to render.
 */
export function iconSourceForFile(filePath: string, size = 32): Uint8Array | undefined {
  return iconPng(iconNameForFile(filePath), size);
}

/**
 * The icon for a directory as PNG bytes. Seti ships a single "folder" icon (there
 * is no open/closed variant), so every directory resolves to the same glyph.
 */
export function iconSourceForDirectory(size = 32): Uint8Array | undefined {
  return iconPng("folder", size);
}