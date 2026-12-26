// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";

const editors: Editor[] = [];
afterEach(() => {
  return editors.splice(0).forEach((editor) => {
    expect(
      DataPageDocument.getStorageProblems(
        DataPageEditorAdapter.fromEditor(editor.getJSON()),
      ),
    ).toEqual([]);
    editor.destroy();
  });
});
function open(content: string): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content,
  });
  editors.push(editor);
  return editor;
}
it("wraps selected paragraphs as separate list items and lifts them again", () => {
  const editor = open("<p>one</p><p>two</p>");
  editor.commands.selectAll();
  editor.commands.toggleBulletList();
  expect(editor.getJSON().content).toMatchObject([
    {
      type: "bulletList",
      content: [{ type: "listItem" }, { type: "listItem" }],
    },
  ]);
  editor.commands.toggleBulletList();
  expect(
    editor.getJSON().content?.map((node) => {
      return node.type;
    }),
  ).toEqual(["paragraph", "paragraph"]);
});
it("converts the entire list when changing list kind", () => {
  const editor = open("<ul><li><p>one</p></li><li><p>two</p></li></ul>");
  editor.commands.setTextSelection(3);
  editor.commands.toggleOrderedList();
  expect(editor.getJSON().content).toMatchObject([
    {
      type: "orderedList",
      content: [{ type: "listItem" }, { type: "listItem" }],
    },
  ]);
});
it("lifts two selected list items one level with Shift-Tab", () => {
  const editor = open(
    "<ul><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li></ul>",
  );
  editor.commands.setTextSelection({ from: 3, to: 11 });
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }),
  );
  expect(
    editor.getJSON().content?.map((node) => {
      return node.type;
    }),
  ).toEqual(["paragraph", "paragraph", "bulletList"]);
  expect(editor.state.doc.textContent).toBe("onetwothree");
});
it("wraps lines on either side of a gadget in separate lists", () => {
  const editor = open("<p>one</p><p>two</p>");
  editor.commands.insertContentAt(5, {
    type: "gadget",
    attrs: { id: "map", kind: "map", settings: {} },
  });
  editor.commands.selectAll();
  editor.commands.toggleBulletList();
  expect(
    editor.getJSON().content?.map((node) => {
      return node.type;
    }),
  ).toEqual(["bulletList", "gadget", "bulletList"]);
});
it("lifts two selected nested items one level with Shift-Tab", () => {
  const editor = open(
    "<ul><li><p>parent</p><ul><li><p>one</p></li><li><p>two</p></li></ul></li></ul>",
  );
  let from = 0;
  let to = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === "one") {
      from = pos;
    }
    if (node.isText && node.text === "two") {
      to = pos + 3;
    }
  });
  editor.commands.setTextSelection({ from, to });
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }),
  );
  expect(
    editor.getJSON().content?.[0]?.content?.map((node) => {
      return "content" in node
        ? node.content?.[0]?.content?.[0]?.text
        : undefined;
    }),
  ).toEqual(["parent", "one", "two"]);
});
it("wraps selected lines using the bullet-list shortcut", () => {
  const editor = open("<p>one</p><p>two</p>");
  editor.commands.selectAll();
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "8",
      code: "Digit8",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
    }),
  );
  expect(editor.getJSON().content).toMatchObject([
    {
      type: "bulletList",
      content: [{ type: "listItem" }, { type: "listItem" }],
    },
  ]);
});
