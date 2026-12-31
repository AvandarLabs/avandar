import { waitFor } from "@testing-library/react";
// @vitest-environment happy-dom
/** Exercises picture clipboard provenance in a page editor. */
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { Slice, Fragment } from "@tiptap/pm/model";
import { expect, it, vi } from "vitest";
import * as platform from "$/platform/isDesktop";
import * as notifications from "@/utils/notifications/notify";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { PictureFilesExtension } from "./PictureFilesExtension";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

it("clears a foreign stored picture while preserving its description", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "destination" as DataPage.Id;
  const image = editor.schema.nodes.image!.create({
    id: "pic",
    picture: { fileId: "file" },
    alt: "Description",
    caption: "Caption",
    copiedFrom: "source",
  });
  const slice = new Slice(Fragment.from(image), 0, 0);
  let result = slice;
  editor.view.someProp("transformPasted", (transform) => {
    result = transform(result, editor.view, false);
  });
  expect(result.content.firstChild?.attrs).toMatchObject({
    picture: null,
    alt: "Description",
    caption: "Caption",
    copiedFrom: null,
    isPictureLeftBehind: true,
  });
  editor.destroy();
});

it("prevents native file dragover and drop when the page is read-only", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    editable: false,
  });
  const before = editor.getJSON();
  for (const name of ["dragover", "drop"]) {
    const event = new Event(name, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", {
      value: { types: ["Files"], files: [new File(["x"], "x.png")] },
    });
    editor.view.dom.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  }
  expect(editor.getJSON()).toEqual(before);
  editor.destroy();
});

it("preserves same-page files and web pictures and clears copied left-behind state", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const node = editor.schema.nodes.image!;
  const images = [
    node.create({
      id: "same",
      picture: { fileId: "file" },
      copiedFrom: "page",
    }),
    node.create({
      id: "web",
      picture: { url: "https://example.com/a.png" },
      copiedFrom: "other",
    }),
    node.create({
      id: "empty",
      picture: null,
      copiedFrom: "other",
      isPictureLeftBehind: true,
    }),
  ];
  let slice = new Slice(Fragment.from(images), 0, 0);
  editor.view.someProp("transformPasted", (transform) => {
    slice = transform(slice, editor.view, false);
  });
  expect(slice.content.child(0).attrs.picture).toEqual({ fileId: "file" });
  expect(slice.content.child(1).attrs.picture).toEqual({
    url: "https://example.com/a.png",
  });
  expect(slice.content.child(2).attrs).toMatchObject({
    picture: null,
    isPictureLeftBehind: false,
    copiedFrom: null,
  });
  editor.destroy();
});

it("transforms foreign pictures inside rows and callouts", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "destination" as DataPage.Id;
  const schema = editor.schema;
  const image = schema.nodes.image!.create({
    id: "picture",
    picture: { fileId: "file" },
    copiedFrom: "source",
    alt: "chart",
  });
  const callout = schema.nodes.cellContainer!.create(null, image);
  const column = schema.nodes.column!.create({ width: 600 }, callout);
  const row = schema.nodes.row!.create(null, column);
  let slice = new Slice(Fragment.from(row), 0, 0);
  editor.view.someProp("transformPasted", (transform) => {
    slice = transform(slice, editor.view, false);
  });
  expect(
    slice.content.firstChild?.firstChild?.firstChild?.firstChild?.attrs,
  ).toMatchObject({ picture: null, isPictureLeftBehind: true, alt: "chart" });
  editor.destroy();
});

it.each(["newer", "stale", "development", "desktop"])(
  "prevents file gestures for a %s page without changing it",
  (mode) => {
    const desktop =
      mode === "desktop"
        ? vi.spyOn(platform, "isDesktop").mockReturnValue(true)
        : undefined;
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      editable: mode !== "newer",
      content: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Existing" }] },
        ],
      },
    });
    if (mode !== "development") {
      editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
    }
    if (mode === "stale") {
      editor.setEditable(false);
    }
    const before = editor.getJSON();
    for (const name of ["dragover", "drop"]) {
      const event = new Event(name, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", {
        value: {
          types: ["Files"],
          files: [new File(["x"], "x.png")],
          dropEffect: "",
        },
      });
      editor.view.dom.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    expect(
      pasteFiles(editor, [pictureFile("clipboard.png")]).defaultPrevented,
    ).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
    desktop?.mockRestore();
  },
);

