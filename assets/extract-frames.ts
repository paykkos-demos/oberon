#!/usr/bin/env bun
// extract-frames.ts — extract each frame of a video file to PNG.
//
// Usage:
//   bun assets/extract-frames.ts [input-video] [output-dir]
//
// With no arguments it uses the first video file next to this script
// and writes PNGs into <script-dir>/frames.
//
// ffmpeg stamps each frame with the video's colorimetry metadata (the pHYs,
// cICP, cHRM and gAMA chunks). OpenTUI's image decoder only accepts the sRGB
// color space, so a frame that carries any of those chunks is rejected with
// "unsupported image color space". The pass below strips every chunk that is
// not part of the image itself, leaving the decoder to assume sRGB, which it
// accepts. The structural chunks — IHDR, PLTE, tRNS, IDAT and IEND — are the
// only ones kept; everything else is metadata.

import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";

const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".m4v", ".mkv", ".avi", ".webm"]);

/**
 * The PNG chunks that make up the image itself. Everything else ffmpeg writes
 * (pHYs, cICP, cHRM, gAMA, sRGB, iCCP, bKGD, …) is metadata the image decoder
 * does not need — and, in the case of the color-space chunks, one it refuses.
 */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const STRUCTURAL_CHUNKS = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);

/**
 * Rewrite a PNG so it carries only its structural chunks, dropping the
 * colorimetry metadata ffmpeg stamps on it. The chunk bytes (length, type,
 * payload, CRC) are copied verbatim, so no CRC is recomputed.
 */
function stripMetadata(png: Uint8Array): Uint8Array {
  const kept: Uint8Array[] = [Uint8Array.from(PNG_SIGNATURE)];
  let offset = PNG_SIGNATURE.length;
  while (offset + 8 <= png.length) {
    const length =
      (png[offset] << 24) | (png[offset + 1] << 16) | (png[offset + 2] << 8) | png[offset + 3];
    const type = String.fromCharCode(png[offset + 4], png[offset + 5], png[offset + 6], png[offset + 7]);
    const end = offset + 12 + length; // length field + type + payload + CRC
    if (end > png.length) break; // truncated chunk; stop here
    if (STRUCTURAL_CHUNKS.has(type)) kept.push(png.subarray(offset, end));
    offset = end;
  }
  let total = 0;
  for (const chunk of kept) total += chunk.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of kept) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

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

// Strip the colorimetry metadata ffmpeg stamped on each frame, so the frames are
// decoder-clean: OpenTUI's image decoder only accepts the sRGB color space.
let stripped = 0;
for (const name of readdirSync(outputDir)) {
  if (!name.endsWith(".png")) continue;
  const path = join(outputDir, name);
  writeFileSync(path, stripMetadata(readFileSync(path)));
  stripped++;
}

const count = readdirSync(outputDir).filter((name) => name.endsWith(".png")).length;
console.log(`extracted ${count} frames from ${input} -> ${outputDir} (stripped metadata from ${stripped})`);
