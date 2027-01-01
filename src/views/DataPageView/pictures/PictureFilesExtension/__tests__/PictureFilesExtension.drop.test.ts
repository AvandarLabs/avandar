// @vitest-environment happy-dom
/** Checks file drop placement, feedback and undo in the page editor. */
import { prop } from "@avandar/utils";
import { waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { expect, it, vi } from "vitest";
import * as notifications from "@/utils/notifications/notify";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import { PictureFileInsertion } from "../PictureFileInsertion";
import { PictureFilesExtension } from "../PictureFilesExtension";
import { dragFiles, pictureFile } from "./PictureFilesExtension.fixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

it("drops two files between paragraphs in order, focuses, and undoes them together", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const editor = new Editor({
    element: host,
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First" }] },
        { type: "paragraph", content: [{ type: "text", text: "Second" }] },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 2, inside: 0 });
  const block = document.createElement("p");
  vi.spyOn(block, "getBoundingClientRect").mockReturnValue({
    top: 0,
    height: 10,
  } as DOMRect);
  vi.spyOn(editor.view, "nodeDOM").mockReturnValue(block);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const files = [new File([png], "first.png"), new File([png], "second.png")];
  const event = dragFiles({
    target: editor.view.dom,
    name: "drop",
    files,
    x: 5,
    y: 9,
  });
  expect(event.defaultPrevented).toBe(true);
  await waitFor(() => {
    return expect(start).toHaveBeenCalledTimes(2);
  });
  expect(
    start.mock.calls.map(([options]) => {
      return options.file;
    }),
  ).toEqual(files);
  expect(
    Array.from({ length: editor.state.doc.childCount }, (_, i) => {
      return editor.state.doc.child(i).type.name;
    }),
  ).toEqual(["paragraph", "image", "image", "paragraph"]);
  expect(document.activeElement).toBe(editor.view.dom);
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.childCount).toBe(2);
  editor.destroy();
  host.remove();
});

it("does not insert a dropped file after the document changes during inspection", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First" }] },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 2, inside: 0 });
  let release!: (value: ArrayBuffer) => void;
  const bytes = new Promise<ArrayBuffer>((resolve) => {
    release = resolve;
  });
  const file = new File(["x"], "x.png");
  vi.spyOn(file, "slice").mockReturnValue({
    arrayBuffer: () => {
      return bytes;
    },
  } as Blob);
  dragFiles({
    target: editor.view.dom,
    name: "drop",
    files: [file],
    x: 5,
    y: 9,
  });
  const uploads = editor.storage.pictureFiles.uploads;
  expect(uploads.getWorkingCount()).toBe(1);
  editor.view.dispatch(editor.state.tr.insertText("!", 1));
  release(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer,
  );
  await bytes;
  await uploads.waitUntilIdle();
  await new Promise((resolve) => {
    return setTimeout(resolve, 0);
  });
  expect(start).not.toHaveBeenCalled();
  expect(editor.state.doc.textContent).toBe("!First");
  editor.destroy();
});

