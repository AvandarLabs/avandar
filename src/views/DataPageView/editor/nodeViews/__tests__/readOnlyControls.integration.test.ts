// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { Plugin } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { ColumnGap } from "@/views/DataPageView/editor/interactions/ColumnGap";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { startBlockDrag } from "@/views/DataPageView/editor/interactions/startBlockDrag";
import { startLayoutDrag } from "@/views/DataPageView/editor/interactions/startLayoutDrag";
import { commitFocusedBoxTitle } from "@/views/DataPageView/editor/nodeViews/createBoxNodeView/createBoxNodeView";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { PageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";

type Fixture = {
  editor: Editor;
  interactions: PageInteractions;
  close: () => void;
};

const fixtures: Fixture[] = [];

const CONTROL_ACTIONS = [
  "gap key",
  "gap drag",
  "height drag",
  "title change",
  "focused title commit",
  "layout drag helper",
  "block drag helper",
  "column drag helper",
  "column key helper",
] as const;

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

function _dragWindow(): void {
  window.dispatchEvent(_pointer({ type: "pointermove", x: 500, y: 350 }));
  window.dispatchEvent(_pointer({ type: "pointerup", x: 500, y: 350 }));
}

function _controls(editor: Editor): {
  gap: HTMLElement;
  heightHandle: HTMLElement;
  title: HTMLInputElement;
} {
  const { dom } = editor.view;
  const gadget = dom.querySelector<HTMLElement>('[data-tile-id="#a"]')!;
  return {
    gap: dom.querySelectorAll<HTMLElement>('[role="separator"]')[1]!,
    heightHandle: gadget.lastElementChild as HTMLElement,
    title: dom.querySelector<HTMLInputElement>("input")!,
  };
}

function _measure(editor: Editor): void {
  const { dom } = editor.view;
  vi.spyOn(dom, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 80, 600, 500),
  );
  editor.state.doc.forEach((_node, position, index) => {
    const element = editor.view.nodeDOM(position) as HTMLElement;
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 100 + index * 300, 600, 200),
    );
  });
  dom
    .querySelectorAll<HTMLElement>("[data-page-column]")
    .forEach((column, index) => {
      vi.spyOn(column, "getBoundingClientRect").mockReturnValue(
        new DOMRect(100 + index * 300, 100, 300, 200),
      );
    });
  vi.spyOn(_controls(editor).gap, "getBoundingClientRect").mockReturnValue(
    new DOMRect(394, 100, 12, 200),
  );
}

