import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { isBlankPage } from "./isBlankPage";

describe("isBlankPage", () => {
  it.each([
    [{ type: "paragraph" }, true],
    [{ type: "paragraph", content: [{ type: "text", text: " " }] }, false],
    [{ type: "paragraph", attrs: { hint: "Write here" } }, false],
    [{ type: "heading", attrs: { level: 1 } }, false],
  ])("recognizes the body %j", (block, expected) => {
    const editor = new Editor({
      extensions: createDataPageNodes(),
      content: { type: "doc", content: [block] },
    });
    expect(isBlankPage(editor.state.doc)).toBe(expected);
    editor.destroy();
  });
  it("rejects two empty lines", () => {
    const editor = new Editor({
      extensions: createDataPageNodes(),
      content: {
        type: "doc",
        content: [{ type: "paragraph" }, { type: "paragraph" }],
      },
    });
    expect(isBlankPage(editor.state.doc)).toBe(false);
    editor.destroy();
  });
});

it("ignores header and width but rejects a gadget", () => {
  const editor = new Editor({
    extensions: createDataPageNodes(),
    content: {
      type: "doc",
      attrs: {
        header: { title: "Title", cover: { picture: null, alt: "" } },
        style: { width: "full" },
      },
      content: [{ type: "paragraph" }],
    },
  });
  expect(isBlankPage(editor.state.doc)).toBe(true);
  editor.commands.setContent({
    type: "doc",
    content: [{ type: "gadget", attrs: { kind: "chart" } }],
  });
  expect(isBlankPage(editor.state.doc)).toBe(false);
  editor.destroy();
});
