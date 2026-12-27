// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { startBlockDrag } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import { startHeightDrag } from "@/views/DataPageView/editor/interactions/startHeightDrag";
import { trackPointer } from "@/views/DataPageView/editor/interactions/trackPointer";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { BlockDragPreview } from "@/views/DataPageView/editor/interactions/startBlockDrag";

const editors: Editor[] = [];
const roots: HTMLElement[] = [];

const INTERRUPTIONS = [
  { change: "insert", movesAgain: true },
  { change: "insert", movesAgain: false },
  { change: "undo", movesAgain: true },
  { change: "undo", movesAgain: false },
] as const;

afterEach(() => {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  editors.splice(0).forEach((editor) => {
    if (!editor.isDestroyed) {
      editor.destroy();
    }
  });
  roots.splice(0).forEach((root) => {
    root.remove();
  });
  vi.restoreAllMocks();
});

function _pointer(options: {
  type: string;
  id?: number;
  x?: number;
  y?: number;
}): PointerEvent {
  return new PointerEvent(options.type, {
    pointerId: options.id ?? 1,
    clientX: options.x ?? 400,
    clientY: options.y ?? 340,
    bubbles: true,
    cancelable: true,
  });
}

function _measure(editor: Editor): void {
  vi.spyOn(editor.view.dom, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 80, 600, 440),
  );
  editor.state.doc.forEach((_node, position, index) => {
    const element = editor.view.nodeDOM(position);
    if (element instanceof HTMLElement) {
      vi.spyOn(element, "getBoundingClientRect").mockReturnValue(
        new DOMRect(100, 100 + index * 100, 600, 80),
      );
    }
  });
}

function _createEditor(): Editor {
  const element = document.body.appendChild(document.createElement("div"));
  roots.push(element);
  const editor = new Editor({
    element,
    extensions: [
      ...createDataPageNodes(),
      DataPageUpkeep,
      LayoutStyles.extension,
    ],
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { id: "lead" },
          content: [{ type: "text", text: "lead" }],
        },
        ...["a", "b"].map((id) => {
          return {
            type: "gadget",
            attrs: { id, kind: "sample", name: id, height: 200, settings: {} },
          };
        }),
        {
          type: "paragraph",
          attrs: { id: "tail" },
          content: [{ type: "text", text: "tail" }],
        },
      ],
    },
  });
  editors.push(editor);
  _measure(editor);
  return editor;
}

function _prepareChange(options: {
  editor: Editor;
  change: "insert" | "undo";
}): () => void {
  const { editor, change } = options;
  if (change === "undo") {
    editor.view.dispatch(closeHistory(editor.state.tr.insertText("x", 1)));
    return () => {
      editor.commands.undo();
    };
  }
  return () => {
    editor.view.dispatch(closeHistory(editor.state.tr.insertText("x", 1)));
  };
}

function _startBlock(options: {
  editor: Editor;
  onPreview: (preview: BlockDragPreview | undefined) => void;
  onClick?: () => void;
}): Element {
  startBlockDrag({
    view: options.editor.view,
    position: LayoutPages.find(options.editor.state.doc, "b"),
    event: _pointer({ type: "pointerdown" }),
    onClick: options.onClick ?? (() => {}),
    onPreview: options.onPreview,
  });
  return document.body.lastElementChild!;
}

function _startHeight(editor: Editor): Element {
  startHeightDrag({
    view: editor.view,
    position: LayoutPages.find(editor.state.doc, "b"),
    event: _pointer({ type: "pointerdown", y: 400 }),
  });
  return document.body.lastElementChild!;
}

function _heightStyles(editor: Editor): string[] {
  return ["a", "b"].map((id) => {
    const element = editor.view.nodeDOM(LayoutPages.find(editor.state.doc, id));
    return element instanceof HTMLElement
      ? element.style.getPropertyValue("--block-height")
      : "";
  });
}

