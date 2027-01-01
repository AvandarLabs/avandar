// @vitest-environment happy-dom
/** Checks undo of template edits after opening the plus above them. */
import { Editor } from "@tiptap/core";
import { undo, redo } from "@tiptap/pm/history";
import { afterEach, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { updateGadgetBlock } from "@/views/DataPageView/widgets/updateGadgetBlock";

const editors: Editor[] = [];
afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

describe("undo after the plus", () => {
  it.each(["paragraph", "gadget"] as const)(
    "restores a hint below a %s",
    (above) => {
      const page = {
        ...DataPageDocument.makeEmpty(),
        blocks: [
          above === "paragraph"
            ? {
                type: "paragraph" as const,
                id: "above",
                content: [{ type: "text" as const, text: "Above" }],
              }
            : {
                type: "gadget" as const,
                id: "above",
                kind: "sample",
                settings: { label: "Above" },
              },
          {
            type: "paragraph" as const,
            id: "hinted",
            content: [],
            hint: "Fill this",
          },
        ],
      };
      const editor = new Editor({
        element: document.createElement("div"),
        extensions: [
          ...createDataPageNodes(),
          DataPageUpkeep,
          createSlashMenuExtension(),
        ],
        content: DataPageEditorAdapter.toEditor(page),
      });
      editors.push(editor);
      const { view } = editor;
      const find = (id: string) => {
        return LayoutPages.find(view.state.doc, id);
      };
      view.dispatch(view.state.tr.insertText("Hello", find("hinted") + 1));
      AddLine.open(view, find("above"));
      AddLine.close({ view });
      undo(view.state, view.dispatch);
      expect(view.state.doc.nodeAt(find("hinted"))?.attrs.hint).toBe(
        "Fill this",
      );
      expect(view.state.doc.nodeAt(find("hinted"))?.textContent).toBe("");
      redo(view.state, view.dispatch);
      expect(view.state.doc.nodeAt(find("hinted"))?.attrs.hint).toBeNull();
      expect(view.state.doc.nodeAt(find("hinted"))?.textContent).toBe("Hello");
    },
  );
  it("restores chart settings below text", () => {
    const doc = LayoutPages.make(["above", "#chart"]);
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [
        ...createDataPageNodes(),
        DataPageUpkeep,
        createSlashMenuExtension(),
      ],
      content: doc.toJSON(),
    });
    editors.push(editor);
    const { view } = editor;
    const find = (id: string) => {
      return LayoutPages.find(view.state.doc, id);
    };
    updateGadgetBlock(editor, {
      id: "#chart",
      changes: { settings: { label: "Later" } },
    });
    AddLine.open(view, find("above"));
    AddLine.close({ view });
    undo(view.state, view.dispatch);
    expect(view.state.doc.nodeAt(find("#chart"))?.attrs.settings).toEqual({
      label: "#chart",
    });
    redo(view.state, view.dispatch);
    expect(view.state.doc.nodeAt(find("#chart"))?.attrs.settings).toEqual({
      label: "Later",
    });
  });
});
