#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import ffmpeg from "ffmpeg-static";
import { palette } from "../src/shared/theme";

const [input] = process.argv.slice(2);
if (!input || !ffmpeg) {
  console.error("usage: bun assets/prepare-video.ts <video>");
  process.exit(1);
}

const raisedBlack = (["r", "g", "b"] as const).map((channel, i) => {
  const black = parseInt(palette.background.slice(1 + i * 2, 3 + i * 2), 16);
  return `${channel}='${black}+val*${255 - black}/255'`;
});

const filters = [
  "format=gbrp",
  `lutrgb=${raisedBlack.join(":")}`,
  "scale=out_color_matrix=bt709:out_range=tv",
  "format=yuv444p",
];

const { status } = spawnSync(
  ffmpeg,
  [
    ...["-y", "-hide_banner", "-loglevel", "error", "-i", input, "-an"],
    ...["-vf", filters.join(",")],
    ...["-c:v", "libx264", "-preset", "veryslow", "-crf", "16"],
    ...["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"],
    ...["-movflags", "+faststart", join(import.meta.dir, "welcome.mp4")],
  ],
  { stdio: "inherit" },
);
process.exit(status ?? 1);
