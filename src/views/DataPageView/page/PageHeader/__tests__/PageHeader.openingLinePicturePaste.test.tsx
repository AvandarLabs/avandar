/** Exercises pasted picture files from the header's opening line. */
import { act, cleanup, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import * as notifications from "@/utils/notifications/notify";
import { renderPageHeader } from "./PageHeader.fixtures";
import type { User } from "$/models/User/User";

function _pngFile(): File {
  const base64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=";
  const bytes = Uint8Array.from(atob(base64), (byte) => {
    return byte.charCodeAt(0);
  });
  return new File([bytes], "picture.png", { type: "image/png" });
}

function _mockPictureUpload() {
  return vi.spyOn(DataPagePictureClient, "upload").mockResolvedValue({
    status: "stored",
    fileId: "stored.png",
    width: 1,
    height: 1,
  });
}

function _pasteFiles({
  input,
  files,
  html = "",
  text = "",
}: {
  input: HTMLElement;
  files: File[];
  html?: string;
  text?: string;
}): void {
  fireEvent.paste(input, {
    clipboardData: {
      files,
      getData: (type: string) => {
        if (type === "text/html") {
          return html;
        }
        return type === "text/plain" ? text : "";
      },
    },
  });
}

it.each([
  {
    label: "an image-only HTML wrapper and a plain-text URL",
    html: '<img src="https://example.org/picture.png" alt="Picture">',
    text: "https://example.org/picture.png",
  },
  { label: "no text or HTML" },
])(
  "pastes one picture above the first gadget with $label",
  async (clipboard) => {
    const { editor, view, openWithPointer, openingLine } = renderPageHeader();
    const { uploads } = editor.storage.pictureFiles;
    const upload = _mockPictureUpload();
    try {
      const original = editor.state.doc;
      const file = _pngFile();
      openWithPointer();
      _pasteFiles({ input: openingLine(), ...clipboard, files: [file] });
      await act(async () => {
        await uploads.waitUntilIdle();
      });
      expect(upload).toHaveBeenCalledExactlyOnceWith({
        dataPageId: "saved-page",
        expectedAccountId: "opening-account",
        file,
      });
      const { doc } = editor.state;
      expect(
        doc.children.map((node) => {
          return node.type.name;
        }),
      ).toEqual(["image", "gadget"]);
      expect(doc.firstChild?.attrs.picture).toEqual({ fileId: "stored.png" });
      expect(doc.lastChild?.attrs.id).toBe("cases");
      expect(view.queryByRole("textbox", { name: "Opening line" })).toBeNull();
      expect(document.activeElement).toBe(editor.view.dom);
      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.eq(original)).toBe(true);
    } finally {
      upload.mockRestore();
      cleanup();
      editor.destroy();
    }
  },
);

it("pastes the rich text from a clipboard with both a caption and an image file", async () => {
  const { editor, openWithPointer, openingLine } = renderPageHeader();
  const { uploads } = editor.storage.pictureFiles;
  const upload = _mockPictureUpload();
  try {
    openWithPointer();
    _pasteFiles({
      input: openingLine(),
      files: [_pngFile()],
      html: '<h2>June report<img src="https://example.org/picture.png"></h2>',
      text: "June report",
    });
    await act(async () => {
      await uploads.waitUntilIdle();
    });
    const { doc } = editor.state;
    expect(
      doc.children.map((node) => {
        return node.type.name;
      }),
    ).toEqual(["heading", "gadget"]);
    expect(doc.firstChild?.textContent).toBe("June report");
    expect(upload).not.toHaveBeenCalled();
  } finally {
    upload.mockRestore();
    cleanup();
    editor.destroy();
  }
});

it("shows one refusal for an unsupported file with an image wrapper and URL", async () => {
  const { editor, openWithPointer, openingLine } = renderPageHeader();
  const { uploads } = editor.storage.pictureFiles;
  const upload = _mockPictureUpload();
  const notifyError = vi
    .spyOn(notifications, "notifyError")
    .mockImplementation(() => {});
  try {
    const original = editor.state.doc;
    openWithPointer();
    const input = openingLine();
    _pasteFiles({
      input,
      files: [new File(["unsupported"], "picture.gif", { type: "image/gif" })],
      html: '<img src="https://example.org/picture.gif">',
      text: "https://example.org/picture.gif",
    });
    await act(async () => {
      await uploads.waitUntilIdle();
    });
    expect(notifyError).toHaveBeenCalledExactlyOnceWith(
      "Use a PNG, JPEG or WebP picture",
    );
    expect(upload).not.toHaveBeenCalled();
    expect(editor.state.doc.eq(original)).toBe(true);
    expect(document.activeElement).toBe(input);
  } finally {
    notifyError.mockRestore();
    upload.mockRestore();
    cleanup();
    editor.destroy();
  }
});

it.each(["stale", "changed account"] as const)(
  "leaves the page untouched when the pending opening picture paste is %s",
  async (state) => {
    const { editor, openWithPointer, openingLine } = renderPageHeader();
    const storage = editor.storage.pictureFiles;
    const upload = _mockPictureUpload();
    try {
      const original = editor.state.doc;
      openWithPointer();
      const input = openingLine();
      _pasteFiles({ input, files: [_pngFile()] });
      expect(storage.uploads.getWorkingCount()).toBe(1);
      if (state === "stale") {
        storage.getSavingStatus = () => {
          return "stale";
        };
      } else {
        storage.expectedAccountId = "new-account" as User.Id;
      }
      await act(async () => {
        await storage.uploads.waitUntilIdle();
      });
      expect(editor.state.doc.eq(original)).toBe(true);
      expect(upload).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(input);
    } finally {
      upload.mockRestore();
      cleanup();
      editor.destroy();
    }
  },
);
