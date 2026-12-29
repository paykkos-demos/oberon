import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const FOLDER = join(import.meta.dir, "../assets/icon");
const FULL_SIZE = 1024;
const MAC_SIZES = { ic11: 32, ic12: 64, ic07: 128, ic13: 256, ic08: 256, ic14: 512, ic09: 512, ic10: 1024 };

const WINDOWS_SIZES = [16, 24, 32, 48, 64, 128, 256];
const MAC_AREA = "0 0 1024 1024";
const WITHOUT_MARGIN = "92 92 840 840";

function draw(svg: string, size: number): Uint8Array {
  return new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
}

function dataUrl(png: Uint8Array): string {
  return `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
}

function shrink(png: Uint8Array, size: number): Uint8Array {
  return draw(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><image href="${dataUrl(png)}" width="1" height="1"/></svg>`,
    size,
  );
}

function iconPng(size: number, area: string): Uint8Array {
  const moon = dataUrl(readFileSync(join(FOLDER, "moon.png")));
  const svg = readFileSync(join(FOLDER, "icon.svg"), "utf8").replace("moon.png", moon).replace(MAC_AREA, area);
  let png = draw(svg, FULL_SIZE);
  let current = FULL_SIZE;
  while (current > size) {
    current = Math.max(size, current / 2);
    png = shrink(png, current);
  }
  return png;
}

export function windowsIcons(): { size: number; png: Uint8Array }[] {
  return WINDOWS_SIZES.map((size) => ({ size, png: iconPng(size, WITHOUT_MARGIN) }));
}

export function macIcon(): Uint8Array {
  const parts = Object.entries(MAC_SIZES).map(([type, size]) => {
    const png = iconPng(size, MAC_AREA);
    const header = Buffer.from(`${type}\0\0\0\0`, "latin1");
    header.writeUInt32BE(png.length + header.length, 4);
    return Buffer.concat([header, png]);
  });
  const header = Buffer.from("icns\0\0\0\0", "latin1");
  header.writeUInt32BE(parts.reduce((sum, part) => sum + part.length, header.length), 4);
  return Buffer.concat([header, ...parts]);
}
