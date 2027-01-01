// @vitest-environment happy-dom
/** Checks how file paste interacts with text, block placement and add lines. */
import { waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { undo } from "@tiptap/pm/history";
import { Slice } from "@tiptap/pm/model";
import { expect, it, vi } from "vitest";
import { Logger } from "@/utils/Logger";
import * as notifications from "@/utils/notifications/notify";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { PictureFilesExtension } from "../PictureFilesExtension";
import {
  makePicturePasteEvent,
  pasteFiles,
  pictureFile,
} from "./PictureFilesExtension.fixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

it("pastes a picture below a paragraph and starts its upload", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      attrs: { header: { title: "Title", cover: { picture: null, alt: "" } } },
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
  const event = makePicturePasteEvent({ files: [file] });
  const handled = editor.view.someProp("handlePaste", (handler) => {
    return handler(editor.view, event, Slice.empty);
  });
  expect(handled).toBe(true);
  await waitFor(() => {
    return expect(editor.state.doc.lastChild?.type.name).toBe("image");
  });
  expect(start).toHaveBeenCalledOnce();
  expect(editor.state.doc.attrs.header.cover).toEqual({
    picture: null,
    alt: "",
  });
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
    const event = makePicturePasteEvent({ files: [file] });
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
  const event = makePicturePasteEvent({
    files: [file],
    html: '<p>Text <img src="x"></p>',
  });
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
  const event = makePicturePasteEvent({ files, html: '<img src="x">' });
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

it("logs the original clipboard file read error and shows the unsupported picture notice", async () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: "<p>Original</p>",
  });
  const storage = editor.storage.pictureFiles;
  storage.dataPageId = "page" as DataPage.Id;
  const start = vi.spyOn(storage.uploads, "start").mockImplementation(() => {});
  const log = vi.spyOn(Logger, "error").mockImplementation(() => {});
  const notifyError = vi
    .spyOn(notifications, "notifyError")
    .mockImplementation(() => {});
  const error = new Error("Clipboard file read failed");
  const file = pictureFile("clipboard.png");
  const header = new Blob();
  vi.spyOn(file, "slice").mockReturnValue(header);
  vi.spyOn(header, "arrayBuffer").mockRejectedValue(error);
  try {
    const before = editor.getJSON();
    expect(pasteFiles({ editor, files: [file] }).defaultPrevented).toBe(true);
    await storage.uploads.waitUntilIdle();
    expect(notifyError).toHaveBeenCalledExactlyOnceWith(
      "Use a PNG, JPEG or WebP picture",
    );
    expect(start).not.toHaveBeenCalled();
    expect(editor.getJSON()).toEqual(before);
    expect(log.mock.calls[0]?.[0]).toBe(error);
  } finally {
    editor.destroy();
    log.mockRestore();
    notifyError.mockRestore();
  }
});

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
  pasteFiles({
    editor,
    files: [file],
    html: '<p>Keep this text <img src="image.png" alt="A picture"></p>',
  });
  expect(editor.state.doc.firstChild?.textContent).toContain("Keep this text");
  expect(start).not.toHaveBeenCalled();
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  expect(
    pasteFiles({
      editor,
      files: [file],
      html: '<style>p { color: black }</style><img src="image.png" alt="A picture">',
    }).defaultPrevented,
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
    const paste = pasteFiles({
      editor,
      files: [pictureFile("screenshot.png")],
    });
    expect(paste.defaultPrevented).toBe(true);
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
