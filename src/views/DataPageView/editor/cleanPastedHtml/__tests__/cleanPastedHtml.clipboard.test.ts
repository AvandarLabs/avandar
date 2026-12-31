// @vitest-environment happy-dom
import { Editor, getSchema } from "@tiptap/core";
import { DOMParser as EditorDOMParser } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";

function _paste(html: string) {
  const element = document.createElement("div");
  element.innerHTML = cleanPastedHtml(html);
  return DataPageEditorAdapter.fromEditor(
    EditorDOMParser.fromSchema(getSchema(createDataPageNodes()))
      .parse(element)
      .toJSON(),
  ).blocks;
}

function _editor(level: number): Editor {
  return new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { id: "heading", level, align: "center", spaceAbove: 16 },
          content: [{ type: "text", text: "Hello  world" }],
        },
        {
          type: "paragraph",
          attrs: { id: "paragraph" },
          content: [{ type: "text", text: "world" }],
        },
      ],
    },
    editorProps: { transformPastedHTML: cleanPastedHtml },
  });
}

describe("clipboard HTML", () => {
  it.each([1, 2, 3, 4])("copies heading level %s with fields", (level) => {
    const editor = _editor(level);
    const { doc } = editor.state;
    const { dom } = editor.view.serializeForClipboard(
      doc.slice(0, doc.child(0).nodeSize),
    );
    editor.commands.setTextSelection(doc.content.size - 1);
    editor.view.pasteHTML(dom.innerHTML);
    const blocks = DataPageEditorAdapter.fromEditor(editor.getJSON()).blocks;
    expect(blocks[0]).toMatchObject({ type: "heading" });
    expect(blocks[2]).toMatchObject({
      type: "heading",
      level,
      align: "center",
      spaceAbove: 16,
      content: [{ type: "text", text: "Hello  world" }],
    });
    if (blocks[0]?.type === "heading" && blocks[2]?.type === "heading") {
      expect(blocks[2].id).not.toBe(blocks[0].id);
    }
    editor.destroy();
  });

  it.each([false, true])(
    "preserves a Windows wrapped selection, partial=%s",
    (partial) => {
      const editor = _editor(4);
      const { doc } = editor.state;
      const { dom } = editor.view.serializeForClipboard(
        partial ? doc.slice(1, 6) : doc.slice(0, doc.child(0).nodeSize),
      );
      editor.commands.setTextSelection(doc.content.size - 1);
      editor.view.pasteHTML(
        `<html>\r\n<body>\r\n<!--StartFragment-->${dom.innerHTML}<!--EndFragment-->\r\n</body></html>`,
      );
      expect(editor.state.doc.childCount).toBe(partial ? 2 : 3);
      expect(editor.state.doc.lastChild?.textContent).toBe(
        partial ? "worldHello" : "Hello  world",
      );
      editor.destroy();
    },
  );

  it("separates words in captions and table cells", () => {
    const blocks = _paste(
      "<table><caption>First<br>Last</caption><tr><td>One<div>Two</div>Three</td><td>a<blockquote>b</blockquote>c</td><td><pre>1</pre><ul><li>2</li></ul></td><td></td></tr></table>",
    );
    expect(JSON.stringify(blocks)).toContain("First Last");
    const cleaned = document.createElement("div");
    cleaned.innerHTML = cleanPastedHtml(
      "<table><tr><td>One<div>Two</div>Three</td><td>a<blockquote>b</blockquote>c</td><td><pre>1</pre><ul><li>2</li></ul></td><td></td></tr></table>",
    );
    expect(cleaned.textContent).toBe("One Two Three\ta b c\t1 2\t");
    expect(
      JSON.stringify(
        _paste(
          "<table><tr><td>12<div>34</div></td><td>Total<p>34</p></td></tr></table>",
        ),
      ),
    ).toContain("12 34\\tTotal 34");
  });

  it.each(["h5", "h6"])("converts an external %s to level four", (tag) => {
    expect(_paste(`<${tag}>Notes</${tag}>`)[0]).toMatchObject({
      type: "heading",
      level: 4,
    });
  });

  it.each([
    "<ul><li><blockquote><p>abc</p></blockquote></li></ul>",
    "<ul><li><p>a</p><blockquote><p>q</p></blockquote></li></ul>",
    "<blockquote><ul><li><p>a</p><p>b</p></li></ul></blockquote>",
  ])("keeps quote and list text without empty blocks: %s", (html) => {
    const json = JSON.stringify(_paste(html));
    expect(json).not.toContain('"content":[]');
    expect(json).toContain('"type":"list"');
    expect(json).toContain('"text":"a');
  });

  it("preserves paragraphs in quotes inside list items", () => {
    const blocks = _paste(
      "<ul><li><blockquote><p><strong>a</strong></p><p><em>b</em></p></blockquote></li></ul>",
    );
    const json = JSON.stringify(blocks);
    expect(json).not.toContain('"content":[]');
    expect(json).toContain('"text":"a"');
    expect(json).toContain('"text":"b"');
    expect(json).toContain('"bold"');
    expect(json).toContain('"italic"');
  });
});