it("fills a highlighted spot and groups its stored picture with the rest of the drop", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { id: "text" },
          content: [{ type: "text", text: "Before" }],
        },
        {
          type: "image",
          attrs: {
            id: "spot",
            picture: null,
            alt: "Description",
            isPictureLeftBehind: true,
          },
        },
        {
          type: "paragraph",
          attrs: { id: "after" },
          content: [{ type: "text", text: "After" }],
        },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  editor.view.dispatch(editor.state.tr.insertText("!", 7));
  const spot = editor.view.dom.querySelector('[data-tile-id="spot"]')!;
  vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 9, inside: 9 });
  const files = [pictureFile("spot.png"), pictureFile("below.png")];
  const hover = dragFiles({
    target: spot,
    name: "dragover",
    files,
    x: 100,
    y: 40,
  });
  expect(hover.defaultPrevented).toBe(true);
  expect(spot.hasAttribute("data-drop-on-spot")).toBe(true);
  expect(editor.view.dom.querySelector("[data-drop-line]")).toBeNull();
  const drop = dragFiles({ target: spot, name: "drop", files, x: 100, y: 40 });
  expect(drop.defaultPrevented).toBe(true);
  await waitFor(() => {
    return expect(start).toHaveBeenCalledTimes(2);
  });
  expect(spot.hasAttribute("data-drop-on-spot")).toBe(false);
  expect(start.mock.calls[0]?.[0]).toMatchObject({
    key: "spot",
    file: files[0],
  });
  expect(start.mock.calls[1]?.[0]).toMatchObject({ file: files[1] });
  start.mock.calls[0]?.[0].onStored({
    fileId: "existing-spot-file",
    width: 100,
    height: 50,
  });
  start.mock.calls[1]?.[0].onStored({
    fileId: "new-spot-file",
    width: 200,
    height: 100,
  });
  expect(editor.state.doc.child(1).attrs).toMatchObject({
    id: "spot",
    picture: { fileId: "existing-spot-file" },
    alt: "Description",
    pictureWidth: 100,
    isPictureLeftBehind: false,
  });
  expect(editor.state.doc.child(2).attrs.picture).toEqual({
    fileId: "new-spot-file",
  });
  expect(editor.state.doc.child(3).textContent).toBe("After");
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.childCount).toBe(3);
  expect(editor.state.doc.child(1).attrs).toMatchObject({
    id: "spot",
    picture: null,
    alt: "Description",
    pictureWidth: null,
    isPictureLeftBehind: true,
  });
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.child(1).attrs.picture).toEqual({
    fileId: "existing-spot-file",
  });
  expect(editor.state.doc.child(2).attrs.picture).toEqual({
    fileId: "new-spot-file",
  });
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.child(0).textContent).toBe("Before");
  editor.destroy();
});

it("draws a line and adds beside a filled picture using the page layout", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: { id: "filled", picture: { fileId: "original" }, alt: "" },
        },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  const filled = editor.view.dom.querySelector('[data-tile-id="filled"]')!;
  vi.spyOn(filled, "getBoundingClientRect").mockReturnValue({
    left: 50,
    top: 20,
    width: 400,
    height: 100,
  } as DOMRect);
  const file = pictureFile("next.png");
  dragFiles({ target: filled, name: "dragover", files: [file], x: 440, y: 50 });
  expect(filled.hasAttribute("data-drop-on-spot")).toBe(false);
  expect(document.querySelector("[data-drop-line]")).toBeTruthy();
  filled.dispatchEvent(new Event("dragleave", { bubbles: true }));
  expect(document.querySelector("[data-drop-line]")).toBeNull();
  dragFiles({ target: filled, name: "drop", files: [file], x: 440, y: 50 });
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  const row = editor.state.doc.firstChild!;
  expect(row.type.name).toBe("row");
  expect(row.child(0).firstChild?.attrs).toMatchObject({
    id: "filled",
    picture: { fileId: "original" },
  });
  expect(row.child(1).firstChild?.attrs.id).toBe(start.mock.calls[0]?.[0].key);
  editor.destroy();
});

it("keeps the first block in place while advertising its drop boundary", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const editor = new Editor({
    element: host,
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: "<p>First</p><p>Second</p>",
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  const [first, second] = [...editor.view.dom.querySelectorAll("p")];
  vi.spyOn(first!, "getBoundingClientRect").mockImplementation(() => {
    return {
      left: 0,
      top: first!.matches(":first-child") ? 0 : 10,
      width: 400,
      height: 24,
    } as DOMRect;
  });
  vi.spyOn(second!, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 40,
    width: 400,
    height: 24,
  } as DOMRect);
  const file = pictureFile("image.png");
  dragFiles({ target: first!, name: "dragover", files: [file], x: 200, y: 18 });
  expect(editor.view.dom.firstElementChild).toBe(first);
  const line = document.querySelector<HTMLElement>("[data-drop-line]");
  expect(line?.style.top).toBe("30.5px");
  dragFiles({ target: first!, name: "dragover", files: [file], x: 200, y: 18 });
  expect(
    document.querySelector<HTMLElement>("[data-drop-line]")?.style.top,
  ).toBe("30.5px");
  dragFiles({ target: first!, name: "drop", files: [file], x: 200, y: 18 });
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent || node.type.name;
    }),
  ).toEqual(["First", "image", "Second"]);
  expect(document.querySelector("[data-drop-line]")).toBeNull();
  editor.destroy();
  host.remove();
});