it("puts the source page on copied pictures and removes a left-behind reason on a subsequent copy", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const image = editor.schema.nodes.image!.create({
    id: "image",
    picture: null,
    isPictureLeftBehind: true,
  });
  let slice = new Slice(Fragment.from(image), 0, 0);
  editor.view.someProp("transformCopied", (transform) => {
    slice = transform(slice, editor.view);
  });
  expect(slice.content.firstChild?.attrs).toMatchObject({
    copiedFrom: "page",
    isPictureLeftBehind: false,
  });
  editor.destroy();
});

it("pastes a picture below a paragraph and starts its upload", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { id: "text" },
          content: [{ type: "text", text: "Hello" }],
        },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  const file = new File(
    [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    "x.png",
    { type: "image/png" },
  );
  const event = {
    clipboardData: {
      files: [file],
      getData: () => {
        return "";
      },
    },
  } as unknown as ClipboardEvent;
  const handled = editor.view.someProp("handlePaste", (handler) => {
    return handler(editor.view, event, Slice.empty);
  });
  expect(handled).toBe(true);
  await waitFor(() => {
    return expect(editor.state.doc.lastChild?.type.name).toBe("image");
  });
  expect(start).toHaveBeenCalledOnce();
  editor.destroy();
});

it.each(["", "he"])(
  "uses an open add line for picture paste with query %s and preserves earlier undo",
  async (query) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [
        ...createDataPageNodes(),
        PictureFilesExtension,
        DataPageUpkeep,
        createSlashMenuExtension(),
      ],
      content: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            attrs: { id: "text" },
            content: [{ type: "text", text: "Hello" }],
          },
        ],
      },
    });
    editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
    vi.spyOn(editor.storage.pictureFiles.uploads, "start").mockImplementation(
      () => {},
    );
    editor.view.dispatch(editor.state.tr.insertText("!", 6));
    AddLine.open(editor.view, 0);
    if (query) {
      editor.view.dispatch(editor.state.tr.insertText(query));
    }
    const file = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "x.png",
      { type: "image/png" },
    );
    const event = {
      clipboardData: {
        files: [file],
        getData: () => {
          return "";
        },
      },
    } as unknown as ClipboardEvent;
    editor.view.someProp("handlePaste", (handler) => {
      return handler(editor.view, event, Slice.empty);
    });
    await waitFor(() => {
      return expect(editor.state.doc.lastChild?.type.name).toBe("image");
    });
    expect(editor.state.doc.textContent).toBe("Hello!");
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.textContent).toBe("Hello!");
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.textContent).toBe("Hello");
    editor.destroy();
  },
);

it("lets HTML text win over a clipboard file", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  const file = new File(["x"], "x.png", { type: "image/png" });
  const event = {
    clipboardData: {
      files: [file],
      getData: (type: string) => {
        return type === "text/html" ? '<p>Text <img src="x"></p>' : "";
      },
    },
  } as unknown as ClipboardEvent;
  const handled = editor.view.someProp("handlePaste", (handler) => {
    return handler(editor.view, event, Slice.empty);
  });
  expect(handled).toBeFalsy();
  expect(start).not.toHaveBeenCalled();
  editor.destroy();
});

it("pastes multiple pictures in order with one undo", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const files = [new File([png], "first.png"), new File([png], "second.png")];
  const event = {
    clipboardData: {
      files,
      getData: () => {
        return '<img src="x">';
      },
    },
  } as unknown as ClipboardEvent;
  editor.view.someProp("handlePaste", (handler) => {
    return handler(editor.view, event, Slice.empty);
  });
  await waitFor(() => {
    return expect(start).toHaveBeenCalledTimes(2);
  });
  expect(
    start.mock.calls.map(([options]) => {
      return options.file;
    }),
  ).toEqual(files);
  expect(editor.state.doc.childCount).toBe(3);
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.childCount).toBe(1);
  editor.destroy();
});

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
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    dataTransfer: { value: { types: ["Files"], files, dropEffect: "" } },
    clientX: { value: 5 },
    clientY: { value: 9 },
  });
  editor.view.dom.dispatchEvent(event);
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
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    dataTransfer: {
      value: { types: ["Files"], files: [file], dropEffect: "" },
    },
    clientX: { value: 5 },
    clientY: { value: 9 },
  });
  editor.view.dom.dispatchEvent(event);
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

function pictureFile(name: string): File {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new File([png], name, { type: "image/png" });
}

