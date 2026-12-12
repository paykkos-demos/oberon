import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { App } from "../src/App";

// Renders the App in an in-memory terminal and prints the resulting frame so we
// can verify the panel is centered and not clipped.
async function main() {
  const setup = await createTestRenderer({ width: 80, height: 24 });
  const { renderer, renderOnce, waitForVisualIdle, captureCharFrame, dispose } =
    setup;

  const root = createRoot(renderer);
  root.render(<App onExit={() => {}} />);

  await renderOnce();
  await waitForVisualIdle();

  console.log("=== captured frame (80x24) ===");
  console.log(captureCharFrame());
  console.log("=== end ===");

  await dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
