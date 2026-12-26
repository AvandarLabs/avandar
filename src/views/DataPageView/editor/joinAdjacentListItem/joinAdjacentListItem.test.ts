// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";

const editors: Editor[] = [];
afterEach(() => {
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

it.each([
  ["bulletList", "Backspace", 10],
  ["bulletList", "Delete", 6],
  ["orderedList", "Backspace", 10],
  ["orderedList", "Delete", 6],
] as const)(
  "joins adjacent items in a %s with %s and undoes the join",
  (type, key, position) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), DataPageUpkeep, BlockGuards],
      content: {
        type: "doc",
        content: [
          {
            type,
            content: ["one", "two", "three"].map((text) => {
              return {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [
                      {
                        type: "text",
                        text,
                        ...(text === "two"
                          ? { marks: [{ type: "bold" }] }
                          : {}),
                      },
                    ],
                  },
                ],
              };
            }),
          },
        ],
      },
    });
    editors.push(editor);
    editor.commands.setTextSelection(position);
    const event = new KeyboardEvent("keydown", { key });
    editor.view.someProp("handleKeyDown", (handler) => {
      return handler(editor.view, event);
    });
    const list = editor.state.doc.firstChild!;
    expect(list.childCount).toBe(2);
    expect(list.child(0).textContent).toBe("onetwo");
    expect(list.child(0).firstChild!.child(1).marks[0]?.type.name).toBe("bold");
    expect(editor.state.selection.$from.parentOffset).toBe(3);
    editor.commands.undo();
    expect(editor.state.doc.firstChild!.childCount).toBe(3);
  },
);
