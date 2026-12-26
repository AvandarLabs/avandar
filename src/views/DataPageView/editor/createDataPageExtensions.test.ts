// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/WidgetHostRegistry/WidgetHostRegistry";
import type { DataPageExtensionsContext } from "@/views/DataPageView/editor/createDataPageExtensions";

it("shows hints on blank lines away from the caret and in list items", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const context: DataPageExtensionsContext = {
    onEnterGadget: () => {
      return false;
    },
    onEnterTitle: () => {},
    widgetHosts: createWidgetHostRegistry(),
  };
  const editor = new Editor({
    element,
    extensions: createDataPageExtensions(context),
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Start" }] },
        { type: "paragraph", attrs: { hint: "Say why" } },
        { type: "paragraph" },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              attrs: { hint: "Point" },
              content: [{ type: "paragraph" }],
            },
          ],
        },
      ],
    },
  });
  editor.commands.setTextSelection(2);
  const paragraphs = element.querySelectorAll("p");
  expect(paragraphs[1]?.getAttribute("data-placeholder")).toBe("Say why");
  expect(paragraphs[2]?.getAttribute("data-placeholder")).toBe("");
  expect(paragraphs[3]?.getAttribute("data-placeholder")).toBe("Point");
  let listPosition = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "listItem") {
      listPosition = pos + 2;
    }
  });
  editor.commands.setTextSelection(listPosition);
  expect(element.querySelector("li p")?.getAttribute("data-placeholder")).toBe(
    "Point",
  );
  editor.destroy();
  element.remove();
});
