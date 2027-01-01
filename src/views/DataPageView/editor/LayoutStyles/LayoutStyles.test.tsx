/** Checks the sizes shown and saved by layout changes. */
import { Editor } from "@tiptap/core";
import type { DecorationSet } from "@tiptap/pm/view";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles/LayoutStyles";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";

describe("LayoutStyles", () => {
  it("marks a wide page block and removes the mark when turned off", () => {
    const doc = LayoutPages.make(["#a"]);
    const position = LayoutPages.find(doc, "#a");
    const editor = new Editor({ element: document.createElement("div"), extensions: [...createDataPageNodes(), LayoutStyles.extension], content: doc.toJSON() });
    try {
      LayoutStyles.commit(editor.view, { changes: [{ position, attributes: { wide: true } }] });
      expect(editor.view.nodeDOM(position)).toHaveAttribute("data-page-wide");
      LayoutStyles.commit(editor.view, { changes: [{ position, attributes: { wide: null } }] });
      expect(editor.view.nodeDOM(position)).not.toHaveAttribute("data-page-wide");
    } finally { editor.destroy(); }
  });

  it("decorates only a wide block directly on the page", () => {
    const doc = LayoutPages.make(["#a", { row: [["#b", "inside"], ["c"]] }]);
    const editor = new Editor({ element: document.createElement("div"), extensions: [...createDataPageNodes(), LayoutStyles.extension], content: doc.toJSON() });
    try {
      const pagePosition = LayoutPages.find(editor.state.doc, "#a");
      const nestedPosition = LayoutPages.find(editor.state.doc, "#b");
      LayoutStyles.commit(editor.view, { changes: [
        { position: pagePosition, attributes: { wide: true } },
        { position: nestedPosition, attributes: { wide: true } },
      ] });
      const plugin = editor.state.plugins.find((candidate) => { return candidate.props.decorations !== undefined; })!;
      const decorations = plugin.props.decorations!.call(plugin, editor.state)! as DecorationSet;
      const page = decorations.find(pagePosition, pagePosition + 1);
      const nested = decorations.find(nestedPosition, nestedPosition + 1);
      expect(page.some((decoration) => { return (decoration as unknown as { type: { attrs: Record<string, string> } }).type.attrs["data-page-wide"] === ""; })).toBe(true);
      expect(nested.some((decoration) => { return (decoration as unknown as { type: { attrs: Record<string, string> } }).type.attrs["data-page-wide"] === ""; })).toBe(false);
      expect(editor.state.doc.nodeAt(nestedPosition)?.attrs.wide).toBe(true);
      const intoColumn = editor.state.tr;
      expect(BlockMoves.moveBlock(intoColumn, { from: pagePosition, target: { type: "insert", position: nestedPosition } })).toBe(true);
      editor.view.dispatch(intoColumn);
      const inColumn = LayoutPages.find(editor.state.doc, "#a");
      expect(editor.state.doc.nodeAt(inColumn)?.attrs.wide).toBe(true);
      const columnDecorations = plugin.props.decorations!.call(plugin, editor.state)! as DecorationSet;
      expect(columnDecorations.find(inColumn, inColumn + 1).some((decoration) => { return (decoration as unknown as { type: { attrs: Record<string, string> } }).type.attrs["data-page-wide"] === ""; })).toBe(false);
      const ontoPage = editor.state.tr;
      expect(BlockMoves.moveBlock(ontoPage, { from: inColumn, target: { type: "insert", position: 0 } })).toBe(true);
      editor.view.dispatch(ontoPage);
      const backOnPage = LayoutPages.find(editor.state.doc, "#a");
      expect(editor.state.doc.nodeAt(backOnPage)?.attrs.wide).toBe(true);
      const movedDecorations = plugin.props.decorations!.call(plugin, editor.state)! as DecorationSet;
      expect(movedDecorations.find(backOnPage, backOnPage + 1).some((decoration) => { return (decoration as unknown as { type: { attrs: Record<string, string> } }).type.attrs["data-page-wide"] === ""; })).toBe(true);
    } finally { editor.destroy(); }
  });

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