function dragFiles(
  target: Element,
  name: string,
  files: File[],
  x: number,
  y: number,
): Event {
  const event = new Event(name, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    dataTransfer: { value: { types: ["Files"], files, dropEffect: "" } },
    clientX: { value: x },
    clientY: { value: y },
  });
  target.dispatchEvent(event);
  return event;
}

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
  expect(dragFiles(spot, "dragover", files, 100, 40).defaultPrevented).toBe(
    true,
  );
  expect(spot.hasAttribute("data-drop-on-spot")).toBe(true);
  expect(editor.view.dom.querySelector("[data-drop-line]")).toBeNull();
  expect(dragFiles(spot, "drop", files, 100, 40).defaultPrevented).toBe(true);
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
  dragFiles(filled, "dragover", [file], 440, 50);
  expect(filled.hasAttribute("data-drop-on-spot")).toBe(false);
  expect(document.querySelector("[data-drop-line]")).toBeTruthy();
  filled.dispatchEvent(new Event("dragleave", { bubbles: true }));
  expect(document.querySelector("[data-drop-line]")).toBeNull();
  dragFiles(filled, "drop", [file], 440, 50);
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
  dragFiles(first!, "dragover", [file], 200, 18);
  expect(editor.view.dom.firstElementChild).toBe(first);
  const line = document.querySelector<HTMLElement>("[data-drop-line]");
  expect(line?.style.top).toBe("30.5px");
  dragFiles(first!, "dragover", [file], 200, 18);
  expect(
    document.querySelector<HTMLElement>("[data-drop-line]")?.style.top,
  ).toBe("30.5px");
  dragFiles(first!, "drop", [file], 200, 18);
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

it("refuses five unsupported clipboard files once and keeps the open add line", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: "<p>Hello</p>",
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
  const files = Array.from({ length: 5 }, () => {
    return new File(["text"], "text.txt");
  });
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: {
      files,
      getData: () => {
        return "";
      },
    },
  });
  editor.view.dom.dispatchEvent(event);
  const uploads = editor.storage.pictureFiles.uploads;
  expect(uploads.getWorkingCount()).toBe(5);
  await waitFor(() => {
    return expect(notifyError).toHaveBeenCalledExactlyOnceWith(
      "Use a PNG, JPEG or WebP picture",
    );
  });
  await uploads.waitUntilIdle();
  expect(uploads.getWorkingCount()).toBe(0);
  expect(start).not.toHaveBeenCalled();
  expect(editor.state.doc.textContent).toBe("Hello/he");
  expect(AddLine.cancel(editor.view)).toBe(true);
  editor.destroy();
  notifyError.mockRestore();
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
  dragFiles(addLine!, "drop", [new File(["text"], "notes.txt")], 200, 30);
  await waitFor(() => {
    return expect(notifyError).toHaveBeenCalledOnce();
  });
  expect(editor.state.doc.child(1).textContent).toBe("/he");
  dragFiles(addLine!, "drop", [pictureFile("drop.png")], 200, 30);
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent || node.type.name;
    }),
  ).toEqual(["Hello", "image", "After"]);
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent;
    }),
  ).toEqual(["Hello", "After"]);
  editor.destroy();
  notifyError.mockRestore();
});

function pasteFiles(editor: Editor, files: File[], html = ""): Event {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: {
      files,
      getData: (type: string) => {
        return type === "text/html" ? html : "";
      },
    },
  });
  editor.view.dom.dispatchEvent(event);
  return event;
}

it("pastes HTML text normally and replaces a blank line with a file from image-only HTML", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
      BlockGuards,
    ],
    editorProps: { transformPastedHTML: cleanPastedHtml },
    content: "<p></p><p></p>",
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  const file = pictureFile("image.png");
  pasteFiles(
    editor,
    [file],
    '<p>Keep this text <img src="image.png" alt="A picture"></p>',
  );
  expect(editor.state.doc.firstChild?.textContent).toContain("Keep this text");
  expect(start).not.toHaveBeenCalled();
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  expect(
    pasteFiles(
      editor,
      [file],
      '<style>p { color: black }</style><img src="image.png" alt="A picture">',
    ).defaultPrevented,
  ).toBe(true);
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(
    editor.state.doc.children.map((node) => {
      return node.type.name;
    }),
  ).toEqual(["paragraph", "image"]);
  editor.destroy();
});

