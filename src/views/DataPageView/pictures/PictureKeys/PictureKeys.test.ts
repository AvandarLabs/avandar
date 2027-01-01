// @vitest-environment happy-dom
import { Editor, Node } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { expect, it } from "vitest";
import { PictureKeys } from "./PictureKeys";

it("moves Tab from a selected picture to its first control", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: [
      Node.create({ name: "text", group: "inline" }),
      Node.create({ name: "doc", topNode: true, content: "image+" }),
      Node.create({
        name: "image",
        atom: true,
        group: "block",
        renderHTML: () => {
          return ["div", ["button", "Choose"]];
        },
      }),
      PictureKeys,
    ],
    content: { type: "doc", content: [{ type: "image" }] },
  });
  try {
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
    );
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
    expect(document.activeElement).toBe(element.querySelector("button"));
  } finally {
    editor.destroy();
    element.remove();
  }
});

it("moves Enter from a lone canvas item to its picture control", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: [
      Node.create({ name: "text", group: "inline" }),
      Node.create({ name: "doc", topNode: true, content: "canvasItem+" }),
      Node.create({
        name: "canvasItem",
        content: "image",
        group: "block",
        renderHTML: () => {
          return ["div", 0];
        },
      }),
      Node.create({
        name: "image",
        atom: true,
        group: "block",
        renderHTML: () => {
          return ["div", ["button", "Choose"]];
        },
      }),
      PictureKeys,
    ],
    content: {
      type: "doc",
      content: [{ type: "canvasItem", content: [{ type: "image" }] }],
    },
  });
  try {
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
    );
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(document.activeElement).toBe(element.querySelector("button"));
  } finally {
    editor.destroy();
    element.remove();
  }
});
