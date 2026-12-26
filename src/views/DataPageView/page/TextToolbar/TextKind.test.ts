// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { TextKind } from "@/views/DataPageView/page/TextToolbar/TextKind";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(html: string): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: html,
  });
  editor.commands.selectAll();
  editors.push(editor);
  return editor;
}

const LINES = `<h2 data-tile-id="a">Fresno</h2><p data-tile-id="b">Kern</p>`;

describe("TextKind", () => {
  it("names the kind when every selected line has the same one", () => {
    expect(TextKind.getSelected(_open("<h2>A</h2><h2>B</h2>").state)).toBe(
      "heading2",
    );
    expect(TextKind.getSelected(_open(LINES).state)).toBe("mixed");
  });

  it("changes every selected line and keeps their ids", () => {
    const editor = _open(LINES);
    const { tr } = editor.state;
    TextKind.set(tr, "quote");
    editor.view.dispatch(tr);

    expect(editor.getJSON().content).toMatchObject([
      { type: "quote", attrs: { id: "a" } },
      { type: "quote", attrs: { id: "b" } },
    ]);
  });
});
