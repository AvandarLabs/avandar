// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";

function open(content: string): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: "<p></p>",
  });
  editor.commands.insertContent(content);
  return editor;
}

it.each([
  ["9007199254740992", null],
  ["100000000000000000000", null],
  ["0", 0],
  ["5", 5],
])("bounds HTML list start %s", (start, expected) => {
  const editor = open(`<ol start="${start}"><li>One</li></ol>`);
  const list = editor.getJSON().content?.find((node) => {
    return node.type === "orderedList";
  });
  expect(list?.attrs?.start).toBe(expected);
  expect(
    DataPageDocument.getStorageProblems(
      DataPageEditorAdapter.fromEditor(editor.getJSON()),
    ),
  ).toEqual([]);
  editor.destroy();
});
it.each([
  "",
  ` data-page-kind='""'`,
  ` data-page-kind="not-json"`,
  ` data-page-kind="123"`,
  ` data-page-kind='"mystery"'`,
])("preserves text in invalid gadget markup %s", (attrs) => {
  const editor = open(`<div data-page-gadget${attrs}>Other text</div>`);
  expect(editor.state.doc.textContent).toContain("Other text");
  expect(
    editor.getJSON().content?.some((node) => {
      return node.type === "gadget";
    }),
  ).toBe(false);
  editor.destroy();
});
it("flattens excess nested lists while preserving text", () => {
  const html =
    Array.from({ length: 102 }, (_, index) => {
      return `<ul><li><p>${index},</p>`;
    }).join("") + "</li></ul>".repeat(102);
  const editor = open(html);
  let depth = 0;
  let maxDepth = 0;
  function visit(node: typeof editor.state.doc): void {
    if (node.type.name === "bulletList") {
      depth++;
      maxDepth = Math.max(maxDepth, depth);
    }
    node.forEach(visit);
    if (node.type.name === "bulletList") {
      depth--;
    }
  }
  visit(editor.state.doc);
  expect(maxDepth).toBe(101);
  expect(editor.state.doc.textContent).toBe(
    Array.from({ length: 102 }, (_, index) => {
      return `${index},`;
    }).join(""),
  );
  expect(
    DataPageDocument.getStorageProblems(
      DataPageEditorAdapter.fromEditor(editor.getJSON()),
    ),
  ).toEqual([]);
  editor.destroy();
});

it("retains a readable sample gadget", () => {
  const editor = open(
    `<div data-page-gadget data-page-kind='"sample"' data-page-settings="{}"></div>`,
  );
  expect(editor.getJSON().content).toMatchObject([
    { type: "gadget", attrs: { kind: "sample", settings: {} } },
  ]);
  editor.destroy();
});
it("bounds a pasted list at its destination depth", () => {
  const nested = ({ count, prefix }: { count: number; prefix: string }) => {
    return (
      Array.from({ length: count }, (_, index) => {
        return `<ul><li><p>${prefix}${index},</p>`;
      }).join("") + "</li></ul>".repeat(count)
    );
  };
  const editor = open(nested({ count: 50, prefix: "a" }));
  let position = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === "a49,") {
      position = pos + node.nodeSize;
    }
  });
  editor.commands.setTextSelection(position);
  editor.commands.insertContent(nested({ count: 60, prefix: "b" }));
  let max = 0;
  const visit = ({
    node,
    depth,
  }: {
    node: typeof editor.state.doc;
    depth: number;
  }): void => {
    const nextDepth = depth + Number(node.type.name === "bulletList");
    max = Math.max(max, nextDepth);
    node.forEach((child) => {
      visit({ node: child, depth: nextDepth });
    });
  };
  visit({ node: editor.state.doc, depth: 0 });
  expect(max).toBe(101);
  expect(editor.state.doc.textContent).toBe(
    Array.from({ length: 50 }, (_, i) => {
      return `a${i},`;
    }).join("") +
      Array.from({ length: 60 }, (_, i) => {
        return `b${i},`;
      }).join(""),
  );
  expect(
    DataPageDocument.getStorageProblems(
      DataPageEditorAdapter.fromEditor(editor.getJSON()),
    ),
  ).toEqual([]);
  editor.destroy();
});
it("refuses to indent past the storage depth", () => {
  const html =
    "<ul><li><p>parent</p>".repeat(100) +
    "<ul><li><p>first</p></li><li><p>second</p></li></ul>" +
    "</li></ul>".repeat(100);
  const editor = open(html);
  let position = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === "second") {
      position = pos;
    }
  });
  editor.commands.setTextSelection(position);
  const before = editor.getJSON();
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
  );
  expect(editor.getJSON()).toEqual(before);
  editor.destroy();
});
it.each([
  ["9007199254740992", null, false],
  ["1", null, true],
  ["3", 3, true],
  ["0", 0, true],
] as const)("bounds typed list marker %s", (marker, start, isList) => {
  const editor = open("");
  Array.from(`${marker}. `).forEach((character) => {
    const { view } = editor;
    const { from, to } = view.state.selection;
    const handled = view.someProp("handleTextInput", (handler) => {
      return handler(view, from, to, character, () => {
        return view.state.tr.insertText(character, from, to);
      });
    });
    if (!handled) {
      view.dispatch(view.state.tr.insertText(character, from, to));
    }
  });
  expect(editor.getJSON().content?.[0]?.type).toBe(
    isList ? "orderedList" : "paragraph",
  );
  if (isList) {
    expect(editor.getJSON().content?.[0]?.attrs?.start).toBe(start);
  } else {
    expect(editor.state.doc.textContent).toBe(`${marker}. `);
  }
  editor.destroy();
});
it("preserves 101 list levels at the storage limit", () => {
  const html = "<ul><li><p>line</p>".repeat(101) + "</li></ul>".repeat(101);
  const editor = open(html);
  let max = 0;
  const visit = ({
    node,
    depth,
  }: {
    node: typeof editor.state.doc;
    depth: number;
  }): void => {
    const nextDepth = depth + Number(node.type.name === "bulletList");
    max = Math.max(max, nextDepth);
    node.forEach((child) => {
      visit({ node: child, depth: nextDepth });
    });
  };
  visit({ node: editor.state.doc, depth: 0 });
  expect(max).toBe(101);
  expect(
    DataPageDocument.getStorageProblems(
      DataPageEditorAdapter.fromEditor(editor.getJSON()),
    ),
  ).toEqual([]);
  editor.destroy();
});
