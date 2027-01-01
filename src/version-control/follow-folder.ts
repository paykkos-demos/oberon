import { watchFolder } from "./watch-folder";

/** Collects the changes that come together, such as those of one git command. */
const SETTLE_MS = 100;
/** For everything the watcher does not see. */
const PAUSE_MS = 1000;

/** Calls `read` at once, after each change in the folder, and also regularly, but never twice at the same time. Returns how to stop. */
export function followFolder(root: string, read: (signal: AbortSignal) => Promise<void>): () => void {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isReading = false;
  let hasChanged = false;

  const update = async () => {
    isReading = true;
    hasChanged = false;
    await read(controller.signal);
    isReading = false;
    if (!controller.signal.aborted) schedule(hasChanged ? SETTLE_MS : PAUSE_MS);
  };
  const schedule = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void update(), delay);
  };
  const stopWatching = watchFolder(root, () => {
    // Only the first change starts the wait, so a steady stream of them cannot hold it up.
    if (!hasChanged && !isReading) schedule(SETTLE_MS);
    hasChanged = true;
  });
  void update();

  return () => {
    controller.abort();
    stopWatching();
    clearTimeout(timer);
  };
}