it("keeps a typed add line on an unsupported drop and consumes it after a supported drop", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: "<p>Hello</p><p>After</p>",
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  const notifyError = vi
    .spyOn(notifications, "notifyError")
    .mockImplementation(() => {});
  AddLine.open(editor.view, 0);
  editor.view.dispatch(editor.state.tr.insertText("he"));
  const [before, addLine, after] = [...editor.view.dom.querySelectorAll("p")];
  vi.spyOn(before!, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: 400,
    height: 20,
  } as DOMRect);
  vi.spyOn(addLine!, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 20,
    width: 400,
    height: 20,
  } as DOMRect);
  vi.spyOn(after!, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 40,
    width: 400,
    height: 20,
  } as DOMRect);
  dragFiles({
    target: addLine!,
    name: "drop",
    files: [new File(["text"], "notes.txt")],
    x: 200,
    y: 30,
  });
  await waitFor(() => {
    return expect(notifyError).toHaveBeenCalledOnce();
  });
  expect(editor.state.doc.child(1).textContent).toBe("/he");
  dragFiles({
    target: addLine!,
    name: "drop",
    files: [pictureFile("drop.png")],
    x: 200,
    y: 30,
  });
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent || node.type.name;
    }),
  ).toEqual(["Hello", "image", "After"]);
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.children.map(prop("textContent"))).toEqual([
    "Hello",
    "After",
  ]);
  editor.destroy();
  notifyError.mockRestore();
});


it.each([{ items: [] }, { items: [["Existing"]] }])(
  "places two dropped files in separate clear canvas items with one undo: %j",
  ({ items }) => {
    const doc = LayoutPages.make([{ canvas: items, boxes: items.map(() => ({ x: 0, y: 0, width: 120, height: 80 })) }]);
    const editor = new Editor({
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: doc.toJSON(),
    });
    const before = editor.state.doc.toJSON();
    const files = [pictureFile("one.png"), pictureFile("two.png")];
    const result = PictureFileInsertion.createTransaction({
      view: editor.view,
      current: { kind: "drop", target: { type: "canvas", position: 0, box: { x: 0, y: 0, width: 480, height: 320 } } },
      files,
      openingSelection: editor.state.selection,
    });
    expect(result?.added).toHaveLength(2);
    editor.view.dispatch(result!.tr);
    const area = editor.state.doc.firstChild!;
    expect(editor.state.doc.childCount).toBe(1);
    const boxes = area.children.map(({ attrs }) => ({ x: attrs.x, y: attrs.y, width: attrs.width, height: attrs.height }));
    expect(boxes.slice(-2)).toEqual(expect.arrayContaining([
      expect.objectContaining({ width: 480, height: 320 }),
      expect.objectContaining({ width: 480, height: 320 }),
    ]));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      }
    }
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.toJSON()).toEqual(before);
    editor.destroy();
  },
);

it("keeps a canvas drop anchored when the area moves while files are read", () => {
  const original = LayoutPages.make([{ canvas: [] }]);
  const editor = new Editor({ extensions: createDataPageNodes(), content: original.toJSON() });
  const initial = editor.state.doc;
  const paragraph = editor.state.schema.nodes.paragraph!.create();
  const moved = editor.state.tr.insert(0, paragraph).doc;
  const insertion = PictureFileInsertion.rebase({
    doc: moved,
    original: initial,
    insertion: { kind: "drop", target: { type: "canvas", position: 0, box: { x: 0, y: 0, width: 480, height: 320 } } },
  });
  expect(insertion).toMatchObject({ kind: "drop", target: { type: "canvas", position: paragraph.nodeSize } });
  editor.destroy();
});