it.each(["list", "gadget"])(
  "pastes a screenshot below a %s with the page guards installed",
  async (kind) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [
        ...createDataPageNodes(),
        BlockGuards,
        PictureFilesExtension,
        DataPageUpkeep,
      ],
      content:
        kind === "list"
          ? "<ul><li><p>First item</p></li><li><p>Second item</p></li></ul>"
          : {
              type: "doc",
              content: [
                {
                  type: "gadget",
                  attrs: { id: "gadget", kind: "sample", settings: {} },
                },
              ],
            },
    });
    editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
    const start = vi
      .spyOn(editor.storage.pictureFiles.uploads, "start")
      .mockImplementation(() => {});
    if (kind === "gadget") {
      editor.commands.setNodeSelection(0);
    } else {
      editor.commands.setTextSelection(4);
    }
    const original = editor.state.doc.firstChild!;
    expect(
      pasteFiles(editor, [pictureFile("screenshot.png")]).defaultPrevented,
    ).toBe(true);
    await waitFor(() => {
      return expect(start).toHaveBeenCalledOnce();
    });
    const retained = editor.state.doc.firstChild;
    expect(retained?.type.name).toBe(original.type.name);
    expect(retained?.textContent).toBe(original.textContent);
    expect(retained?.childCount).toBe(original.childCount);
    expect(editor.state.doc.child(1).type.name).toBe("image");
    editor.destroy();
  },
);

it("serializes clipboard provenance for real paste and leaves it out of stored pages", () => {
  const source = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
    ],
    content: {
      type: "doc",
      content: [
        {
          type: "row",
          attrs: { id: "row" },
          content: [
            {
              type: "column",
              attrs: { width: 600 },
              content: [
                {
                  type: "cellContainer",
                  attrs: { id: "box" },
                  content: [
                    {
                      type: "image",
                      attrs: {
                        id: "photo",
                        picture: { fileId: "file" },
                        alt: "Description",
                        caption: "Caption",
                      },
                    },
                  ],
                },
              ],
            },
            {
              type: "column",
              attrs: { width: 600 },
              content: [
                {
                  type: "image",
                  attrs: {
                    id: "web",
                    picture: { url: "https://example.com/p.png" },
                    alt: "",
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  });
  source.storage.pictureFiles.dataPageId = "source" as DataPage.Id;
  source.commands.setNodeSelection(0);
  const { dom } = source.view.serializeForClipboard(
    source.state.selection.content(),
  );
  const html = dom.innerHTML;
  expect(
    dom.querySelector("figure")?.getAttribute("data-page-copiedfrom"),
  ).toBe('"source"');
  for (const id of ["source", "destination"]) {
    const target = new Editor({
      element: document.createElement("div"),
      extensions: [
        ...createDataPageNodes(),
        PictureFilesExtension,
        DataPageUpkeep,
        BlockGuards,
      ],
      editorProps: { transformPastedHTML: cleanPastedHtml },
    });
    target.storage.pictureFiles.dataPageId = id as DataPage.Id;
    pasteFiles(target, [], html);
    const pictures = target.$nodes("image")!.map((node) => {
      return node.node.attrs;
    });
    const isForeign = id !== "source";
    expect(pictures[0]).toMatchObject({
      picture: isForeign ? null : { fileId: "file" },
      alt: "Description",
      caption: "Caption",
      copiedFrom: null,
      isPictureLeftBehind: isForeign,
    });
    expect(pictures[1]).toMatchObject({
      picture: { url: "https://example.com/p.png" },
      copiedFrom: null,
      isPictureLeftBehind: false,
    });
    const stored = JSON.stringify(
      DataPageEditorAdapter.fromEditor(target.getJSON()),
    );
    expect(stored).not.toMatch(
      /copiedFrom|isPictureLeftBehind|pictureUploadToken/,
    );
    target.destroy();
  }
  source.destroy();
});

it.each(["page", "account", "unrelated content"])(
  "keeps file validation tied to the opening target after a %s change",
  async (change) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: "<p>First</p><p>Second</p>",
    });
    const storage = editor.storage.pictureFiles;
    storage.dataPageId = "opening-page" as DataPage.Id;
    storage.expectedAccountId = "opening-account" as User.Id;
    const start = vi
      .spyOn(storage.uploads, "start")
      .mockImplementation(() => {});
    let finish!: (value: ArrayBuffer) => void;
    const bytes = new Promise<ArrayBuffer>((resolve) => {
      finish = resolve;
    });
    const file = pictureFile("delayed.png");
    vi.spyOn(file, "slice").mockReturnValue({
      arrayBuffer: () => {
        return bytes;
      },
    } as Blob);
    editor.commands.setTextSelection(9);
    pasteFiles(editor, [file]);
    if (change === "account") {
      storage.expectedAccountId = "changed-account" as User.Id;
    } else if (change === "page") {
      storage.dataPageId = "changed-page" as DataPage.Id;
    } else {
      editor.view.dispatch(editor.state.tr.insertText("!", 1));
    }
    finish(await pictureFile("data.png").arrayBuffer());
    await bytes;
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    if (change === "unrelated content") {
      expect(start).toHaveBeenCalledWith(
        expect.objectContaining({
          dataPageId: "opening-page",
          expectedAccountId: "opening-account",
          file,
        }),
      );
      expect(
        editor.state.doc.children.map((node) => {
          return node.textContent || node.type.name;
        }),
      ).toEqual(["!First", "Second", "image"]);
    } else {
      expect(start).not.toHaveBeenCalled();
      expect(editor.state.doc.childCount).toBe(2);
    }
    editor.destroy();
  },
);

it("suspends an undone spot upload and restarts the same file on redo", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [{ type: "image", attrs: { id: "spot" } }],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const { uploads } = editor.storage.pictureFiles;
  const start = vi.spyOn(uploads, "start").mockImplementation(() => {});
  const discard = vi.spyOn(uploads, "discard");
  const spot = editor.view.dom.querySelector('[data-tile-id="spot"]')!;
  const file = pictureFile("spot.png");
  dragFiles(spot, "drop", [file], 100, 40);
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  const complete = start.mock.calls[0]![0].onStored;
  expect(discard).toHaveBeenCalledWith("spot", complete);
  complete({ fileId: "discarded", width: 20, height: 30 });
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id: "spot",
    picture: null,
  });
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
  expect(start.mock.calls[1]?.[0]).toMatchObject({ key: "spot", file });
  complete({ fileId: "stale", width: 20, height: 30 });
  expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
  start.mock.calls[1]?.[0].onStored({
    fileId: "restored",
    width: 20,
    height: 30,
  });
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "restored",
  });
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id: "spot",
    picture: null,
  });
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "restored",
  });
  expect(start).toHaveBeenCalledTimes(2);
  editor.destroy();
});

