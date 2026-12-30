// @vitest-environment happy-dom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";

const editors: Editor[] = [];
afterEach(() => {
  return editors.splice(0).forEach((editor) => {
    expect(
      DataPageDocument.getStorageProblems(
        DataPageEditorAdapter.fromEditor(editor.getJSON()),
      ),
    ).toEqual([]);
    editor.destroy();
  });
});
function open(content: string): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content,
  });
  editors.push(editor);
  return editor;
}
it("wraps selected paragraphs as separate list items and lifts them again", () => {
  const editor = open("<p>one</p><p>two</p>");
  editor.commands.selectAll();
  editor.commands.toggleBulletList();
  expect(editor.getJSON().content).toMatchObject([
    {
      type: "bulletList",
      content: [{ type: "listItem" }, { type: "listItem" }],
    },
  ]);
  editor.commands.toggleBulletList();
  expect(
    editor.getJSON().content?.map((node) => {
      return node.type;
    }),
  ).toEqual(["paragraph", "paragraph"]);
});
it("converts the entire list when changing list kind", () => {
  const editor = open("<ul><li><p>one</p></li><li><p>two</p></li></ul>");
  editor.commands.setTextSelection(3);
  editor.commands.toggleOrderedList();
  expect(editor.getJSON().content).toMatchObject([
    {
      type: "orderedList",
      content: [{ type: "listItem" }, { type: "listItem" }],
    },
  ]);
});
it("lifts two selected list items one level with Shift-Tab", () => {
  const editor = open(
    "<ul><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li></ul>",
  );
  editor.commands.setTextSelection({ from: 3, to: 11 });
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }),
  );
  expect(
    editor.getJSON().content?.map((node) => {
      return node.type;
    }),
  ).toEqual(["paragraph", "paragraph", "bulletList"]);
  expect(editor.state.doc.textContent).toBe("onetwothree");
});
it("wraps lines on either side of a gadget in separate lists", () => {
  const editor = open("<p>one</p><p>two</p>");
  editor.commands.insertContentAt(5, {
    type: "gadget",
    attrs: { id: "map", kind: "map", settings: {} },
  });
  editor.commands.selectAll();
  editor.commands.toggleBulletList();
  expect(
    editor.getJSON().content?.map((node) => {
      return node.type;
    }),
  ).toEqual(["bulletList", "gadget", "bulletList"]);
});
it("lifts two selected nested items one level with Shift-Tab", () => {
  const editor = open(
    "<ul><li><p>parent</p><ul><li><p>one</p></li><li><p>two</p></li></ul></li></ul>",
  );
  let from = 0;
  let to = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === "one") {
      from = pos;
    }
    if (node.isText && node.text === "two") {
      to = pos + 3;
    }
  });
  editor.commands.setTextSelection({ from, to });
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }),
  );
  expect(
    editor.getJSON().content?.[0]?.content?.map((node) => {
      return "content" in node
        ? node.content?.[0]?.content?.[0]?.text
        : undefined;
    }),
  ).toEqual(["parent", "one", "two"]);
});
it("wraps selected lines using the bullet-list shortcut", () => {
  const editor = open("<p>one</p><p>two</p>");
  editor.commands.selectAll();
  editor.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "8",
      code: "Digit8",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
    }),
  );
  expect(editor.getJSON().content).toMatchObject([
    {
      type: "bulletList",
      content: [{ type: "listItem" }, { type: "listItem" }],
    },
  ]);
});

