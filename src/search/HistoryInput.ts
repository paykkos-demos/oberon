import { InputRenderable, type KeyEvent, type PasteEvent } from "@opentui/core";
import { extend } from "@opentui/react";
import { reportEdit, type HistoryElement } from "../shared/report-edit";

/** OpenTUI's text field for one line, with its undo history in a store. */
export class HistoryInput extends InputRenderable implements HistoryElement {
  onEdit: HistoryElement["onEdit"] = null;
  onHistoryStep: HistoryElement["onHistoryStep"] = null;

  undo(): boolean {
    this.onHistoryStep?.("undo");
    return true;
  }

  redo(): boolean {
    this.onHistoryStep?.("redo");
    return true;
  }

  handleKeyPress(key: KeyEvent): boolean {
    return reportEdit(this, () => super.handleKeyPress(key));
  }

  handlePaste(event: PasteEvent): void {
    reportEdit(this, () => super.handlePaste(event));
  }
}

extend({ "history-input": HistoryInput });