function _open(editable: boolean): Fixture {
  const element = document.body.appendChild(document.createElement("div"));
  const interactions = createPageInteractions();
  const widgetHosts = createWidgetHostRegistry();
  const content = LayoutPages.make([
    { row: [["#a"], ["#b"]] },
    { box: ["note"] },
    "end",
  ]).toJSON();
  content.content![1]!.attrs!.title = "My box";
  const editor = new Editor({
    element,
    editable,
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
    interactions,
    close: () => {
      editor.destroy();
      widgetHosts.clearParked();
      element.remove();
    },
  };
  fixtures.push(fixture);
  _measure(editor);
  return fixture;
}

function _runBlockDragHelper(options: {
  view: Editor["view"];
  event: PointerEvent;
}): void {
  const { view, event } = options;
  const onClick = vi.fn();
  const onPreview = vi.fn();
  const position = view.state.doc.firstChild!.nodeSize;
  startBlockDrag({ view, event, position, onClick, onPreview });
  window.dispatchEvent(_pointer({ type: "pointerup" }));
  expect(onClick).not.toHaveBeenCalled();
  expect(onPreview).not.toHaveBeenCalled();
  startBlockDrag({ view, event, position, onClick, onPreview });
  window.dispatchEvent(_pointer({ type: "pointermove", y: 80 }));
  window.dispatchEvent(_pointer({ type: "pointerup", y: 80 }));
  expect(onPreview).not.toHaveBeenCalled();
}

function _runHelperAction(options: {
  fixture: Fixture;
  action: (typeof CONTROL_ACTIONS)[number];
  event: PointerEvent;
}): void {
  const { editor, interactions } = options.fixture;
  const { view } = editor;
  const { gap, title } = _controls(editor);
  const columnPosition = LayoutPages.find(editor.state.doc, "#b") - 1;
  const { action, event } = options;
  if (action === "layout drag helper") {
    title.focus();
    title.value = "Changed";
    startLayoutDrag({
      view,
      event,
      cursor: "row-resize",
      getChanges: () => {
        return [
          {
            position: LayoutPages.find(view.state.doc, "#a"),
            attributes: { height: 320 },
          },
        ];
      },
    });
    _dragWindow();
    expect(event.defaultPrevented).toBe(false);
  } else if (action === "block drag helper") {
    _runBlockDragHelper({ view, event });
  } else if (action === "column drag helper") {
    ColumnGap.startDrag({ view, interactions, columnPosition, gap, event });
    _dragWindow();
  } else if (action === "column key helper") {
    expect(
      ColumnGap.moveByKey({
        view,
        columnPosition,
        event: new KeyboardEvent("keydown", { key: "ArrowRight" }),
      }),
    ).toBe(false);
  }
}

function _runAction(options: {
  fixture: Fixture;
  action: (typeof CONTROL_ACTIONS)[number];
}): void {
  const { editor } = options.fixture;
  const { gap, heightHandle, title } = _controls(editor);
  const event = _pointer({ type: "pointerdown" });
  const domActions: Partial<
    Record<(typeof CONTROL_ACTIONS)[number], () => void>
  > = {
    "gap key": () => {
      gap.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    },
    "gap drag": () => {
      gap.dispatchEvent(event);
      _dragWindow();
    },
    "height drag": () => {
      heightHandle.dispatchEvent(event);
      _dragWindow();
    },
    "title change": () => {
      title.value = "Changed";
      title.dispatchEvent(new Event("change"));
    },
    "focused title commit": () => {
      title.focus();
      title.value = "Changed";
      commitFocusedBoxTitle(editor.view);
    },
  };
  const runDom = domActions[options.action];
  if (runDom) {
    runDom();
  } else {
    _runHelperAction({ ...options, event });
  }
}

function _expectControlsReadOnly(options: {
  editor: Editor;
  isReadOnly: boolean;
}): void {
  const { gap, heightHandle, title } = _controls(options.editor);
  expect(gap.hidden).toBe(options.isReadOnly);
  expect(gap.tabIndex).toBe(options.isReadOnly ? -1 : 0);
  expect(heightHandle.hidden).toBe(options.isReadOnly);
  expect(title.readOnly).toBe(options.isReadOnly);
}

describe.each(["initially", "after being editable"] as const)(
  "read-only controls %s",
  (mode) => {
    it("hides mutation handles and marks the title read-only without an ARIA root", () => {
      const { editor } = _open(mode === "after being editable");
      if (mode === "after being editable") {
        editor.setEditable(false);
      }
      expect(editor.view.dom.hasAttribute("aria-readonly")).toBe(false);
      _expectControlsReadOnly({ editor, isReadOnly: true });
      expect(undoDepth(editor.state)).toBe(0);
    });

    it.each(CONTROL_ACTIONS)(
      "leaves the document and history untouched for %s",
      (action) => {
        const fixture = _open(mode === "after being editable");
        if (mode === "after being editable") {
          fixture.editor.setEditable(false);
        }
        const { editor, interactions } = fixture;
        const initialDoc = editor.state.doc;
        const bodyChildren = document.body.childElementCount;
        _runAction({ fixture, action });

        expect(editor.state.doc).toBe(initialDoc);
        expect(undoDepth(editor.state)).toBe(0);
        expect(document.body.childElementCount).toBe(bodyChildren);
        expect(interactions.getSnapshot().resize).toBeUndefined();
      },
    );
  },
);

describe.each(["initially", "after being read-only"] as const)(
  "editable controls %s",
  (mode) => {
    it("enables gaps, height handles, and titles without changing the document", () => {
      const { editor } = _open(mode === "initially");
      const initialDoc = editor.state.doc;
      if (mode === "after being read-only") {
        editor.setEditable(true);
      }
      _expectControlsReadOnly({ editor, isReadOnly: false });
      expect(editor.state.doc).toBe(initialDoc);
      expect(undoDepth(editor.state)).toBe(0);
    });

    it.each(["gap key", "gap drag", "height drag", "title change"] as const)(
      "allows %s as one undo step",
      (action) => {
        const fixture = _open(mode === "initially");
        const { editor } = fixture;
        if (mode === "after being read-only") {
          editor.setEditable(true);
        }
        const initialDoc = editor.getJSON();
        _runAction({ fixture, action });
        if (action === "gap key" || action === "gap drag") {
          expect(
            PageRows.getColumnWidths(editor.state.doc.firstChild!),
          ).toEqual([800, 400]);
        } else if (action === "height drag") {
          const position = LayoutPages.find(editor.state.doc, "#a");
          expect(editor.state.doc.nodeAt(position)!.attrs.height).toBe(250);
        } else {
          expect(editor.state.doc.child(1).attrs.title).toBe("Changed");
        }
        expect(undoDepth(editor.state)).toBe(1);
        editor.commands.undo();
        expect(editor.getJSON()).toEqual(initialDoc);
      },
    );
  },
);

it("syncs control visibility when only the editor view's editable prop changes", () => {
  const { editor } = _open(true);
  const initialDoc = editor.state.doc;
  editor.view.setProps({
    editable: () => {
      return false;
    },
  });
  _expectControlsReadOnly({ editor, isReadOnly: true });

  editor.view.setProps({
    editable: () => {
      return true;
    },
  });
  _expectControlsReadOnly({ editor, isReadOnly: false });
  expect(editor.state.doc).toBe(initialDoc);
  expect(undoDepth(editor.state)).toBe(0);
});

it("keeps controls subscribed when the editor adds a plugin", () => {
  const { editor } = _open(true);
  const initialDoc = editor.state.doc;
  editor.registerPlugin(new Plugin({}));
  editor.setEditable(false);

  _expectControlsReadOnly({ editor, isReadOnly: true });
  expect(editor.state.doc).toBe(initialDoc);
  expect(undoDepth(editor.state)).toBe(0);
});

it("unsubscribes controls when their blocks leave the document", () => {
  const { editor } = _open(true);
  const { gap, heightHandle, title } = _controls(editor);
  editor.commands.setContent(LayoutPages.make(["replacement"]).toJSON());
  editor.setEditable(false);

  expect(gap.isConnected).toBe(false);
  expect(heightHandle.isConnected).toBe(false);
  expect(title.isConnected).toBe(false);
  expect(gap.hidden).toBe(false);
  expect(heightHandle.hidden).toBe(false);
  expect(title.readOnly).toBe(false);
});
