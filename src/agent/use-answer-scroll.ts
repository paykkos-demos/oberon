import { useEffect, useRef, type RefObject } from "react";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useAnimationTick } from "@opentui/react";
import type { OutputItem } from "./output-items";

const POLL_FPS = 30;

interface AnswerScrollOptions {
  scrollRef: RefObject<ScrollBoxRenderable | null>;
  items: OutputItem[];
  isFinished: boolean;
  /** Whether the output is on screen, and not the code editor. */
  isShown: boolean;
}

/** The first of the texts that end the output, if it ends with one. Texts before a tool only say what comes next. */
function answerStart(items: OutputItem[]): OutputItem | undefined {
  return items[items.findLastIndex((item) => item.kind !== "text") + 1];
}

const isAtEnd = ({ scrollTop, scrollHeight, viewport }: ScrollBoxRenderable) =>
  scrollTop >= scrollHeight - viewport.height;

/** Shows the beginning of a finished answer, and the end again once the user sends something. */
export function useAnswerScroll({ scrollRef, items, isFinished, isShown }: AnswerScrollOptions) {
  /** The answer to scroll to, and where it was at the last tick. */
  const target = useRef<{ id: string; top: number | null } | null>(null);
  const latest = useRef({ items, isShown });
  latest.current = { items, isShown };
  const messageId = items.findLast((item) => item.kind === "user")?.id;

  useEffect(() => {
    target.current = null;
    const box = scrollRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messageId, scrollRef]);

  useEffect(() => {
    const box = scrollRef.current;
    // Someone who has scrolled up reads something else.
    if (!isFinished || !box || (latest.current.isShown && !isAtEnd(box))) return;
    const answer = answerStart(latest.current.items);
    target.current = answer ? { id: answer.id, top: null } : null;
  }, [isFinished, scrollRef]);

  useAnimationTick(POLL_FPS, () => {
    const box = scrollRef.current;
    // A hidden output has no layout, so this waits until the user comes back to it.
    if (!target.current || !box || !latest.current.isShown || box.viewport.height <= 0) return;
    const answer = box.content.findDescendantById(target.current.id);
    const top = answer ? answer.y - box.content.y : null;
    if (top !== null && top !== target.current.top) {
      // The layout may still change, so the next tick has to find the same place.
      target.current.top = top;
      return;
    }
    if (top !== null) box.scrollTop = top;
    target.current = null;
  });
}
