import { cleanup, renderHook } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { PluginKey } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { useDataPageEditor } from "@/views/DataPageView/page/useDataPageEditor";
import { replaceDataPage } from "./replaceDataPage";

const ORIGINAL: DataPageDocument.T = {
  ...DataPageDocument.makeEmpty(),
  header: { title: "Original" },
  blocks: [
    {
      type: "paragraph",
      id: "original",
      content: [{ type: "text", text: "Before" }],
    },
  ],
};

const TEMPLATE: DataPageDocument.T = {
  ...ORIGINAL,
  header: { title: "Article title" },
  blocks: [
    {
      type: "paragraph",
      id: "template",
      content: [{ type: "text", text: "After" }],
    },
  ],
};

const editors: Editor[] = [];

afterEach(() => {
  cleanup();
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(): Editor {
  const content = DataPageEditorAdapter.toEditor(ORIGINAL);
  const editor = new Editor({
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: { ...content, attrs: { ...content.attrs, pageType: "dashboard" } },
  });
  editor.registerPlugin(
    AddLine.createPlugin({
      pluginKey: new PluginKey(),
      isSearch: (query) => {
        return query === "he";
      },
    }),
  );
  editors.push(editor);
  return editor;
}

describe("replaceDataPage", () => {
  it("opens with the loaded type and leaves it out of the saved document", () => {
    const { result } = renderHook(() => {
      return useDataPageEditor({
        document: ORIGINAL,
        pageType: "donor_report",
        ariaLabel: "Page content",
        isReadOnly: false,
        onEnterTitle: () => {},
        pictureFiles: { dataPageId: undefined, expectedAccountId: undefined },
      });
    });
    const { editor } = result.current;
    expect(getDataPageAttribute(editor.state, "pageType")).toBe("donor_report");
    expect(DataPageEditorAdapter.fromEditor(editor.getJSON())).toStrictEqual(
      ORIGINAL,
    );
  });

  it("undoes and redoes the replacement document and type together", () => {
    const editor = _open();
    const before = editor.getJSON();
    replaceDataPage(editor, TEMPLATE, { pageType: "article" });
    expect(getDataPageAttribute(editor.state, "pageType")).toBe("article");
    expect(DataPageEditorAdapter.fromEditor(editor.getJSON())).toEqual(
      TEMPLATE,
    );
    const after = editor.getJSON();

    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    expect(redo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.getJSON()).toEqual(after);
  });

  it("keeps the type when replacing only the document", () => {
    const editor = _open();
    replaceDataPage(editor, TEMPLATE);
    expect(getDataPageAttribute(editor.state, "pageType")).toBe("dashboard");
    expect(DataPageEditorAdapter.fromEditor(editor.getJSON())).toEqual(
      TEMPLATE,
    );
  });

  it.each(["", "he"])(
    "undoes the title and type before the previous edit with plus search %j",
    (query) => {
      const editor = _open();
      const beforeEdit = editor.getJSON();
      editor.view.dispatch(editor.state.tr.insertText("!", 7));
      const beforePlus = editor.getJSON();
      AddLine.open(editor.view, 0);
      if (query.length > 0) {
        editor.view.dispatch(editor.state.tr.insertText(query));
      }
      expect(editor.state.doc.textContent).toBe(`Before!/${query}`);

      replaceDataPage(editor, TEMPLATE, { pageType: "article" });
      expect(undo(editor.state, editor.view.dispatch)).toBe(true);
      expect(editor.getJSON()).toEqual(beforePlus);
      expect(undo(editor.state, editor.view.dispatch)).toBe(true);
      expect(editor.getJSON()).toEqual(beforeEdit);
    },
  );
});
