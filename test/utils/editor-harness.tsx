/**
 * Headless test harness for the code editor panel.
 *
 * Mounts `CodeEditorPanel` in a real (headless) OpenTUI renderer — the same
 * test renderer the library itself uses to drive its widgets — and drives it
 * the way a user would: typing, clicking, and scrolling through the mock input
 * devices, and reading back the frame the panel draws, as text or as colored
 * spans.
 *
 * The panel polls the textarea's viewport on a shared animation tick
 * (`SCROLL_POLL_FPS = 30`), and the first tick lands up to one period after
 * mount, so every interaction here waits two full tick periods plus slack
 * before reading the frame back. That way the frame read is the frame the
 * panel has settled on, and no poll tick can fire between the read and the
 * next change.
 */
import { act } from "react";
import { createTestRenderer, type TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import { CodeEditorPanel } from "../../src/editor/CodeEditorPanel";
import type { CodeEditorPanelProps } from "../../src/editor/editor-panel-props";
import type { ScrollOffset } from "../../src/editor/editor-store";
import type { CaretPosition } from "../../src/shared/undo-history";
import type { TextPosition } from "../../src/language/find-definition";
import type { Fold } from "../../src/highlighting/find-folds";
import type { EditorTab } from "../../src/editor/editor-tab";

/**
 * The panel's scroll poll runs on a 30 fps animation tick. Waiting two periods
 * plus slack guarantees at least two ticks have fired and the scheduler has
 * drained, so the frame read back is the frame the panel has settled on.
 */
const TICK_PERIOD_MS = 1000 / 30;
const SETTLE_MS = 2 * TICK_PERIOD_MS + 40;

/** Modifier keys held during a mouse action. */
export interface Modifiers {
  ctrl?: boolean;
  shift?: boolean;
}

/** Every callback the panel reports, recorded as it fires. */
export interface RecordedEditorCalls {
  /** Paths passed to `onActivate`, in order. */
  onActivate: string[];
  /** Paths passed to `onKeep`, in order. */
  onKeep: string[];
  /** Paths passed to `onClose`, in order. */
  onClose: string[];
  /** Contents passed to `onContent`, one entry per write-back, in order. */
  onContent: string[];
  /** Offsets passed to `onScrollOffset`, in order. */
  onScrollOffset: Array<{ path: string; offset: ScrollOffset }>;
  /** Carets passed to `onCaret`, in order. */
  onCaret: Array<{ path: string; caret: CaretPosition }>;
  /** Folded blocks passed to `onFolds`, in order. The harness hands them back to the panel, like the store. */
  onFolds: Array<{ path: string; folds: readonly Fold[] }>;
  /** URLs passed to `onOpenLink`, in order. */
  onOpenLink: string[];
  /** Files and positions passed to `onOpenDefinition`, in order. */
  onOpenDefinition: Array<{ path: string; position: TextPosition }>;
  /** How many times `onSelect` fired. */
  onSelect: number;
}

export interface MountEditorOptions {
  /** The open tabs, as the parent's store would hand them. */
  tabs?: EditorTab[];
  /** The path of the tab the editor shows, or null for the empty state. */
  activePath?: string | null;
  /** Whether the panel holds focus. */
  focused?: boolean;
  /** Each tab's saved scroll position, keyed by path. */
  scrollOffsets?: Record<string, ScrollOffset>;
  /** Stands in for the language server. */
  findDefinition?: CodeEditorPanelProps["findDefinition"];
  /** Stands in for the suggestions of the language server. */
  findSuggestions?: CodeEditorPanelProps["findSuggestions"];
  /** Stands in for what the language server knows about a name. */
  findInfo?: CodeEditorPanelProps["findInfo"];
  /** The terminal's width, in cells. */
  width?: number;
  /** The terminal's height, in rows. */
  height?: number;
}

/**
 * A mounted panel, plus the devices to drive it and the frame it draws.
 */
export interface EditorHarness {
  /** The plain-text frame currently on screen. */
  frame(): string;
  /** The frame with per-cell color and attribute spans. */
  spans(): import("@opentui/core").CapturedFrame;
  /** Re-render with patched props, and wait for the frame to settle. */
  setProps(patch: Partial<CodeEditorPanelProps>): Promise<void>;
  /** Type text into the panel, as a user would, and wait for the frame. */
  type(text: string): Promise<void>;
  /** Click a terminal cell, and wait for the frame to settle. */
  click(x: number, y: number, modifiers?: Modifiers): Promise<void>;
  /** Scroll the wheel at a terminal cell. */
  scroll(x: number, y: number, direction: "up" | "down" | "left" | "right", modifiers?: Modifiers): Promise<void>;
  /** Move the pointer to a terminal cell, with no button held. */
  hover(x: number, y: number, modifiers?: Modifiers): Promise<void>;
  /** Paste text into the panel. */
  paste(text: string): Promise<void>;
  /** Hand the renderer the bytes a terminal would send. */
  sendKeys(bytes: string): Promise<void>;
  /** Press the left button at a terminal cell and hold it. */
  press(x: number, y: number, modifiers?: Modifiers): Promise<void>;
  /** Move the pointer to a terminal cell with the left button held. */
  dragTo(x: number, y: number, modifiers?: Modifiers): Promise<void>;
  /** Release the left button at a terminal cell. */
  release(x: number, y: number, modifiers?: Modifiers): Promise<void>;
  /** Resize the terminal. */
  resize(width: number, height: number): Promise<void>;
  /** Send no input until the next frames are drawn. */
  wait(): Promise<void>;
  /** Press the down arrow key, with or without Shift. */
  arrowDown(shift?: boolean): Promise<void>;
  /** Whether the terminal's caret is showing. */
  caretVisible(): boolean;
  /** The callbacks the panel has reported so far. */
  calls(): RecordedEditorCalls;
  /** Unmount the panel and destroy the renderer. */
  unmount(): Promise<void>;
}

/**
 * Wait for the panel's frame to settle: long enough for the scroll poll's
 * animation ticks to fire, then drained, so the next read sees the frame the
 * panel has settled on.
 */
async function settle(setup: TestRendererSetup): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  await setup.flush();
}

