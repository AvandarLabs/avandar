// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import { expect, it, vi } from "vitest";
import { createDataPageExtensions } from "@/views/DataPageView/editor/createDataPageExtensions/createDataPageExtensions";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { createWidgetHostRegistry } from "@/views/DataPageView/widgets/createWidgetHostRegistry/createWidgetHostRegistry";
import type { EditorOptions, JSONContent } from "@tiptap/core";

function _openEditor(options: Pick<EditorOptions, "content" | "editable">) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    ...options,
    element,
    extensions: createDataPageExtensions({
      interactions: createPageInteractions(),
      onEnterGadget: () => {
        return false;
      },
      onEnterTitle: () => {},
      widgetHosts: createWidgetHostRegistry(),
    }),
  });
  return {
    editor,
    element,
    close: () => {
      editor.destroy();
      element.remove();
    },
  };
}

function _hintedLines(count: number): JSONContent {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        attrs: { id: "start" },
        content: [{ type: "text", text: "Start" }],
      },
      ...Array.from({ length: count }, (_, index) => {
        return {
          type: "paragraph",
          attrs: { id: `line-${index}`, hint: "Say why" },
        };
      }),
    ],
  };
}

function _countChildLookups(count: number): number {
  const { editor, element, close } = _openEditor({
    content: _hintedLines(count),
    editable: true,
  });
  const child = vi.spyOn(Fragment.prototype, "child");
  try {
    editor.view.dispatch(editor.state.tr.insertText("x", 2));
    const hints = element.querySelectorAll('[data-placeholder="Say why"]');
    expect(hints).toHaveLength(count);
    return child.mock.calls.length;
  } finally {
    child.mockRestore();
    close();
  }
}

it("keeps child lookups linear as blank hinted lines double", () => {
  const counts = [200, 400, 800].map(_countChildLookups);
  const message = `Child lookups at 200/400/800 lines: ${counts}`;
  expect(counts[1], message).toBeLessThan(3 * counts[0]!);
  expect(counts[2], message).toBeLessThan(3 * counts[1]!);
});

it("removes placeholders while editing is disabled", () => {
  const { editor, element, close } = _openEditor({
    content: _hintedLines(1),
    editable: false,
  });
  try {
    const selector = "[data-placeholder], .is-empty, .is-editor-empty";
    expect(element.querySelectorAll(selector)).toHaveLength(0);
    editor.setEditable(true);
    expect(
      element.querySelector('[data-placeholder="Say why"]')?.localName,
    ).toBe("p");
    editor.setEditable(false);
    expect(element.querySelectorAll(selector)).toHaveLength(0);
  } finally {
    close();
  }
});

it("prompts on an empty page before the editor has focus", () => {
  const { element, close } = _openEditor({
    content: { type: "doc", content: [{ type: "paragraph" }] },
    editable: true,
  });
  try {
    const line = element.querySelector("p.is-empty.is-editor-empty");
    expect(line?.getAttribute("data-placeholder")).toBe(
      "Write, or press / to add something",
    );
  } finally {
    close();
  }
});

it("only prompts on the focused empty line of a page in progress", () => {
  const { editor, element, close } = _openEditor({
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Start" }] },
        { type: "heading", attrs: { level: 4 } },
        { type: "quote" },
      ],
    },
    editable: true,
  });
  try {
    const heading = element.querySelector("h5.is-empty");
    const quote = element.querySelector("blockquote.is-empty");
    const headingCaret = editor.state.doc.child(0).nodeSize + 1;
    editor.commands.setTextSelection(headingCaret);
    expect(heading?.getAttribute("data-placeholder")).toBe("");
    editor.view.dom.focus();
    expect(heading?.getAttribute("data-placeholder")).toBe("Heading");
    expect(quote?.getAttribute("data-placeholder")).toBe("");
    editor.commands.setTextSelection(headingCaret + 2);
    expect(heading?.getAttribute("data-placeholder")).toBe("");
    expect(quote?.getAttribute("data-placeholder")).toBe("Quote");
    editor.view.dom.blur();
    expect(quote?.getAttribute("data-placeholder")).toBe("");
  } finally {
    close();
  }
});

it("shows hints on empty lines until someone writes in them", () => {
  const { editor, element, close } = _openEditor({
    editable: true,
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
              content: [
                { type: "paragraph" },
                {
                  type: "orderedList",
                  content: [
                    {
                      type: "listItem",
                      attrs: { hint: "Detail" },
                      content: [{ type: "paragraph" }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  });
  try {
    editor.commands.setTextSelection(2);
    const paragraphs = element.querySelectorAll("p");
    expect(paragraphs[1]?.getAttribute("data-placeholder")).toBe("Say why");
    expect(paragraphs[2]?.getAttribute("data-placeholder")).toBe("");
    expect(paragraphs[3]?.getAttribute("data-placeholder")).toBe("Point");
    expect(paragraphs[4]?.getAttribute("data-placeholder")).toBe("Detail");

    const hintedParagraph = editor.state.doc.child(0).nodeSize + 1;
    editor.view.dispatch(editor.state.tr.insertText("x", hintedParagraph));
    expect(editor.state.doc.child(1).attrs.hint).toBeNull();
    expect(element.querySelector('p[data-placeholder="Say why"]')).toBeNull();

    let listPosition = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "listItem" && node.attrs.hint === "Point") {
        listPosition = pos;
      }
    });
    editor.commands.setTextSelection(listPosition + 2);
    expect(
      element.querySelector("li p")?.getAttribute("data-placeholder"),
    ).toBe("Point");
    editor.commands.insertContent("x");
    expect(editor.state.doc.nodeAt(listPosition)?.attrs.hint).toBeNull();
    expect(
      element.querySelector("li p")?.getAttribute("data-placeholder"),
    ).toBeNull();
    expect(
      element.querySelector('ol p[data-placeholder="Detail"]'),
    ).not.toBeNull();
  } finally {
    close();
  }
});
