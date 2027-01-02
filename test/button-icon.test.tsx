import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { ImageRenderable, NativeImage, type Renderable } from "@opentui/core";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { iconPng } from "../src/icons";
import { ButtonIcon, type ButtonIconName } from "../src/icons/ButtonIcon";
import { Modal } from "../src/shared/Modal";
import { BACKDROP_BRIGHTNESS, palette } from "../src/shared/theme";

const NAMES: ButtonIconName[] = ["fetch", "push", "pull"];

const pixels = (image: NativeImage) => Buffer.from(image.raw().data).toString("base64");

describe("The icons on buttons", () => {
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;

  const images = (from: Renderable): ImageRenderable[] =>
    from.getChildren().flatMap((each) => (each instanceof ImageRenderable ? [each] : images(each)));
  const show = async (isCovered: boolean, canShowPictures: boolean, isHot = false) => {
    if (canShowPictures) {
      Object.defineProperty(setup.renderer, "capabilities", { value: { kitty_graphics: true }, configurable: true });
      Object.defineProperty(setup.renderer, "resolution", { value: { width: 400, height: 200 }, configurable: true });
    }
    act(() =>
      root.render(
        <>
          <Modal label="test" isCovered={isCovered} buttons={[]}>
            <ButtonIcon name="push" color={palette.gitModified} background={palette.surfaceFocus} isHot={isHot} />
          </Modal>
          {isCovered && <Modal label="top" buttons={[]} />}
        </>,
      ),
    );
    await setup.flush();
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    setup = await createTestRenderer({ width: 40, height: 10 });
    root = createRoot(setup.renderer);
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
  });

  it("fill the whole height of their picture", async () => {
    for (const name of NAMES) {
      const size = 64;
      const image = await NativeImage.load(iconPng(name, size, { background: "#000000", color: "#ffffff" })!);
      const { data } = image.raw();
      image.dispose();
      const rows = Array.from({ length: size }, (_, y) => data.subarray(y * size * 4, (y + 1) * size * 4).some((value, i) => i % 4 === 0 && value > 128));
      expect([name, rows.indexOf(true) <= 3, rows.lastIndexOf(true) >= size - 4]).toEqual([name, true, true]);
    }
  });

  it("can have their middle at that of the slim scrollbar, in both sizes", async () => {
    const size = 64;
    for (const scale of [0.8, 1]) {
      const image = await NativeImage.load(iconPng("barLeft", size, { background: "#000000", color: "#ffffff", aspect: 0.5, centerY: 0.75, scale })!);
      const { data } = image.raw();
      const width = image.width;
      image.dispose();
      const rows = Array.from({ length: size }, (_, y) => data.subarray(y * width * 4, (y + 1) * width * 4).some((value, i) => i % 4 === 0 && value > 128));
      const [top, bottom] = [rows.indexOf(true), rows.lastIndexOf(true) + 1];
      expect(Math.abs((top + bottom) / 2 - 0.75 * size)).toBeLessThanOrEqual(1);
      expect(top).toBeGreaterThanOrEqual(size / 2);
    }
  });

  it("are pictures of two cells, larger and orange under the pointer, and only dimmed below another modal", async () => {
    await show(false, true);
    const image = images(setup.renderer.root)[0];
    expect([image.width, image.height]).toEqual([2, 1]);
    const options = { background: palette.surfaceFocus, color: palette.gitModified, aspect: 1 };
    const drawn = (scale: number, brightness: number, color = options.color as string) =>
      pixels(NativeImage.decode(iconPng("push", 20, { ...options, color, scale, brightness })!));
    const shown = () => pixels(images(setup.renderer.root)[0].image!);
    expect(shown()).toBe(drawn(0.75, 1));
    await show(false, true, true);
    expect(shown()).toBe(drawn(1, 1, palette.highlight));
    await show(true, true);
    expect(shown()).toBe(drawn(0.75, BACKDROP_BRIGHTNESS));
  });

  it("are smaller for what opens and closes, in both sizes", async () => {
    Object.defineProperty(setup.renderer, "capabilities", { value: { kitty_graphics: true } });
    Object.defineProperty(setup.renderer, "resolution", { value: { width: 400, height: 200 } });
    for (const isHot of [false, true]) {
      act(() => root.render(<ButtonIcon name="open" color={palette.highlight} isHot={isHot} />));
      await setup.flush();
      const png = iconPng("open", 20, { background: palette.panel, color: palette.highlight, aspect: 1, scale: 0.8 * (isHot ? 1 : 0.75), brightness: 1 })!;
      expect(pixels(images(setup.renderer.root)[0].image!)).toBe(pixels(NativeImage.decode(png)));
    }
  });

  it("are characters in a terminal without pictures", async () => {
    await show(false, false);
    expect(images(setup.renderer.root)).toEqual([]);
    expect(setup.captureCharFrame()).toContain("↑");
  });
});
