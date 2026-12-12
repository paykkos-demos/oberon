import {
  createTestRenderer,
  createMockKeys,
  createMockMouse,
} from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/App";

/**
 * Drives the app with synthetic input and captures the resulting frames so we can
 * verify both views and the navigation between them.
 */
async function main() {
  const setup = await createTestRenderer({ width: 80, height: 24 });
  const { renderer, renderOnce, waitForVisualIdle, captureCharFrame, dispose } =
    setup;
  const keys = createMockKeys(renderer);
  const mouse = createMockMouse(renderer);

  const root = createRoot(renderer);
  root.render(<App onExit={() => {}} />);

  await renderOnce();
  await waitForVisualIdle();

  console.log("=== 1. welcome view (initial) ===");
  console.log(captureCharFrame());

  // Hover the mouse over the Continue button (button is centered, ~row 14).
  await mouse.moveTo(40, 14);
  await waitForVisualIdle();
  console.log("=== 2. welcome view (mouse hovering the button) ===");
  console.log(captureCharFrame());

  // Click the button with the mouse; this must activate it and navigate.
  await mouse.click(40, 14);
  await waitForVisualIdle();
  console.log("=== 3. code-tree view (after mouse click on Continue) ===");
  console.log(captureCharFrame());

  await dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});