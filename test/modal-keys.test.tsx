import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, useState } from "react";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot, useKeyboard } from "@opentui/react";
import { Checkbox } from "../src/shared/Checkbox";
import { Modal } from "../src/shared/Modal";
import type { ModalButtonProps } from "../src/shared/ModalButton";
import { handleModalKey } from "../src/shared/modal-keys";
import { isModalOpen, topModal } from "../src/shared/modal-store";
import { PathList } from "../src/shared/PathList";
import { QUIET_MS } from "../src/shared/quiet-keys";
import { createAppRenderer } from "./utils/app-renderer";

const [ENTER, ESCAPE, TAB, BACK_TAB, SPACE] = ["\r", "\x1b", "\t", "\x1b[Z", " "];
const [DOWN, RIGHT, LEFT] = ["\x1b[B", "\x1b[C", "\x1b[D"];

describe("The keys of a modal", () => {
  let setup: TestRendererSetup;
  let root: ReturnType<typeof createRoot>;
  let pressed: string[];

  const settle = async (ms = 60) => {
    await Bun.sleep(ms);
    await setup.flush();
  };
  const send = async (...keys: string[]) => {
    for (const key of keys) {
      setup.renderer.stdin.emit("data", Buffer.from(key));
      await settle(90);
    }
  };
  const button = (label: string, options: Partial<ModalButtonProps> = {}): ModalButtonProps => ({
    label,
    onActivate: () => pressed.push(label),
    ...options,
  });
  const buttons = (isYesDisabled = false) => [
    button("Yes", { isDefault: true, disabled: isYesDisabled }),
    button("Maybe"),
    button("No", { isCancel: true }),
  ];

  function Keys() {
    useKeyboard((key) => {
      const modal = topModal();
      if (modal) handleModalKey(modal, key);
    });
    return null;
  }
  function Question({ rows }: { rows?: string[] }) {
    const [checked, setChecked] = useState(false);
    return (
      <Modal label="question" buttons={buttons()}>
        <Checkbox label="For all" checked={checked} onChange={setChecked} />
        {rows && <PathList rows={rows} width={10} maxRows={3} />}
      </Modal>
    );
  }
  const show = async (modal: React.ReactNode) => {
    act(() =>
      root.render(
        <>
          <Keys />
          {modal}
        </>,
      ),
    );
    await settle();
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    pressed = [];
    setup = await createAppRenderer({ width: 80, height: 24 });
    root = createRoot(setup.renderer);
  });
  afterEach(() => {
    act(() => root.unmount());
    setup.renderer.destroy();
    expect(isModalOpen()).toBe(false);
  });

  it("presses the preselected button with Enter and Space, and another one with Escape", async () => {
    await show(<Question />);
    await send(ENTER, SPACE, ESCAPE);
    expect(pressed).toEqual(["Yes", "Yes", "No"]);
  });

  it("moves with Tab in a circle, and with arrows up to the ends", async () => {
    await show(<Question />);
    await send(RIGHT, ENTER, RIGHT, RIGHT, ENTER, LEFT, ENTER);
    expect(pressed).toEqual(["Maybe", "No", "Maybe"]);
    await send(TAB, TAB, SPACE);
    expect(setup.captureCharFrame()).toContain("[x] For all");
    await send(BACK_TAB, ENTER);
    expect(pressed.at(-1)).toBe("No");
  });

  it("does nothing while the preselected button is disabled, and never takes another one instead", async () => {
    await show(<Modal label="question" buttons={buttons(true)} />);
    await send(ENTER, SPACE);
    expect(pressed).toEqual([]);
    await show(<Modal label="question" buttons={buttons()} />);
    await send(ENTER);
    expect(pressed).toEqual(["Yes"]);
  });

  it("scrolls a list with Down, which moves the focus without one", async () => {
    await show(<Question rows={Array.from({ length: 9 }, (_, index) => `row ${index}`)} />);
    await send("\x1b[F");
    expect(setup.captureCharFrame()).toContain("row 8");
    await send(ENTER);
    expect(pressed).toEqual(["Yes"]);
    await show(<Question />);
    await send(DOWN, ENTER);
    expect(pressed).toEqual(["Yes", "Maybe"]);
  });

  it("takes no keys from somebody who is typing when it comes up by itself", async () => {
    await show(<Modal label="question" waitsForQuiet buttons={buttons()} />);
    await send(SPACE, "a", SPACE, ENTER, ESCAPE, "b", SPACE, ENTER);
    expect(pressed).toEqual([]);
    await settle(QUIET_MS);
    await send(ENTER);
    expect(pressed).toEqual(["Yes"]);
  });
});
