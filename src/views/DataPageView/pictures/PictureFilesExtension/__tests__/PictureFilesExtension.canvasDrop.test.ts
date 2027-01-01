// @vitest-environment happy-dom

import { waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { undo } from "@tiptap/pm/history";
import { expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { PictureFileInsertion } from "../PictureFileInsertion";
import { PictureFilesExtension } from "../PictureFilesExtension";
import { dragFiles, pictureFile } from "./PictureFilesExtension.fixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

it.each([{ items: [] }, { items: [["Existing"]] }])(
  "places two dropped files in separate clear canvas items with one undo: %j",
  ({ items }) => {
    const doc = LayoutPages.make([
      {
        canvas: items,
        boxes: items.map(() => {
          return { x: 0, y: 0, width: 120, height: 80 };
        }),
      },
    ]);
    const editor = new Editor({
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: doc.toJSON(),
    });
    const before = editor.state.doc.toJSON();
    const files = [pictureFile("one.png"), pictureFile("two.png")];
    const result = PictureFileInsertion.createTransaction({
      view: editor.view,
      current: {
        kind: "drop",
        target: {
          type: "canvas",
          position: 0,
          box: { x: 0, y: 0, width: 480, height: 320 },
        },
      },
      files,
      openingSelection: editor.state.selection,
    });
    expect(result?.added).toHaveLength(2);
    editor.view.dispatch(result!.tr);
    const area = editor.state.doc.firstChild!;
    expect(editor.state.doc.childCount).toBe(1);
    const boxes = area.children.map(({ attrs }) => {
      return {
        x: attrs.x,
        y: attrs.y,
        width: attrs.width,
        height: attrs.height,
      };
    });
    expect(boxes.slice(-2)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ width: 480, height: 320 }),
        expect.objectContaining({ width: 480, height: 320 }),
      ]),
    );
    boxes.forEach((first, index) => {
      boxes.slice(index + 1).forEach((second) => {
        const a = first;
        const b = second;
        expect(
          a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y,
        ).toBe(true);
      });
    });
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.toJSON()).toEqual(before);
    editor.destroy();
  },
);

it("keeps a canvas drop anchored when the area moves while files are read", () => {
  const original = LayoutPages.make([{ canvas: [] }]);
  const editor = new Editor({
    extensions: createDataPageNodes(),
    content: original.toJSON(),
  });
  const initial = editor.state.doc;
  const paragraph = editor.state.schema.nodes.paragraph!.create();
  const moved = editor.state.tr.insert(0, paragraph).doc;
  const insertion = PictureFileInsertion.rebase({
    doc: moved,
    original: initial,
    insertion: {
      kind: "drop",
      target: {
        type: "canvas",
        position: 0,
        box: { x: 0, y: 0, width: 480, height: 320 },
      },
    },
  });
  expect(insertion).toMatchObject({
    kind: "drop",
    target: { type: "canvas", position: paragraph.nodeSize },
  });
  editor.destroy();
});

it.each([{ stacked: false }, { stacked: true }])(
  "drops files on a measured canvas with stacked=$stacked",
  async ({ stacked }) => {
    const doc = LayoutPages.make([{ canvas: [] }]);
    const host = document.createElement("div");
    document.body.append(host);
    const editor = new Editor({
      element: host,
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: doc.toJSON(),
    });
    editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
    const start = vi
      .spyOn(editor.storage.pictureFiles.uploads, "start")
      .mockImplementation(() => {});
    const rect = { left: 0, top: 0, width: 800, height: 400 };
    const measure = vi.spyOn(PageMeasure, "measurePage").mockReturnValue({
      rect,
      canHoldRows: true,
      lines: [
        {
          position: 0,
          nodeSize: editor.state.doc.firstChild!.nodeSize,
          kind: "canvas",
          rect,
          stacks: [{ rect, lines: [], canHoldRows: false }],
          isStacked: stacked,
        },
      ],
    });
    const target = editor.view.dom;
    const files = [pictureFile("one.png"), pictureFile("two.png")];
    dragFiles({ target, name: "dragover", files, x: 400, y: 300 });
    if (!stacked) {
      expect(document.querySelector("[data-drop-line]")).toBeNull();
    }
    dragFiles({ target, name: "drop", files, x: 400, y: 300 });
    await waitFor(() => {
      return expect(start).toHaveBeenCalledTimes(2);
    });
    if (stacked) {
      expect(
        editor.state.doc.children.map((node) => {
          return node.type.name;
        }),
      ).toEqual(["canvasArea", "image", "image"]);
    } else {
      expect(editor.state.doc.childCount).toBe(1);
      expect(editor.state.doc.firstChild!.childCount).toBe(2);
    }
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.firstChild!.childCount).toBe(0);
    measure.mockRestore();
    editor.destroy();
    host.remove();
  },
);