describe("pointer lifecycle", () => {
  it("ignores a second pointer's move, release, and cancellation", () => {
    const moves: number[] = [];
    const endings: Array<{ isCanceled: boolean; y: number | undefined }> = [];
    trackPointer({
      event: _pointer({ type: "pointerdown" }),
      cursor: "grabbing",
      onMove: (event) => {
        moves.push(event.clientY);
      },
      onEnd: ({ isCanceled }) => {
        endings.push({ isCanceled, y: moves.at(-1) });
      },
    });
    const shield = document.body.lastElementChild!;
    window.dispatchEvent(_pointer({ type: "pointermove", y: 100 }));
    window.dispatchEvent(_pointer({ type: "pointermove", id: 2, y: 200 }));
    window.dispatchEvent(_pointer({ type: "pointerup", id: 2 }));
    window.dispatchEvent(_pointer({ type: "pointercancel", id: 2 }));
    expect(endings).toEqual([]);
    expect(shield.isConnected).toBe(true);

    window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
    window.dispatchEvent(_pointer({ type: "pointerup", y: 80 }));
    expect(moves).toEqual([100, 80]);
    expect(endings).toEqual([{ isCanceled: false, y: 80 }]);
    expect(shield.isConnected).toBe(false);
  });

  it("cancels the active pointer once even when the cancel handle runs again", () => {
    const onEnd = vi.fn();
    const onMove = vi.fn();
    const cancel = trackPointer({
      event: _pointer({ type: "pointerdown" }),
      cursor: "grabbing",
      onMove,
      onEnd,
    });
    const shield = document.body.lastElementChild!;
    window.dispatchEvent(_pointer({ type: "pointercancel" }));
    cancel();
    window.dispatchEvent(_pointer({ type: "pointermove" }));
    window.dispatchEvent(_pointer({ type: "pointerup" }));

    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ isCanceled: true });
    expect(onMove).not.toHaveBeenCalled();
    expect(shield.isConnected).toBe(false);
  });

  it("removes the shield and listeners when explicitly canceled", () => {
    const onEnd = vi.fn();
    const onMove = vi.fn();
    const cancel = trackPointer({
      event: _pointer({ type: "pointerdown" }),
      cursor: "grabbing",
      onMove,
      onEnd,
    });
    const shield = document.body.lastElementChild!;
    cancel();
    cancel();
    window.dispatchEvent(_pointer({ type: "pointermove" }));
    window.dispatchEvent(_pointer({ type: "pointerup" }));

    expect(shield.isConnected).toBe(false);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ isCanceled: true });
    expect(onMove).not.toHaveBeenCalled();
  });

  it.each(["Escape", "blur"])("cancels globally on %s", (event) => {
    const onEnd = vi.fn();
    trackPointer({
      event: _pointer({ type: "pointerdown" }),
      cursor: "grabbing",
      onMove: () => {},
      onEnd,
    });
    const shield = document.body.lastElementChild!;
    const cancelEvent =
      event === "Escape"
        ? new KeyboardEvent("keydown", { key: "Escape" })
        : new Event("blur");
    if (event === "blur") {
      // The test window proxy differs from its dispatched event target.
      Object.defineProperty(cancelEvent, "target", { value: window });
    }
    window.dispatchEvent(cancelEvent);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ isCanceled: true });
    expect(shield.isConnected).toBe(false);
  });
});

