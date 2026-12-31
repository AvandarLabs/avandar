import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { CanvasPaste } from "@/views/DataPageView/editor/CanvasPaste/CanvasPaste";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import type { JSONContent } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const editors: Editor[] = [];

afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _line(text: string): JSONContent {
  return {
    type: "paragraph",
    content: text ? [{ type: "text", text }] : [],
  };
}

function _list(...texts: string[]): JSONContent {
  return {
    type: "bulletList",
    content: texts.map((text) => {
      return { type: "listItem", content: [_line(text)] };
    }),
  };
}

function _item({
  y,
  content,
}: {
  y: number;
  content: JSONContent[];
}): JSONContent {
  return { type: "canvasItem", attrs: { y }, content };
}

function _column(content: JSONContent[]): JSONContent {
  return { type: "column", attrs: { width: 600 }, content };
}

function _makePage(): JSONContent {
  return {
    type: "doc",
    content: [
      {
        type: "canvasArea",
        content: [
          _item({
            y: 0,
            content: [
              _line("alpha"),
              _line("omega"),
              _list("uno", "dos"),
              _line("tail"),
            ],
          }),
          _item({ y: 200, content: [_line("beta")] }),
          _item({ y: 400, content: [_line("")] }),
        ],
      },
      {
        type: "row",
        content: [
          _column([
            _line("gamma"),
            _line("kappa"),
            _list("tres", "cuatro"),
            _line("coda"),
          ]),
          _column([_line("delta")]),
        ],
      },
      {
        type: "container",
        attrs: { surface: "info" },
        content: [_line("note")],
      },
      _line("end"),
    ],
  };
}

/**
 * A canvas area with a written item, another one and a blank one, then two
 * columns, a callout and a last line.
 */
export function createEditor(): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      DataPageUpkeep,
      BlockGuards,
      CanvasPaste,
    ],
    content: _makePage(),
    // The app cleans whatever is pasted, its own copies too.
    editorProps: { transformPastedHTML: cleanPastedHtml },
  });
  editors.push(editor);
  return editor;
}

/** Where a character is. A blank `text` finds the blank line. */
export function findPosition(options: {
  editor: Editor;
  text: string;
  offset: number;
}): number {
  const { editor, text, offset } = options;
  let found = -1;
  editor.state.doc.descendants((node, position) => {
    const isMatch = text
      ? node.isTextblock && node.textContent === text
      : node.type.name === "paragraph" && node.content.size === 0;
    if (found < 0 && isMatch) {
      found = position + 1 + offset;
    }
  });
  return found;
}

/** A place in a line: its text and how many characters in. */
type Place = readonly [text: string, offset: number];
/** Two positions that define a text selection. */
export type TextRange = readonly [from: Place, to: Place];

/** Selects text between two places in the editor. */
export function select({
  editor,
  range: [from, to],
}: {
  editor: Editor;
  range: TextRange;
}): void {
  editor.commands.setTextSelection({
    from: findPosition({ editor, text: from[0], offset: from[1] }),
    to: findPosition({ editor, text: to[0], offset: to[1] }),
  });
}

/** Selects the whole block that starts at `position`. */
export function selectBlock({
  editor,
  position,
}: {
  editor: Editor;
  position: number;
}): void {
  editor.view.dispatch(
    editor.state.tr.setSelection(
      NodeSelection.create(editor.state.doc, position),
    ),
  );
}

/** Copies or cuts as someone does, and returns the copied HTML. */
export function take({
  editor,
  type,
}: {
  editor: Editor;
  type: "copy" | "cut";
}): string {
  const clipboardData = new DataTransfer();
  editor.view.dom.dispatchEvent(
    new ClipboardEvent(type, { clipboardData, cancelable: true }),
  );
  return clipboardData.getData("text/html");
}

/** What a page holds, with each line as its text. */
function _outline(node: ProseMirrorNode): unknown {
  if (node.isTextblock) {
    return node.textContent;
  }
  const content = node.children.map(_outline);
  return node.type.name === "paragraph" || node.type.name === "doc"
    ? content
    : { [node.type.name]: content };
}

/** Describes the contents of each canvas item. */
export function itemsOf(editor: Editor): unknown[] {
  return editor.state.doc.firstChild!.children.map((item) => {
    return item.children.map(_outline);
  });
}

/** Describes the contents of each column. */
export function columnsOf(editor: Editor): unknown[] {
  return editor.state.doc.child(1).children.map((column) => {
    return column.children.map(_outline);
  });
}

/** Lists the top-level block types. */
export function blockNames(editor: Editor): string[] {
  return editor.state.doc.children.map((node) => {
    return node.type.name;
  });
}