it.each([
  { location: "text", x: 40, y: 40 },
  { location: "free room", x: 600, y: 300 },
])(
  "drops two files on $location of a populated canvas without covering anything",
  async ({ location, x, y }) => {
    const doc = LayoutPages.make([
      {
        canvas: [["Existing"]],
        boxes: [{ x: 0, y: 0, width: 120, height: 80 }],
      },
    ]);
    const host = document.createElement("div");
    document.body.append(host);
    const editor = new Editor({
      element: host,
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: doc.toJSON(),
    });
    editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
    const start = vi
      .spyOn(editor.storage.pictureFiles.uploads, "start")
      .mockImplementation(() => {});
    const rect = { left: 0, top: 0, width: 800, height: 400 };
    const measure = vi.spyOn(PageMeasure, "measurePage").mockReturnValue({
      rect,
      canHoldRows: true,
      lines: [
        {
          position: 0,
          nodeSize: editor.state.doc.firstChild!.nodeSize,
          kind: "canvas",
          rect,
          stacks: [{ rect, lines: [], canHoldRows: false }],
        },
      ],
    });
    const target =
      location === "text"
        ? editor.view.dom.querySelector("p")!
        : editor.view.dom;
    const files = [pictureFile("one.png"), pictureFile("two.png")];
    dragFiles({ target, name: "dragover", files, x, y });
    expect(document.querySelector("[data-drop-line]")).toBeNull();
    dragFiles({ target, name: "drop", files, x, y });
    await waitFor(() => {
      return expect(start).toHaveBeenCalledTimes(2);
    });
    expect(editor.state.doc.childCount).toBe(1);
    const items = editor.state.doc.firstChild!.children;
    expect(items).toHaveLength(3);
    expect(
      items.slice(1).map((item) => {
        return item.firstChild?.type.name;
      }),
    ).toEqual(["image", "image"]);
    items.forEach((first, index) => {
      items.slice(index + 1).forEach((second) => {
        const a = first.attrs;
        const b = second.attrs;
        expect(
          a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y,
        ).toBe(true);
      });
    });
    expect(
      items.slice(1).map(({ attrs }) => {
        return [attrs.width, attrs.height];
      }),
    ).toEqual([
      [480, 320],
      [480, 320],
    ]);
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.toJSON()).toEqual(doc.toJSON());
    measure.mockRestore();
    editor.destroy();
    host.remove();
  },
);

it.each([
  { height: 160, count: 1 },
  { height: 400, count: 3 },
])(
  "grows a $height pixel area for $count full-size pictures and undoes the growth with the drop",
  ({ height, count }) => {
    const content = LayoutPages.make([{ canvas: [] }]).toJSON();
    content.content![0]!.attrs!.height = height;
    const editor = new Editor({
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content,
    });
    const before = editor.state.doc.toJSON();
    const files = Array.from({ length: count }, (_, index) => {
      return pictureFile(`${index}.png`);
    });
    const result = PictureFileInsertion.createTransaction({
      view: editor.view,
      current: {
        kind: "drop",
        target: {
          type: "canvas",
          position: 0,
          box: { x: 0, y: 0, width: 480, height: 320 },
        },
      },
      files,
      openingSelection: editor.state.selection,
    });
    expect(result?.added).toHaveLength(count);
    editor.view.dispatch(result!.tr);
    const area = editor.state.doc.firstChild!;
    expect(area.childCount).toBe(count);
    expect(area.attrs.height).toBeGreaterThan(height);
    const childIndexes = Array.from({ length: count }, (_, idx) => {
      return idx;
    });
    childIndexes.forEach((childIndex) => {
      const a = area.child(childIndex).attrs;
      expect([a.width, a.height]).toEqual([480, 320]);
      expect(a.y + a.height).toBeLessThanOrEqual(area.attrs.height);
      childIndexes.slice(childIndex + 1).forEach((otherIndex) => {
        const b = area.child(otherIndex).attrs;
        expect(
          a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y,
        ).toBe(true);
      });
    });
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.toJSON()).toEqual(before);
    editor.destroy();
  },
);
