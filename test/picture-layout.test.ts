import { describe, expect, it } from "bun:test";
import { layoutPicture, visiblePart, zoomStep } from "../src/pictures/picture-layout";

const cell = { width: 10, height: 20 };
const area = { width: 80, height: 30 };
const center = { centerX: 0.5, centerY: 0.5 };
const layout = (width: number, height: number, zoom: number | null = null, at = center) =>
  layoutPicture({ picture: { width, height }, cell, area, settings: { zoom, ...at } });

describe("The size of a picture", () => {
  it("fits a large picture into the panel without changing its shape", () => {
    expect(layout(4000, 2000)).toMatchObject({ scale: 0.2, full: { width: 80, height: 20 }, shown: { width: 80, height: 20 } });
    expect(layout(1000, 3000)).toMatchObject({ scale: 0.2, full: { width: 20, height: 30 } });
  });

  it("enlarges only small pictures", () => {
    expect(layout(400, 400).scale).toBe(1);
    expect(layout(16, 16)).toMatchObject({ scale: 16, full: { width: 26, height: 13 } });
  });

  it("is never empty or larger than the panel while it fits", () => {
    for (const [width, height] of [[10000, 3], [3, 10000], [1, 1], [801, 599]]) {
      const { full, scroll } = layout(width, height);
      expect(full.width).toBeWithin(1, 81);
      expect(full.height).toBeWithin(1, 31);
      expect(scroll).toEqual({ x: 0, y: 0 });
    }
  });

  it("leaves room for the scrollbars", () => {
    expect(layout(1600, 1200, 1)).toMatchObject({ full: { width: 160, height: 60 }, shown: { width: 79, height: 29 } });
    expect(layout(1600, 400, 1)).toMatchObject({ full: { width: 160, height: 20 }, shown: { width: 80, height: 20 } });
  });

  it("keeps the middle of the picture in place at another size, and stays inside", () => {
    for (const zoom of [1, 2, 5]) {
      const { full, shown, scroll } = layout(1600, 1200, zoom, { centerX: 0.5, centerY: 1 });
      expect(Math.abs((scroll.x + shown.width / 2) / full.width - 0.5)).toBeLessThan(0.01);
      expect(scroll.y).toBe(full.height - shown.height);
    }
  });

  it("finds the visible pixels, also if the image has another size", () => {
    const zoomed = layout(1600, 1200, 1, { centerX: 1, centerY: 0 });
    expect(visiblePart(zoomed, { width: 1600, height: 1200 })).toEqual({ left: 810, top: 0, width: 790, height: 580 });
    expect(visiblePart(zoomed, { width: 800, height: 600 })).toEqual({ left: 405, top: 0, width: 395, height: 290 });
    expect(visiblePart(layout(1, 1, 30), { width: 1, height: 1 })).toEqual({ left: 0, top: 0, width: 1, height: 1 });
  });

  it("zooms in steps, and stops at the ends", () => {
    expect(zoomStep(0.37, 1)).toBe(0.4);
    expect(zoomStep(0.37, -1)).toBe(0.3);
    expect(zoomStep(1, 1)).toBe(1.5);
    expect(zoomStep(30, 1)).toBe(30);
    expect(zoomStep(0.05, -1)).toBe(0.05);
  });
});