it("restores the original file when redoing a paste into the plus before storage finished", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: "<p>Hello</p>",
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  editor.view.dispatch(editor.state.tr.insertText("!", 6));
  AddLine.open(editor.view, 0);
  editor.view.dispatch(editor.state.tr.insertText("he"));
  const file = pictureFile("paste.png");
  pasteFiles(editor, [file]);
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  const original = start.mock.calls[0]![0];
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.childCount).toBe(1);
  expect(editor.state.doc.textContent).toBe("Hello!");
  original.onStored({ fileId: "discarded", width: 20, height: 30 });
  expect(redo(editor.state, editor.view.dispatch)).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
  expect(start.mock.calls[1]?.[0]).toMatchObject({ key: original.key, file });
  start.mock.calls[1]?.[0].onStored({
    fileId: "restored",
    width: 20,
    height: 30,
  });
  expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
    fileId: "restored",
  });
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.textContent).toBe("Hello!");
  expect(undo(editor.state, editor.view.dispatch)).toBe(true);
  expect(editor.state.doc.textContent).toBe("Hello");
  editor.destroy();
});

it.each(["page", "account"])(
  "does not restart a redone upload after changing the %s",
  async (changed) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: "<p>Original</p>",
    });
    const storage = editor.storage.pictureFiles;
    storage.dataPageId = "opening" as DataPage.Id;
    storage.expectedAccountId = "opening" as User.Id;
    const start = vi
      .spyOn(storage.uploads, "start")
      .mockImplementation(() => {});
    pasteFiles(editor, [pictureFile("original.png")]);
    await waitFor(() => {
      return expect(start).toHaveBeenCalledOnce();
    });
    const { dom } = editor.view.serializeForClipboard(
      editor.state.selection.content(),
    );
    expect(dom.innerHTML).not.toContain("pictureUploadToken");
    expect(
      JSON.stringify(DataPageEditorAdapter.fromEditor(editor.getJSON())),
    ).not.toContain("pictureUploadToken");
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    if (changed === "page") {
      storage.dataPageId = "changed" as DataPage.Id;
    } else {
      storage.expectedAccountId = "changed" as User.Id;
    }
    expect(redo(editor.state, editor.view.dispatch)).toBe(true);
    expect(start).toHaveBeenCalledOnce();
    expect(editor.state.doc.lastChild?.attrs.picture).toBeNull();
    editor.destroy();
  },
);

