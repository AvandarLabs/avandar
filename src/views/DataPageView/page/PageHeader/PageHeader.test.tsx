import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { closeHistory, redoDepth, undoDepth } from "@tiptap/pm/history";
import { EditorContent } from "@tiptap/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { i18n } from "@/i18n/i18n";
import * as notifications from "@/utils/notifications/notify";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { JSONContent } from "@tiptap/core";

function _renderHeader(
  options: { content?: JSONContent[]; isReadOnly?: boolean } = {},
) {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), BlockGuards, PictureFilesExtension],
    editorProps: { transformPastedHTML: cleanPastedHtml },
    content: {
      type: "doc",
      content: options.content ?? [
        {
          type: "gadget",
          attrs: { id: "cases", kind: "sample", settings: {} },
        },
      ],
    },
  });
  editor.storage.pictureFiles.dataPageId = "saved-page" as DataPage.Id;
  editor.storage.pictureFiles.expectedAccountId = "opening-account" as User.Id;
  const session = {
    editor,
    isReadOnly: options.isReadOnly ?? false,
  } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <PageHeader />
          <EditorContent editor={editor} />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  return {
    editor,
    view,
    title: view.getByRole("textbox", { name: "Page title" }),
    openWithPointer: () => {
      fireEvent.click(view.getByRole("banner").lastElementChild!);
    },
    openingLine: () => {
      return view.getByRole("textbox", { name: "Opening line" });
    },
  };
}

it.each(["Enter", "ArrowDown"])(
  "%s from the title lets someone write before a first gadget",
  (key) => {
    const { editor, title, openingLine } = _renderHeader();
    try {
      fireEvent.keyDown(title, { key });
      fireEvent.change(openingLine(), { target: { value: "June report" } });
      expect(editor.state.doc.firstChild?.textContent).toBe("June report");
      expect(editor.state.doc.lastChild?.attrs.id).toBe("cases");
    } finally {
      cleanup();
      editor.destroy();
    }
  },
);