it.each(["caret", "range", "all"] as const)(
  "preserves list fields and nesting when switching with %s selection",
  (selection) => {
    const editor = open(
      "<ul><li><p>A</p><ul><li><p>B</p></li></ul></li><li><p>D</p></li></ul>",
    );
    editor.view.dispatch(
      editor.state.tr
        .setNodeMarkup(0, undefined, {
          id: "list",
          align: "center",
          spaceAbove: 11,
        })
        .setMeta("addToHistory", false),
    );
    const before = editor.getJSON();
    if (selection === "all") {
      editor.commands.selectAll();
    } else if (selection === "range") {
      editor.commands.setTextSelection({
        from: 3,
        to: editor.state.doc.content.size - 3,
      });
    } else {
      editor.commands.setTextSelection(3);
    }
    editor.commands.toggleOrderedList();
    expect(editor.getJSON().content?.[0]).toMatchObject({
      ...before.content?.[0],
      type: "orderedList",
      attrs: { id: "list", align: "center", spaceAbove: 11 },
    });
    expect(
      DataPageDocument.getStorageProblems(
        DataPageEditorAdapter.fromEditor(editor.getJSON()),
      ),
    ).toEqual([]);
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  },
);

it.each(["B", "C", "D"])(
  "lifts selected lines from B through %s without lifting A",
  (end) => {
    const editor = open(
      "<ul><li><p>A</p><ul><li><p>B</p></li></ul><ol><li><p>C</p></li></ol></li><li><p>D</p></li></ul>",
    );
    let from = 0;
    let to = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "B") {
        from = pos;
      }
      if (node.isText && node.text === end) {
        to = pos + 1;
      }
    });
    editor.commands.setTextSelection({ from, to });
    const before = editor.getJSON();
    editor.commands.toggleBulletList();
    expect(editor.state.doc.textContent).toBe("ABCD");
    expect(editor.state.doc.child(0).child(0).child(0).textContent).toBe("A");
    expect(
      DataPageDocument.getStorageProblems(
        DataPageEditorAdapter.fromEditor(editor.getJSON()),
      ),
    ).toEqual([]);
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  },
);

it.each(["B", "C", "D"])(
  "Shift-Tab lifts B through %s one level without lifting A",
  (end) => {
    const editor = open(
      "<ul><li><p>A</p><ul><li><p>B</p></li></ul><ol><li><p>C</p></li></ol></li><li><p>D</p></li></ul>",
    );
    let from = 0;
    let to = 0;
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "B") {
        from = pos;
      }
      if (node.isText && node.text === end) {
        to = pos + 1;
      }
    });
    editor.commands.setTextSelection({ from, to });
    const before = editor.getJSON();
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Tab",
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(editor.state.doc.textContent).toBe("ABCD");
    const depths: Record<string, number> = {};
    editor.state.doc.descendants((node, pos) => {
      if (node.isTextblock) {
        depths[node.textContent] = editor.state.doc.resolve(pos + 1).depth;
      }
    });
    expect(depths.A).toBe(3);
    expect(depths.B).toBe(3);
    if (end !== "B") {
      expect(depths.C).toBe(3);
    }
    if (end === "D") {
      expect(depths.D).toBe(1);
    }
    expect(
      DataPageDocument.getStorageProblems(
        DataPageEditorAdapter.fromEditor(editor.getJSON()),
      ),
    ).toEqual([]);
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  },
);

it("preserves blank hints and fields when switching a numbered list to bullets", () => {
  const editor = open(
    "<ol start='4'><li><p>A</p><ul><li><p>B</p></li></ul></li><li><p></p></li><li><p>D</p></li></ol>",
  );
  let blankItem = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "listItem" && node.textContent === "") {
      blankItem = pos;
    }
  });
  editor.view.dispatch(
    editor.state.tr
      .setNodeMarkup(0, undefined, {
        id: "list",
        align: "center",
        spaceAbove: 11,
        start: 4,
      })
      .setNodeMarkup(blankItem, undefined, { hint: "Point" })
      .setMeta("addToHistory", false),
  );
  const before = editor.getJSON();
  editor.commands.selectAll();
  editor.commands.toggleBulletList();
  const list = editor.getJSON().content?.[0];
  expect(list).toMatchObject({
    type: "bulletList",
    attrs: { id: "list", align: "center", spaceAbove: 11 },
    content: before.content?.[0]?.content,
  });
  expect(list?.attrs).not.toHaveProperty("start");
  editor.commands.undo();
  expect(editor.getJSON()).toEqual(before);
});