it.each([{ stacked: false }, { stacked: true }])(
  "drops files on a measured canvas with stacked=$stacked",
  async ({ stacked }) => {
    const doc = LayoutPages.make([{ canvas: [] }]);
    const host = document.createElement("div");
    document.body.append(host);
    const editor = new Editor({ element: host, extensions: [...createDataPageNodes(), PictureFilesExtension], content: doc.toJSON() });
    editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
    const start = vi.spyOn(editor.storage.pictureFiles.uploads, "start").mockImplementation(() => {});
    const rect = { left: 0, top: 0, width: 800, height: 400 };
    const measure = vi.spyOn(PageMeasure, "measurePage").mockReturnValue({
      rect, canHoldRows: true,
      lines: [{ position: 0, nodeSize: editor.state.doc.firstChild!.nodeSize, kind: "canvas", rect, stacks: [{ rect, lines: [], canHoldRows: false }], isStacked: stacked }],
    });
    const target = editor.view.dom;
    const files = [pictureFile("one.png"), pictureFile("two.png")];
    dragFiles({ target, name: "dragover", files, x: 400, y: 300 });
    if (!stacked) {
      expect(document.querySelector("[data-drop-line]")).toBeNull();
    }
    dragFiles({ target, name: "drop", files, x: 400, y: 300 });
    await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    if (stacked) {
      expect(editor.state.doc.children.map((node) => node.type.name)).toEqual(["canvasArea", "image", "image"]);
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
])("drops two files on $location of a populated canvas without covering anything", async ({ location, x, y }) => {
  const doc = LayoutPages.make([{
    canvas: [["Existing"]],
    boxes: [{ x: 0, y: 0, width: 120, height: 80 }],
  }]);
  const host = document.createElement("div");
  document.body.append(host);
  const editor = new Editor({ element: host, extensions: [...createDataPageNodes(), PictureFilesExtension], content: doc.toJSON() });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi.spyOn(editor.storage.pictureFiles.uploads, "start").mockImplementation(() => {});
  const rect = { left: 0, top: 0, width: 800, height: 400 };
  const measure = vi.spyOn(PageMeasure, "measurePage").mockReturnValue({
    rect, canHoldRows: true,
    lines: [{ position: 0, nodeSize: editor.state.doc.firstChild!.nodeSize, kind: "canvas", rect, stacks: [{ rect, lines: [], canHoldRows: false }] }],
  });
  const target = location === "text" ? editor.view.dom.querySelector("p")! : editor.view.dom;
  const files = [pictureFile("one.png"), pictureFile("two.png")];
  dragFiles({ target, name: "dragover", files, x, y });
  expect(document.querySelector("[data-drop-line]")).toBeNull();
  dragFiles({ target, name: "drop", files, x, y });
  await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
  expect(editor.state.doc.childCount).toBe(1);
  const items = editor.state.doc.firstChild!.children;
  expect(items).toHaveLength(3);
  expect(items.slice(1).map((item) => item.firstChild?.type.name)).toEqual(["image", "image"]);
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!.attrs;
      const b = items[j]!.attrs;
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    }
  }
  expect(items.slice(1).map(({ attrs }) => [attrs.width, attrs.height])).toEqual([[480, 320], [480, 320]]);
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.toJSON()).toEqual(doc.toJSON());
  measure.mockRestore();
  editor.destroy();
  host.remove();
});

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
    for (let i = 0; i < count; i++) {
      const a = area.child(i).attrs;
      expect([a.width, a.height]).toEqual([480, 320]);
      expect(a.y + a.height).toBeLessThanOrEqual(area.attrs.height);
      for (let j = i + 1; j < count; j++) {
        const b = area.child(j).attrs;
        expect(
          a.x + a.width <= b.x || b.x + b.width <= a.x ||
          a.y + a.height <= b.y || b.y + b.height <= a.y,
        ).toBe(true);
      }
    }
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.toJSON()).toEqual(before);
    editor.destroy();
  },
);