describe("block drag lifecycle", () => {
  it.each(INTERRUPTIONS)(
    "keeps the $change when a drag is interrupted, extra move=$movesAgain",
    ({ change, movesAgain }) => {
      const editor = _createEditor();
      const changeDocument = _prepareChange({ editor, change });
      let preview: BlockDragPreview | undefined;
      const shield = _startBlock({
        editor,
        onPreview: (nextPreview) => {
          preview = nextPreview;
        },
      });
      window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
      expect(preview?.line).toBeDefined();
      changeDocument();
      const changed = editor.getJSON();
      if (movesAgain) {
        window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
        expect(preview).toBeUndefined();
        expect(shield.isConnected).toBe(false);
      }
      window.dispatchEvent(_pointer({ type: "pointerup", y: 80 }));
      expect(editor.getJSON()).toEqual(changed);
      expect(preview).toBeUndefined();
      expect(shield.isConnected).toBe(false);
      _measure(editor);
      _startBlock({ editor, onPreview: () => {} });
      window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
      window.dispatchEvent(_pointer({ type: "pointerup", y: 80 }));
      expect(LayoutPages.describe(editor.state.doc)).toEqual([
        "b",
        change === "insert" ? "xlead" : "lead",
        "a",
        "tail",
      ]);
      expect(editor.commands.undo()).toBe(true);
      expect(editor.getJSON()).toEqual(changed);
    },
  );

  it.each(["insert", "undo"] as const)(
    "does not open block options when %s changes the document before the drag threshold",
    (change) => {
      const editor = _createEditor();
      const changeDocument = _prepareChange({ editor, change });
      const onClick = vi.fn();
      const shield = _startBlock({ editor, onClick, onPreview: () => {} });
      window.dispatchEvent(_pointer({ type: "pointermove", y: 342 }));
      changeDocument();
      const changed = editor.getJSON();
      window.dispatchEvent(_pointer({ type: "pointerup", y: 342 }));
      expect(onClick).not.toHaveBeenCalled();
      expect(editor.getJSON()).toEqual(changed);
      expect(shield.isConnected).toBe(false);
    },
  );
  it("clears the drag and stops scrolling when a scroll refresh finds a changed document", async () => {
    const editor = _createEditor();
    const scrollParent = editor.view.dom.parentElement!;
    scrollParent.style.overflowY = "auto";
    scrollParent.scrollTop = 100;
    vi.spyOn(scrollParent, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 100, 600, 300),
    );
    let preview: BlockDragPreview | undefined;
    const shield = _startBlock({
      editor,
      onPreview: (nextPreview) => {
        preview = nextPreview;
      },
    });
    window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
    editor.view.dispatch(editor.state.tr.insertText("x", 1));
    const changed = editor.getJSON();
    await vi.waitFor(() => {
      expect(shield.isConnected).toBe(false);
    });
    const scrollTop = scrollParent.scrollTop;
    const frame = () => {
      return new Promise((done) => {
        requestAnimationFrame(done);
      });
    };
    await frame();
    await frame();
    expect(scrollParent.scrollTop).toBe(scrollTop);
    expect(preview).toBeUndefined();
    expect(editor.getJSON()).toEqual(changed);
  });
  it.each([false, true])(
    "releases its shield after view destruction, crossed threshold=%s",
    (hasMoved) => {
      const editor = _createEditor();
      const view = editor.view;
      const onClick = vi.fn();
      let preview: BlockDragPreview | undefined;
      const shield = _startBlock({
        editor,
        onClick,
        onPreview: (nextPreview) => {
          preview = nextPreview;
        },
      });
      if (hasMoved) {
        window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
      }
      const doc = view.state.doc;
      editor.destroy();
      expect(() => {
        window.dispatchEvent(_pointer({ type: "pointerup", y: 80 }));
      }).not.toThrow();
      expect(shield.isConnected).toBe(false);
      expect(preview).toBeUndefined();
      expect(onClick).not.toHaveBeenCalled();
      expect(view.state.doc).toBe(doc);
    },
  );
});

describe("height drag lifecycle", () => {
  it.each(INTERRUPTIONS)(
    "keeps the $change and both heights when interrupted, extra move=$movesAgain",
    ({ change, movesAgain }) => {
      const editor = _createEditor();
      const changeDocument = _prepareChange({ editor, change });
      const shield = _startHeight(editor);
      window.dispatchEvent(_pointer({ type: "pointermove", y: 460 }));
      expect(_heightStyles(editor)).toEqual(["200px", "260px"]);
      changeDocument();
      const changed = editor.getJSON();
      if (movesAgain) {
        window.dispatchEvent(_pointer({ type: "pointermove", y: 470 }));
        expect(shield.isConnected).toBe(false);
        expect(_heightStyles(editor)).toEqual(["200px", "200px"]);
      }
      window.dispatchEvent(_pointer({ type: "pointerup", y: 470 }));
      expect(editor.getJSON()).toEqual(changed);
      expect(_heightStyles(editor)).toEqual(["200px", "200px"]);
      expect(shield.isConnected).toBe(false);
    },
  );

  it("releases its shield without dispatching to a destroyed view", () => {
    const editor = _createEditor();
    const view = editor.view;
    const shield = _startHeight(editor);
    window.dispatchEvent(_pointer({ type: "pointermove", y: 460 }));
    const doc = view.state.doc;
    editor.destroy();
    expect(() => {
      return window.dispatchEvent(_pointer({ type: "pointerup", y: 460 }));
    }).not.toThrow();
    expect(shield.isConnected).toBe(false);
    expect(view.state.doc).toBe(doc);
  });
});
