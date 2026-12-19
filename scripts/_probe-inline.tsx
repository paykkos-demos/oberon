import { createTestRenderer } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../src/components/ui-elements/CodeEditorPanel";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const setup = await createTestRenderer({ width: 80, height: 30 });
  const root = createRoot(setup.renderer);
  const lines: string[] = [];
  for (let i = 0; i < 200; i++) {
    lines.push("abcdefghij".repeat(8)); // 80 cols
  }
  const content = lines.join("\n");

  let captured: any = null;
  root.render(
    <CodeEditorPanel
      focused
      content={content}
      filetype="typescript"
      onSelect={() => {}}
    />,
  );
  await sleep(300);

  // grab the textarea via the renderer's scene graph
  const scene = (setup.renderer as any).nativeScene;
  function findTextarea(node: any): any {
    if (!node) return null;
    if (node.constructor?.name === "TextareaRenderable") return node;
    const children = node.childNodes ?? node.children ?? [];
    for (const c of children) {
      const found = findTextarea(c);
      if (found) return found;
    }
    return null;
  }
  const ta = findTextarea(scene.root ?? scene);
  if (!ta) {
    console.log("no textarea found");
    process.exit(1);
  }
  const view = ta.editorView;

  const show = (label: string) => {
    const vp = view.getViewport();
    const cur = view.getCursor();
    console.log(`${label}: vp=(${vp.offsetX},${vp.offsetY}, ${vp.width}x${vp.height}) cursor=(${cur.row},${cur.col})`);
  };

  show("initial");

  view.setViewport(5, 0, 71, 28, true);
  show("after setViewport(x=5)");

  view.setViewport(20, 0, 71, 28, true);
  show("after setViewport(x=20)");

  // what does the native clamping look like at extremes?
  view.setViewport(999, 0, 71, 28, true);
  show("after setViewport(x=999)");

  view.setViewport(-7, 0, 71, 28, true);
  show("after setViewport(x=-7)");

  await setup.renderer.destroy();
  await setup.dispose?.();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
