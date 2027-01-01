// @vitest-environment happy-dom
/** Checks when the page editor accepts native file gestures. */
import { waitFor } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { expect, it, vi } from "vitest";
import * as platform from "$/platform/isDesktop";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { PictureFilesExtension } from "../PictureFilesExtension";
import {
  dragFiles,
  pasteFiles,
  pictureFile,
} from "./PictureFilesExtension.fixtures";
import type { DataPage } from "$/models/DataPage/DataPage";

it("prevents native file dragover and drop when the page is read-only", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    editable: false,
  });
  const before = editor.getJSON();
  ["dragover", "drop"].forEach((name) => {
    const event = new Event(name, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", {
      value: { types: ["Files"], files: [new File(["x"], "x.png")] },
    });
    editor.view.dom.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
  expect(editor.getJSON()).toEqual(before);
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
    ["dragover", "drop"].forEach((name) => {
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
    });
    const paste = pasteFiles({ editor, files: [pictureFile("clipboard.png")] });
    expect(paste.defaultPrevented).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
    desktop?.mockRestore();
  },
);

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
  ["dragover", "drop"].forEach((event) => {
    const drag = dragFiles({
      target: inner,
      name: event,
      files: [pictureFile("drop.png")],
      x: 0,
      y: 0,
    });
    expect(drag.defaultPrevented).toBe(true);
  });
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
    pasteFiles({ editor, files: [file] });
    await waitFor(() => {
      return expect(start).toHaveBeenCalledOnce();
    });
    status = stopped;
    expect(editor.view.editable).toBe(true);
    const before = editor.getJSON();
    const target = editor.view.dom;
    const hover = dragFiles({
      target,
      name: "dragover",
      files: [file],
      x: 0,
      y: 0,
    });
    expect(hover.defaultPrevented).toBe(true);
    expect((hover as DragEvent).dataTransfer?.dropEffect).toBe("none");
    expect(
      dragFiles({ target, name: "drop", files: [file], x: 0, y: 0 })
        .defaultPrevented,
    ).toBe(true);
    expect(pasteFiles({ editor, files: [file] }).defaultPrevented).toBe(true);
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
