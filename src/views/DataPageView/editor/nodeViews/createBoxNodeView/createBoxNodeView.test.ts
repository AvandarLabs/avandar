// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { expect, it, vi } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { startLayoutDrag } from "@/views/DataPageView/editor/interactions/startLayoutDrag";
import { commitFocusedBoxTitle } from "@/views/DataPageView/editor/nodeViews/createBoxNodeView/createBoxNodeView";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";

it("commits a focused box title before a grip press", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const interactions = createPageInteractions();
  const content = LayoutPages.make([{ box: ["note"] }, "after"]).toJSON();
  content.content![0]!.attrs!.title = "Old";
  const editor = new Editor({
    element,
    content,
    extensions: createDataPageExtensions({
      interactions,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      widgetHosts: createWidgetHostRegistry(),
    }),
  });
  try {
    const title = element.querySelector("input")!;
    title.focus();
    title.value = "New";
    interactions.pressGrip({
      view: editor.view,
      position: 0,
      event: new PointerEvent("pointerdown", { pointerId: 1 }),
    });
    expect(editor.state.doc.child(0).attrs.title).toBe("New");
    expect(undoDepth(editor.state)).toBe(1);
    window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 }));
    editor.commands.undo();
    expect(editor.state.doc.child(0).attrs.title).toBe("Old");
  } finally {
    editor.destroy();
    element.remove();
  }
});

function _boxEditor() {
  const element = document.body.appendChild(document.createElement("div"));
  const interactions = createPageInteractions();
  const content = LayoutPages.make([{ box: ["note"] }, "#a"]).toJSON();
  content.content![0]!.attrs!.title = "Old";
  const editor = new Editor({
    element,
    content,
    extensions: createDataPageExtensions({
      interactions,
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      widgetHosts: createWidgetHostRegistry(),
    }),
  });
  vi.spyOn(editor.view.dom, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 80, 600, 440),
  );
  editor.state.doc.forEach((_node, position, index) => {
    vi.spyOn(
      editor.view.nodeDOM(position) as HTMLElement,
      "getBoundingClientRect",
    ).mockReturnValue(new DOMRect(100, 100 + index * 100, 600, 80));
  });
  return {
    editor,
    interactions,
    title: element.querySelector("input")!,
    close: () => {
      editor.destroy();
      element.remove();
      vi.restoreAllMocks();
    },
  };
}

it("carries the committed title through a drop with separate undo steps", () => {
  const { editor, interactions, title, close } = _boxEditor();
  try {
    title.focus();
    title.value = "June situation";
    interactions.openMenu();
    interactions.pressGrip({
      view: editor.view,
      position: 0,
      event: new PointerEvent("pointerdown", {
        pointerId: 1,
        clientX: 150,
        clientY: 140,
      }),
    });
    expect(document.activeElement).not.toBe(title);
    expect(undoDepth(editor.state)).toBe(1);
    title.dispatchEvent(new Event("change"));
    expect(undoDepth(editor.state)).toBe(1);
    expect(interactions.getSnapshot().isMenuOpen).toBe(false);
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        pointerId: 1,
        clientX: 690,
        clientY: 240,
      }),
    );
    expect(interactions.getSnapshot().isMenuOpen).toBe(false);
    expect(interactions.getSnapshot().drag?.label.text).toBe("June situation");
    window.dispatchEvent(
      new PointerEvent("pointerup", {
        pointerId: 1,
        clientX: 690,
        clientY: 240,
      }),
    );
    expect(interactions.getSnapshot().isMenuOpen).toBe(false);
    expect(editor.state.doc.firstChild?.type.name).toBe("row");
    expect(
      editor.state.doc.firstChild?.lastChild?.firstChild?.attrs.title,
    ).toBe("June situation");
    editor.commands.undo();
    expect(editor.state.doc.firstChild?.attrs.title).toBe("June situation");
    editor.commands.undo();
    expect(editor.state.doc.firstChild?.attrs.title).toBe("Old");
  } finally {
    close();
  }
});

it("commits an edited title before a resize and gives each edit its own undo", () => {
  const { editor, title, close } = _boxEditor();
  try {
    title.focus();
    title.value = "New";
    startLayoutDrag({
      view: editor.view,
      event: new PointerEvent("pointerdown", { pointerId: 1, clientY: 100 }),
      cursor: "row-resize",
      getChanges: () => {
        return [{ position: 0, attributes: { spaceAbove: 8 } }];
      },
    });
    window.dispatchEvent(
      new PointerEvent("pointermove", { pointerId: 1, clientY: 110 }),
    );
    window.dispatchEvent(
      new PointerEvent("pointerup", { pointerId: 1, clientY: 110 }),
    );
    expect(editor.state.doc.firstChild?.attrs).toMatchObject({
      title: "New",
      spaceAbove: 8,
    });
    editor.commands.undo();
    expect(editor.state.doc.firstChild?.attrs).toMatchObject({
      title: "New",
      spaceAbove: null,
    });
    editor.commands.undo();
    expect(editor.state.doc.firstChild?.attrs.title).toBe("Old");
  } finally {
    close();
  }
});

it("avoids an undo step for an unchanged title and hides a cleared title", () => {
  const { editor, interactions, title, close } = _boxEditor();
  try {
    title.focus();
    interactions.pressGrip({
      view: editor.view,
      position: 0,
      event: new PointerEvent("pointerdown", { pointerId: 1 }),
    });
    expect(undoDepth(editor.state)).toBe(0);
    window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 }));
    title.value = "";
    title.dispatchEvent(new Event("change"));
    expect(title.hidden).toBe(true);
    expect(editor.state.doc.firstChild?.attrs.title).toBeNull();
  } finally {
    close();
  }
});

it("blurs an unchanged title at resize start without adding history", () => {
  const { editor, title, close } = _boxEditor();
  try {
    title.focus();
    startLayoutDrag({
      view: editor.view,
      event: new PointerEvent("pointerdown", { pointerId: 1 }),
      cursor: "row-resize",
      getChanges: () => {
        return [];
      },
    });
    expect(document.activeElement).not.toBe(title);
    expect(undoDepth(editor.state)).toBe(0);
    window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 }));
  } finally {
    close();
  }
});

it("does not blur an unrelated input inside the editor", () => {
  const { editor, close } = _boxEditor();
  try {
    const input = document.createElement("input");
    editor.view.dom.append(input);
    input.focus();
    commitFocusedBoxTitle(editor.view);
    expect(document.activeElement).toBe(input);
  } finally {
    close();
  }
});