/**
 * Mount the code editor panel in a headless renderer, with the given tabs,
 * active path, and focus state, and wait for its first frame.
 */
export async function mountEditor(options: MountEditorOptions = {}): Promise<EditorHarness> {
  const {
    tabs = [],
    activePath = null,
    focused = true,
    scrollOffsets = {},
    width = 80,
    height = 24,
  } = options;

  const setup = await createTestRenderer({ width, height, kittyKeyboard: true });
  const root = createRoot(setup.renderer);

  const recorded: RecordedEditorCalls = {
    onActivate: [],
    onKeep: [],
    onClose: [],
    onContent: [],
    onScrollOffset: [],
    onCaret: [],
    onFolds: [],
    onOpenLink: [],
    onOpenDefinition: [],
    onSelect: 0,
  };

  let props: CodeEditorPanelProps = {
    width,
    focused,
    tabs,
    activePath,
    peekPath: null,
    changeOf: () => undefined,
    scrollOffsets,
    carets: {},
    folds: {},
    onFolds: (path, folds) => {
      recorded.onFolds.push({ path, folds });
      props = { ...props, folds: { ...props.folds, [path]: folds } };
      queueMicrotask(render);
    },
    onPicture: () => {},
    onKeep: (path) => {
      recorded.onKeep.push(path);
    },
    onActivate: (path) => {
      recorded.onActivate.push(path);
    },
    onClose: (path) => {
      recorded.onClose.push(path);
    },
    onContent: (content) => {
      recorded.onContent.push(content);
    },
    onScrollOffset: (path, offset) => {
      recorded.onScrollOffset.push({ path, offset });
    },
    onCaret: (path, caret) => {
      recorded.onCaret.push({ path, caret });
    },
    onHistoryStep: () => {},
    restored: null,
    onRestored: () => {},
    onOpenLink: (url) => {
      recorded.onOpenLink.push(url);
    },
    reveal: null,
    onRevealed: () => {},
    findDefinition: options.findDefinition ?? (() => Promise.resolve(null)),
    findSuggestions: options.findSuggestions ?? (() => Promise.resolve(null)),
    findInfo: options.findInfo ?? (() => Promise.resolve(null)),
    isCovered: false,
    onOpenDefinition: (path, position) => {
      recorded.onOpenDefinition.push({ path, position });
    },
    onSelect: () => {
      recorded.onSelect += 1;
    },
  };

  const render = () => {
    act(() => {
      root.render(<CodeEditorPanel {...props} />);
    });
  };

  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    render();
    await settle(setup);
  } catch (error) {
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    await setup.dispose();
    throw error;
  }

  return {
    frame: () => setup.captureCharFrame(),
    spans: () => setup.captureSpans(),
    async setProps(patch) {
      props = { ...props, ...patch };
      render();
      await settle(setup);
    },
    async type(text) {
      await setup.mockInput.typeText(text);
      await settle(setup);
    },
    async click(x, y, modifiers) {
      await setup.mockMouse.click(x, y, undefined, { modifiers });
      await settle(setup);
    },
    async scroll(x, y, direction, modifiers) {
      await setup.mockMouse.scroll(x, y, direction, { modifiers });
      await settle(setup);
    },
    async hover(x, y, modifiers) {
      await setup.mockMouse.moveTo(x, y, { modifiers });
      await settle(setup);
    },
    async paste(text) {
      await setup.mockInput.pasteBracketedText(text);
      await settle(setup);
    },
    async sendKeys(bytes) {
      setup.renderer.stdin.emit("data", Buffer.from(bytes));
      await settle(setup);
    },
    async press(x, y, modifiers) {
      await setup.mockMouse.pressDown(x, y, undefined, { modifiers });
      await settle(setup);
    },
    async dragTo(x, y, modifiers) {
      await setup.mockMouse.emitMouseEvent("drag", x, y, undefined, { modifiers });
      await settle(setup);
    },
    async release(x, y, modifiers) {
      await setup.mockMouse.release(x, y, undefined, { modifiers });
      await settle(setup);
    },
    async resize(width, height) {
      setup.resize(width, height);
      await settle(setup);
    },
    wait: () => settle(setup),
    async arrowDown(shift = false) {
      setup.mockInput.pressArrow("down", { shift });
      await settle(setup);
    },
    caretVisible: () => setup.renderer.getCursorState().visible,
    calls: () => recorded,
    async unmount() {
      act(() => {
        root.unmount();
      });
      await setup.dispose();
      globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    },
  };
}