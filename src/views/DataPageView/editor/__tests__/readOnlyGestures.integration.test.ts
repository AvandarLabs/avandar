// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { afterEach, expect, it, vi } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { startBlockDrag } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";

type Fixture = {
  editor: Editor;
  close: () => void;
};

const fixtures: Fixture[] = [];

afterEach(() => {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  fixtures.splice(0).forEach((fixture) => {
    fixture.close();
  });
  vi.restoreAllMocks();
});

function _pointer(options: {
  type: string;
  x?: number;
  y?: number;
}): PointerEvent {
  return new PointerEvent(options.type, {
    pointerId: 1,
    button: 0,
    clientX: options.x ?? 400,
    clientY: options.y ?? 300,
    bubbles: true,
    cancelable: true,
  });
}

function _heightHandle(editor: Editor): HTMLElement {
  const gadget = editor.view.dom.querySelector<HTMLElement>(
    '[data-tile-id="#a"]',
  )!;
  return gadget.lastElementChild as HTMLElement;
}

function _open(): Fixture {
  const element = document.body.appendChild(document.createElement("div"));
  const interactions = createPageInteractions();
  const widgetHosts = createWidgetHostRegistry();
  const content = LayoutPages.make([
    { row: [["#a"], ["#b"]] },
    { box: ["note"] },
    "end",
  ]).toJSON();
  const editor = new Editor({
    element,
    editable: true,
    content,
    extensions: createDataPageExtensions({
      interactions,
      widgetHosts,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
    }),
  });
  const fixture = {
    editor,
    close: () => {
      editor.destroy();
      widgetHosts.clearParked();
      element.remove();
    },
  };
  fixtures.push(fixture);
  vi.spyOn(editor.view.dom, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 80, 600, 500),
  );
  editor.state.doc.forEach((_node, position, index) => {
    const dom = editor.view.nodeDOM(position) as HTMLElement;
    vi.spyOn(dom, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 100 + index * 300, 600, 200),
    );
  });
  return fixture;
}

it("does not open block options when editing is disabled before the drag threshold", () => {
  const { editor } = _open();
  const initialDoc = editor.state.doc;
  const onClick = vi.fn();
  startBlockDrag({
    view: editor.view,
    position: initialDoc.firstChild!.nodeSize,
    event: _pointer({ type: "pointerdown" }),
    onClick,
    onPreview: () => {},
  });
  const shield = document.body.lastElementChild!;
  window.dispatchEvent(_pointer({ type: "pointermove", y: 302 }));
  editor.setEditable(false);
  window.dispatchEvent(_pointer({ type: "pointerup", y: 302 }));

  expect(onClick).not.toHaveBeenCalled();
  expect(shield.isConnected).toBe(false);
  expect(editor.state.doc).toBe(initialDoc);
  expect(undoDepth(editor.state)).toBe(0);
});

it.each([
  { gesture: "block", movesAgain: false },
  { gesture: "block", movesAgain: true },
  { gesture: "height", movesAgain: false },
  { gesture: "height", movesAgain: true },
] as const)(
  "cancels a $gesture gesture when editing is disabled, extra move=$movesAgain",
  ({ gesture, movesAgain }) => {
    const { editor } = _open();
    const initialDoc = editor.state.doc;
    const onPreview = vi.fn();
    const onClick = vi.fn();
    const event = _pointer({ type: "pointerdown" });
    if (gesture === "block") {
      startBlockDrag({
        view: editor.view,
        position: initialDoc.firstChild!.nodeSize,
        event,
        onPreview,
        onClick,
      });
      window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
    } else {
      _heightHandle(editor).dispatchEvent(event);
      window.dispatchEvent(_pointer({ type: "pointermove", y: 350 }));
    }
    const shield = document.body.lastElementChild!;
    editor.setEditable(false);
    if (movesAgain) {
      window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
      expect(shield.isConnected).toBe(false);
    }
    window.dispatchEvent(_pointer({ type: "pointerup", y: 80 }));

    expect(editor.state.doc).toBe(initialDoc);
    expect(undoDepth(editor.state)).toBe(0);
    expect(shield.isConnected).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
    if (gesture === "block") {
      expect(onPreview).toHaveBeenLastCalledWith(undefined);
    } else {
      const gadget = editor.view.nodeDOM(
        LayoutPages.find(editor.state.doc, "#a"),
      ) as HTMLElement;
      expect(gadget.style.getPropertyValue("--block-height")).toBe("");
    }
  },
);