it("leaves a different add line cancellable when a delayed paste lands at its opening paragraph", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [
      ...createDataPageNodes(),
      PictureFilesExtension,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: "<p>First</p><p>Second</p>",
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  // Assign ids before capturing the opening paragraph, so upkeep leaves it
  // intact.
  editor.view.dispatch(editor.state.tr.insertText("!", 6));
  editor.commands.setTextSelection(1);
  const start = vi
    .spyOn(editor.storage.pictureFiles.uploads, "start")
    .mockImplementation(() => {});
  let finish!: (value: ArrayBuffer) => void;
  const bytes = new Promise<ArrayBuffer>((resolve) => {
    finish = resolve;
  });
  const file = pictureFile("delayed.png");
  vi.spyOn(file, "slice").mockReturnValue({
    arrayBuffer: () => {
      return bytes;
    },
  } as Blob);
  pasteFiles(editor, [file]);
  AddLine.open(editor.view, editor.state.doc.firstChild!.nodeSize);
  editor.view.dispatch(editor.state.tr.insertText("he"));
  finish(await pictureFile("data.png").arrayBuffer());
  await waitFor(() => {
    return expect(start).toHaveBeenCalledOnce();
  });
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent || node.type.name;
    }),
  ).toEqual(["First!", "image", "Second", "/he"]);
  expect(AddLine.cancel(editor.view)).toBe(true);
  expect(
    editor.state.doc.children.map((node) => {
      return node.textContent || node.type.name;
    }),
  ).toEqual(["First!", "image", "Second"]);
  editor.destroy();
});

it("lets a non-file drop reach other editor handlers", () => {
  const onDrop = vi.fn(() => {
    return true;
  });
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    editorProps: { handleDrop: onDrop },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 1, inside: 0 });
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: {
      types: ["text/plain"],
      getData: (type: string) => {
        return type === "text/plain" ? "text" : "";
      },
    },
  });
  editor.view.dom.dispatchEvent(event);
  expect(onDrop).toHaveBeenCalledOnce();
  editor.destroy();
});

it("prevents native file navigation inside a read-only node view that handles its own events", () => {
  const gadget = document.createElement("div");
  const inner = document.createElement("div");
  gadget.append(inner);
  const nodes = createDataPageNodes({
    gadget: () => {
      return {
        dom: gadget,
        stopEvent: () => {
          return true;
        },
      };
    },
  });
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...nodes, PictureFilesExtension],
    editable: false,
    content: {
      type: "doc",
      content: [
        {
          type: "gadget",
          attrs: { id: "gadget", kind: "sample", settings: {} },
        },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const before = editor.getJSON();
  for (const event of ["dragover", "drop"]) {
    expect(
      dragFiles(inner, event, [pictureFile("drop.png")], 0, 0).defaultPrevented,
    ).toBe(true);
  }
  expect(editor.getJSON()).toEqual(before);
  editor.destroy();
});

it.each(["stale", "refused"] as const)(
  "refuses file gestures and completions as soon as the saver reports %s",
  async (stopped) => {
    const editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createDataPageNodes(), PictureFilesExtension],
      content: "<p>Original</p>",
    });
    const storage = editor.storage.pictureFiles;
    storage.dataPageId = "page" as DataPage.Id;
    let status: "saved" | "stale" | "refused" = "saved";
    storage.getSavingStatus = () => {
      return status;
    };
    const start = vi
      .spyOn(storage.uploads, "start")
      .mockImplementation(() => {});
    const file = pictureFile("image.png");
    pasteFiles(editor, [file]);
    await waitFor(() => {
      return expect(start).toHaveBeenCalledOnce();
    });
    status = stopped;
    expect(editor.view.editable).toBe(true);
    const before = editor.getJSON();
    const hover = dragFiles(editor.view.dom, "dragover", [file], 0, 0);
    expect(hover.defaultPrevented).toBe(true);
    expect((hover as DragEvent).dataTransfer?.dropEffect).toBe("none");
    expect(
      dragFiles(editor.view.dom, "drop", [file], 0, 0).defaultPrevented,
    ).toBe(true);
    expect(pasteFiles(editor, [file]).defaultPrevented).toBe(true);
    start.mock.calls[0]![0].onStored({
      fileId: "refused",
      width: 10,
      height: 10,
    });
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(start).toHaveBeenCalledOnce();
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
  },
);
