// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { expect, it } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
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
      onEnterGadget: () => false,
      onEnterTitle: () => {},
      widgetHosts: createWidgetHostRegistry(),
    }),
  });
  try {
    const title = element.querySelector("input")!;
    title.focus();
    title.value = "New";
    interactions.pressGrip({ view: editor.view, position: 0, event: new PointerEvent("pointerdown", { pointerId: 1 }) });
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
