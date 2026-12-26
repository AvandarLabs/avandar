// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { setTextLink } from "@/views/DataPageView/page/TextToolbar/setTextLink";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _open(): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: '<p><a href="https://old.example">one two three</a></p>',
  });
  editors.push(editor);
  return editor;
}

describe("setTextLink", () => {
  it.each([
    ["changes", "https://new.example"],
    ["removes", undefined],
  ])("%s only the selected part of a link", (_action, href) => {
    const editor = _open();
    editor.commands.setTextSelection({ from: 5, to: 8 });
    setTextLink(editor, href);
    const parts = editor.getJSON().content?.[0]?.content;
    expect(parts).toMatchObject([
      {
        text: "one ",
        marks: [{ type: "link", attrs: { href: "https://old.example" } }],
      },
      href
        ? { text: "two", marks: [{ type: "link", attrs: { href } }] }
        : { text: "two", type: "text" },
      {
        text: " three",
        marks: [{ type: "link", attrs: { href: "https://old.example" } }],
      },
    ]);
    if (!href) {
      expect(parts?.[1]?.marks).toBeUndefined();
    }
  });

  it.each([["changes", "https://new.example"], ["removes", undefined]])(
    "%s the whole link when the caret is inside it",
    (_action, href) => {
      const editor = _open();
      editor.commands.setTextSelection(5);
      setTextLink(editor, href);
      if (href) {
        expect(editor.getHTML()).toContain('href="https://new.example"');
      } else {
        expect(editor.getHTML()).toBe("<p>one two three</p>");
      }
      expect(editor.getHTML()).not.toContain('href="https://old.example"');
    },
  );
});
