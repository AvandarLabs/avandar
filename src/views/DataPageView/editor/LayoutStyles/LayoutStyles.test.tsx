/** Checks the sizes shown and saved by layout changes. */
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles/LayoutStyles";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";

describe("LayoutStyles", () => {
  it("previews and saves all attributes at a repeated position in order", () => {
    const doc = LayoutPages.make(["#a"]);
    const position = LayoutPages.find(doc, "#a");
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), LayoutStyles.extension],
      content: doc.toJSON(),
    });
    try {
      const initialDoc = editor.state.doc;
      const changes: readonly LayoutChange[] = [
        { position, attributes: { height: 200 } },
        { position, attributes: { spaceAbove: 16 } },
        { position, attributes: { height: 240 } },
      ];
      LayoutStyles.preview(editor.view, changes);
      const element = editor.view.nodeDOM(position) as HTMLElement;
      expect(element.style.getPropertyValue("--block-height")).toBe("240px");
      expect(element.style.getPropertyValue("--block-space-above")).toBe(
        "16px",
      );
      expect(editor.state.doc.eq(initialDoc)).toBe(true);

      LayoutStyles.commit(editor.view, { changes });
      expect(editor.state.doc.nodeAt(position)?.attrs).toMatchObject({
        height: 240,
        spaceAbove: 16,
      });
      const savedElement = editor.view.nodeDOM(position) as HTMLElement;
      expect(savedElement.style.getPropertyValue("--block-height")).toBe(
        "240px",
      );
      expect(savedElement.style.getPropertyValue("--block-space-above")).toBe(
        "16px",
      );
    } finally {
      editor.destroy();
    }
  });
});
