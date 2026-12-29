
import { TextareaRenderable, type MouseEvent, type ScrollInfo, type Renderable } from "@opentui/core";
import { extend } from "@opentui/react";

function wheelDirection(event: { scroll?: ScrollInfo; modifiers?: { shift: boolean } }): ScrollInfo["direction"] | undefined {
  const direction = event.scroll?.direction;
  if (!direction || !event.modifiers?.shift) return direction;
  return direction === "up" ? "left" : direction === "down" ? "right" : direction === "right" ? "down" : "up";
}

const scrollTakers = new WeakMap<object, Renderable>();

function scrollOnce(event: object, scroller: Renderable, scroll: () => boolean): void {
  for (let node = scrollTakers.get(event) ?? null; node; node = node.parent) {
    if (node === scroller) return;
  }
  if (scroll()) {
    scrollTakers.set(event, scroller);
  }
}

export class IndependentScrollEditor extends TextareaRenderable {
  protected handleScroll(event: MouseEvent): void {
    if (!event.scroll) return;
    const { delta } = event.scroll;
    const direction = wheelDirection(event);
    const viewport = this.editorView.getViewport();

    if (direction === "up") {
      const newOffsetY = Math.max(0, viewport.offsetY - delta);
      this.editorView.setViewport(viewport.offsetX, newOffsetY, viewport.width, viewport.height, false);
      this.requestRender();
    } else if (direction === "down") {
      const totalVirtualLines = this.editorView.getTotalVirtualLineCount();
      const maxOffsetY = Math.max(0, totalVirtualLines - viewport.height);
      const newOffsetY = Math.min(viewport.offsetY + delta, maxOffsetY);
      this.editorView.setViewport(viewport.offsetX, newOffsetY, viewport.width, viewport.height, false);
      this.requestRender();
    }

    if (this._wrapMode === "none") {
      if (direction === "left") {
        const newOffsetX = Math.max(0, viewport.offsetX - delta);
        this.editorView.setViewport(newOffsetX, viewport.offsetY, viewport.width, viewport.height, false);
        this.requestRender();
      } else if (direction === "right") {
        const maxOffsetX = Math.max(0, this.lineInfo.lineWidthColsMax - viewport.width);
        const newOffsetX = Math.min(viewport.offsetX + delta, Math.max(viewport.offsetX, maxOffsetX));
        this.editorView.setViewport(newOffsetX, viewport.offsetY, viewport.width, viewport.height, false);
        this.requestRender();
      }
    }
  }

  protected onMouseEvent(event: MouseEvent): void {
    if (event.type === "scroll") {
      scrollOnce(event, this, () => {
        const before = this.editorView.getViewport();
        this.handleScroll(event);
        const after = this.editorView.getViewport();
        return after.offsetX !== before.offsetX || after.offsetY !== before.offsetY;
      });
    }
  }

  protected onUpdate(deltaTime: number): void {
    super.onUpdate(deltaTime);
    this._syncCaretVisibility();
  }

  private _syncCaretVisibility(): void {
    const { offsetY, height } = this.editorView.getViewport();
    const { row } = this.logicalCursor;
    const visible = row >= offsetY && row < offsetY + height;
    if (this.showCursor !== visible) {
      this.showCursor = visible;
    }
  }
}

extend({ "independent-scroll-editor": IndependentScrollEditor });