it("switches selected sibling child lists without changing their parent", () => {
  const editor = open(
    "<ul><li><p>A</p><ul><li><p>B</p></li></ul><ol><li><p>C</p></li></ol></li><li><p>D</p></li></ul>",
  );
  const before = editor.getJSON();
  editor.commands.setTextSelection({ from: 8, to: 16 });
  editor.commands.toggleOrderedList();
  const outer = editor.state.doc.firstChild!;
  expect(outer.type.name).toBe("bulletList");
  expect(outer.firstChild!.child(1).type.name).toBe("orderedList");
  expect(outer.firstChild!.child(1).textContent).toBe("BC");
  editor.commands.undo();
  expect(editor.getJSON()).toEqual(before);
});

it("keeps differently styled neighboring lists separate", () => {
  const editor = open(
    "<ul><li><p>B</p></li></ul><ol start='13'><li><p>A</p></li></ol>",
  );
  const right = editor.state.doc.firstChild!.nodeSize;
  editor.view.dispatch(
    editor.state.tr
      .setNodeMarkup(0, undefined, { id: "left", align: "end", spaceAbove: 18 })
      .setNodeMarkup(right, undefined, {
        id: "right",
        align: "center",
        spaceAbove: 12,
        start: 13,
      })
      .setMeta("addToHistory", false),
  );
  const before = editor.getJSON();
  editor.commands.setTextSelection(3);
  editor.commands.toggleOrderedList();
  expect(editor.getJSON().content).toMatchObject([
    {
      type: "orderedList",
      attrs: { id: "left", align: "end", spaceAbove: 18 },
    },
    {
      type: "orderedList",
      attrs: { id: "right", align: "center", spaceAbove: 12, start: 13 },
    },
  ]);
  editor.commands.undo();
  expect(editor.getJSON()).toEqual(before);
});

it("switches a nested selection through the following outer item", () => {
  const editor = open(
    "<ul><li><p>A</p><ul><li><p>B</p></li></ul><ol><li><p>C</p></li></ol></li><li><p>D</p></li></ul>",
  );
  const before = editor.getJSON();
  editor.commands.setTextSelection({ from: 8, to: 24 });
  editor.commands.toggleOrderedList();
  expect(editor.state.doc.firstChild!.type.name).toBe("bulletList");
  expect(editor.state.doc.firstChild!.textContent).toBe("A");
  expect(editor.state.doc.child(1).type.name).toBe("orderedList");
  expect(editor.state.doc.child(1).textContent).toBe("BCD");
  editor.commands.undo();
  expect(editor.getJSON()).toEqual(before);
});

it("preserves a matching outer list while switching its selected child", () => {
  const editor = open(
    "<ol><li><p>A</p><ul><li><p>B</p></li></ul></li><li><p>D</p></li></ol>",
  );
  editor.view.dispatch(
    editor.state.tr
      .setNodeMarkup(0, undefined, {
        id: "outer",
        align: "center",
        spaceAbove: 11,
        start: 4,
      })
      .setMeta("addToHistory", false),
  );
  const before = editor.getJSON();
  editor.commands.setTextSelection({ from: 3, to: 9 });
  editor.commands.toggleOrderedList();
  expect(editor.getJSON().content?.[0]).toMatchObject({
    type: "orderedList",
    attrs: { id: "outer", align: "center", spaceAbove: 11, start: 4 },
  });
  expect(editor.state.doc.firstChild!.firstChild!.child(1).type.name).toBe(
    "orderedList",
  );
  editor.commands.undo();
  expect(editor.getJSON()).toEqual(before);
});

it.each(["", " start='2'"])(
  "joins compatible numbered neighbors%s",
  (start) => {
    const editor = open(
      `<ul><li><p>B</p></li></ul><ol${start}><li><p>A</p></li></ol>`,
    );
    const before = editor.getJSON();
    editor.commands.setTextSelection(3);
    editor.commands.toggleOrderedList();
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.firstChild!.textContent).toBe("BA");
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  },
);