it("preserves the document and redo history when the opening line is left blank", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    const { schema, tr } = editor.state;
    editor.view.dispatch(
      closeHistory(tr.insert(0, schema.nodes.paragraph!.create())),
    );
    editor.commands.undo();
    const original = editor.state.doc;
    expect(redoDepth(editor.state)).toBe(1);
    openWithPointer();
    fireEvent.blur(openingLine());
    expect(editor.state.doc.eq(original)).toBe(true);
    expect(undoDepth(editor.state)).toBe(0);
    expect(redoDepth(editor.state)).toBe(1);
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("undoes the opening sentence and its new paragraph together", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    const original = editor.state.doc;
    openWithPointer();
    fireEvent.change(openingLine(), { target: { value: "The June figures." } });
    expect(editor.state.doc.firstChild?.textContent).toBe("The June figures.");
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("pastes a heading, link, and list above the first gadget in one undo step", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    const original = editor.state.doc;
    openWithPointer();
    fireEvent.paste(openingLine(), {
      clipboardData: {
        getData: (type: string) => {
          return type === "text/html"
            ? '<h2><a href="https://example.org/">June report</a></h2><ul><li><strong>Cases</strong></li></ul>'
            : "June report\nCases";
        },
      },
    });
    const { doc } = editor.state;
    expect(doc.childCount).toBe(3);
    const heading = doc.child(0);
    const list = doc.child(1);
    expect(heading.type.name).toBe("heading");
    expect(heading.firstChild?.marks[0]?.attrs.href).toBe(
      "https://example.org/",
    );
    expect(list.type.name).toBe("bulletList");
    expect(list.firstChild?.firstChild?.firstChild?.marks[0]?.type.name).toBe(
      "bold",
    );
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
    expect(undoDepth(editor.state)).toBe(0);
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("pastes plain text into new paragraphs above the first gadget", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    openWithPointer();
    fireEvent.paste(openingLine(), {
      clipboardData: {
        getData: (type: string) => {
          return type === "text/plain" ? "June report\nCounty figures" : "";
        },
      },
    });
    const { doc } = editor.state;
    expect(doc.childCount).toBe(3);
    expect(doc.child(0).textContent).toBe("June report");
    expect(doc.child(1).textContent).toBe("County figures");
    expect(doc.child(2).attrs.id).toBe("cases");
  } finally {
    cleanup();
    editor.destroy();
  }
});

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

function _pasteFiles(
  input: HTMLElement,
  {
    files,
    html = "",
    text = "",
  }: { files: File[]; html?: string; text?: string },
): void {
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
    const { editor, view, openWithPointer, openingLine } = _renderHeader();
    const { uploads } = editor.storage.pictureFiles;
    const upload = _mockPictureUpload();
    try {
      const original = editor.state.doc;
      const file = _pngFile();
      openWithPointer();
      _pasteFiles(openingLine(), { ...clipboard, files: [file] });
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
  const { editor, openWithPointer, openingLine } = _renderHeader();
  const { uploads } = editor.storage.pictureFiles;
  const upload = _mockPictureUpload();
  try {
    openWithPointer();
    _pasteFiles(openingLine(), {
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
  const { editor, openWithPointer, openingLine } = _renderHeader();
  const { uploads } = editor.storage.pictureFiles;
  const upload = _mockPictureUpload();
  const notifyError = vi
    .spyOn(notifications, "notifyError")
    .mockImplementation(() => {});
  try {
    const original = editor.state.doc;
    openWithPointer();
    const input = openingLine();
    _pasteFiles(input, {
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
    const { editor, openWithPointer, openingLine } = _renderHeader();
    const storage = editor.storage.pictureFiles;
    const upload = _mockPictureUpload();
    try {
      const original = editor.state.doc;
      openWithPointer();
      const input = openingLine();
      _pasteFiles(input, { files: [_pngFile()] });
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

it("offers a keyboard-focusable opening line button", () => {
  const { editor, view, openingLine } = _renderHeader();
  try {
    const button = view.getByRole("button", {
      name: "Write above the first block",
    });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.change(openingLine(), { target: { value: "Hello" } });
    expect(editor.state.doc.firstChild?.textContent).toBe("Hello");
    expect(editor.state.doc.lastChild?.attrs.id).toBe("cases");
  } finally {
    cleanup();
    editor.destroy();
  }
});

it.each([
  {
    type: "row",
    attrs: { id: "row" },
    content: [
      {
        type: "column",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Left" }] },
        ],
      },
      {
        type: "column",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Right" }] },
        ],
      },
    ],
  },
  {
    type: "container",
    attrs: { id: "box", title: "Note", surface: "info" },
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Intro" }] },
    ],
  },
])("opens above a first $type without changing it", (first) => {
  const { editor, view, openingLine } = _renderHeader({ content: [first] });
  try {
    const original = editor.state.doc.firstChild!.toJSON();
    fireEvent.click(
      view.getByRole("button", { name: "Write above the first block" }),
    );
    fireEvent.keyDown(openingLine(), { key: "Escape" });
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.firstChild!.toJSON()).toEqual(original);
    fireEvent.click(
      view.getByRole("button", { name: "Write above the first block" }),
    );
    fireEvent.change(openingLine(), { target: { value: "Hello" } });
    expect(editor.state.doc.child(0).textContent).toBe("Hello");
    expect(editor.state.doc.child(1).toJSON()).toEqual(original);
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("focuses an empty first paragraph instead of creating an opening input", () => {
  const { editor, view } = _renderHeader({ content: [{ type: "paragraph" }] });
  const focusSpy = vi.spyOn(editor.view, "focus");
  try {
    fireEvent.click(
      view.getByRole("button", { name: "Write above the first block" }),
    );
    expect(view.queryByRole("textbox", { name: "Opening line" })).toBeNull();
    expect(editor.state.doc.childCount).toBe(1);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(editor.state.selection.from).toBe(1);
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("does not expose the opening trigger on a read-only page", () => {
  const { editor, view } = _renderHeader({ isReadOnly: true });
  try {
    expect(
      view.queryByRole("button", { name: "Write above the first block" }),
    ).toBeNull();
  } finally {
    cleanup();
    editor.destroy();
  }
});

it.each(["Add a cover picture", "Add a logo"])(
  "offers %s before the title",
  (name) => {
    const { editor, view, title } = _renderHeader();
    try {
      const button = view.getByRole("button", { name });
      expect(
        button.compareDocumentPosition(title) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    } finally {
      cleanup();
      editor.destroy();
    }
  },
);
