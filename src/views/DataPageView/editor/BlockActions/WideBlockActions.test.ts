// @vitest-environment happy-dom
/** Checks when the wide-block action is offered and what it changes. */
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { WideBlockActions } from "@/views/DataPageView/editor/BlockActions/WideBlockActions";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";

describe("WideBlockActions", () => {
  it("toggles a page chart on a narrow page and preserves it on width changes", () => {
    const page = DataPageDocument.makeEmpty();
    page.blocks = [
      { type: "gadget", id: "chart", kind: "chart", settings: {} },
    ];
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: createDataPageNodes(),
      content: DataPageEditorAdapter.toEditor(page),
    });
    try {
      const action = WideBlockActions[0]!;
      const position = 0;
      const context = () => {
        return {
          state: editor.state,
          position,
          node: editor.state.doc.nodeAt(position)!,
        };
      };
      expect(action.getState(context())).toBeUndefined();
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("style", {
          ...editor.state.doc.attrs.style,
          width: "full",
        }),
      );
      expect(action.getState(context())).toBeUndefined();
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("style", {
          ...editor.state.doc.attrs.style,
          width: "narrow",
        }),
      );
      expect(action.getState(context())).toBe("enabled");
      expect(action.isOn?.(context())).toBe(false);
      const tr = editor.state.tr;
      action.apply(tr, context());
      editor.view.dispatch(tr);
      expect(action.isOn?.(context())).toBe(true);
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("style", {
          ...editor.state.doc.attrs.style,
          width: "standard",
        }),
      );
      expect(action.getState(context())).toBeUndefined();
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("style", {
          ...editor.state.doc.attrs.style,
          width: "narrow",
        }),
      );
      expect(action.isOn?.(context())).toBe(true);
      const off = editor.state.tr;
      action.apply(off, context());
      editor.view.dispatch(off);
      expect(context().node.attrs.wide).toBeNull();
    } finally {
      editor.destroy();
    }
  });
  it.each([
    {
      label: "map",
      kind: "map",
      settings: {},
      wide: undefined,
      state: "enabled",
    },
    {
      label: "table",
      kind: "chart",
      settings: {
        query: { sql: "" },
        columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
      },
      wide: undefined,
      state: "enabled",
    },
    {
      label: "number",
      kind: "number",
      settings: {},
      wide: true,
      state: undefined,
    },
  ] as const)(
    "offers width for a narrow page $label only if it supports the action",
    ({ kind, settings, wide, state }) => {
      const page = DataPageDocument.makeEmpty();
      page.style.width = "narrow";
      page.blocks = [{ type: "gadget", id: "gadget", kind, settings, wide }];
      const editor = new Editor({
        element: document.createElement("div"),
        extensions: createDataPageNodes(),
        content: DataPageEditorAdapter.toEditor(page),
      });
      try {
        const position = 0;
        const node = editor.state.doc.nodeAt(position)!;
        expect(node.type.name).toBe("gadget");
        expect(
          WideBlockActions[0]!.getState({
            state: editor.state,
            position,
            node,
          }),
        ).toBe(state);
        expect(
          DataPageEditorAdapter.fromEditor(editor.getJSON()).blocks[0],
        ).toEqual(page.blocks[0]);
      } finally {
        editor.destroy();
      }
    },
  );
  it.each([
    { parts: [{ row: [["a"], ["b"]] }] },
    { parts: [{ canvas: [["a"]] }] },
  ])("offers width for a page row or canvas area", ({ parts }) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: createDataPageNodes(),
      content: LayoutPages.make(parts).toJSON(),
    });
    try {
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("style", {
          ...editor.state.doc.attrs.style,
          width: "narrow",
        }),
      );
      const position = 0;
      expect(
        WideBlockActions[0]!.getState({
          state: editor.state,
          position,
          node: editor.state.doc.nodeAt(position)!,
        }),
      ).toBe("enabled");
    } finally {
      editor.destroy();
    }
  });
  it("offers width for a picture on a narrow page", () => {
    const page = {
      ...DataPageDocument.makeEmpty(),
      style: {
        width: "narrow" as const,
        theme: "default" as const,
        typography: "system" as const,
      },
      blocks: [
        { type: "image" as const, id: "picture", picture: null, alt: "" },
      ],
    };
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: createDataPageNodes(),
      content: DataPageEditorAdapter.toEditor(page),
    });
    try {
      expect(
        WideBlockActions[0]!.getState({
          state: editor.state,
          position: 0,
          node: editor.state.doc.nodeAt(0)!,
        }),
      ).toBe("enabled");
    } finally {
      editor.destroy();
    }
  });
  it("does not offer width for a list on a narrow page", () => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: createDataPageNodes(),
      content: "<ul><li><p>Item</p></li></ul>",
    });
    try {
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("style", {
          ...editor.state.doc.attrs.style,
          width: "narrow",
        }),
      );
      expect(
        WideBlockActions[0]!.getState({
          state: editor.state,
          position: 0,
          node: editor.state.doc.nodeAt(0)!,
        }),
      ).toBeUndefined();
    } finally {
      editor.destroy();
    }
  });
  it("does not offer wide on a paragraph or a chart in a column", () => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: createDataPageNodes(),
      content: LayoutPages.make([
        "a",
        { row: [["#a"], ["b"]] },
        { box: ["inside"] },
      ]).toJSON(),
    });
    try {
      const { state } = editor;
      const chart = LayoutPages.find(state.doc, "#a");
      const chartNode = state.doc.nodeAt(chart)!;
      editor.view.dispatch(
        state.tr
          .setDocAttribute("style", {
            ...state.doc.attrs.style,
            width: "narrow",
          })
          .setNodeMarkup(chart, undefined, {
            ...chartNode.attrs,
            kind: "chart",
          }),
      );
      ["a", "#a", "box-page-2"].forEach((id) => {
        const position = LayoutPages.find(editor.state.doc, id);
        expect(
          WideBlockActions[0]!.getState({
            state: editor.state,
            position,
            node: editor.state.doc.nodeAt(position)!,
          }),
        ).toBeUndefined();
      });
    } finally {
      editor.destroy();
    }
  });
});
