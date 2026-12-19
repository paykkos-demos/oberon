#!/usr/bin/env bun
// extract-frames.ts — extract each frame of a video file to PNG.
//
// Usage:
//   bun assets/extract-frames.ts [input-video] [output-dir]
//
// With no arguments it uses the first video file next to this script
// and writes PNGs into <script-dir>/frames.

import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";

const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".m4v", ".mkv", ".avi", ".webm"]);

function die(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const [inputArg, outputArg] = process.argv.slice(2);

let input: string;
let outputDir: string;

if (inputArg && outputArg) {
  input = resolve(inputArg);
  outputDir = resolve(outputArg);
} else if (!inputArg && !outputArg) {
  const firstVideo = readdirSync(scriptDir).find((name) =>
    VIDEO_EXTENSIONS.has(name.slice(name.lastIndexOf(".")).toLowerCase()),
  );
  if (!firstVideo) die(`no video file found next to ${scriptDir}; pass one as an argument`);
  input = join(scriptDir, firstVideo);
  outputDir = join(scriptDir, "frames");
} else {
  die("usage: extract-frames.ts [input-video] [output-dir]");
}

mkdirSync(outputDir, { recursive: true });

// -fps_mode passthrough: write every input frame, no duplicates, no drops.
const result = spawnSync(
  ffmpeg,
  ["-hide_banner", "-loglevel", "error", "-i", input, "-fps_mode", "passthrough", join(outputDir, "frame_%05d.png")],
  { stdio: "inherit" },
);
if (result.status !== 0) die(`ffmpeg exited with code ${result.status ?? "signal"}`);

const count = readdirSync(outputDir).filter((name) => name.endsWith(".png")).length;
console.log(`extracted ${count} frames from ${input} -> ${outputDir}`);
