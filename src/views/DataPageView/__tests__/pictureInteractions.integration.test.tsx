// @vitest-environment happy-dom
/** Exercises picture controls against the page editor and its history. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { EditorContent } from "@tiptap/react";
import { afterEach, expect, it, vi } from "vitest";
import * as desktop from "$/platform/isDesktop";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { createDataPageNodeViews } from "@/views/DataPageView/editor/nodeViews/createDataPageNodeViews";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import { PictureKeys } from "@/views/DataPageView/pictures/PictureKeys/PictureKeys";
import type { DataPage } from "$/models/DataPage/DataPage";

function open(
  content: object[],
  session?: {
    isReadOnly: boolean;
    saving: { getSnapshot: () => { status: string } };
  },
) {
  const editor = new Editor({
    extensions: [
      ...createDataPageNodes(createDataPageNodeViews({} as never)),
      PictureFilesExtension,
      PictureKeys,
      BlockGuards,
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: { type: "doc", content },
  });
  editor.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  const start = vi.spyOn(editor.storage.pictureFiles.uploads, "start");
  start.mockImplementation(() => {});
  const listeners = new Set<() => void>();
  const subscribe = editor.storage.pictureFiles.uploads.subscribe;
  vi.spyOn(editor.storage.pictureFiles.uploads, "subscribe").mockImplementation(
    (listener: () => void) => {
      listeners.add(listener);
      const unsubscribe = subscribe(listener);
      return () => {
        listeners.delete(listener);
        unsubscribe();
      };
    },
  );
  const rendered = render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider>
        <I18nProvider i18n={i18n}>
          <DataPageEditorSessionContext.Provider value={session as never}>
            <EditorContent editor={editor} />
          </DataPageEditorSessionContext.Provider>
        </I18nProvider>
      </MantineProvider>
    </QueryClientProvider>,
  );
  return {
    editor,
    start,
    notifyUploads: () => {
      listeners.forEach((listener) => {
        return listener();
      });
    },
    ...rendered,
  };
}
const paragraph = {
  type: "paragraph",
  attrs: { id: "text" },
  content: [{ type: "text", text: "Hello" }],
};
const image = (picture: object | null) => {
  return {
    type: "image",
    attrs: { id: "image", picture, alt: "" },
  };
};
function upload(
  container: HTMLElement,
  start: ReturnType<typeof open>["start"],
) {
  fireEvent.change(container.querySelector("input[type=file]")!, {
    target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
  });
  act(() => {
    start.mock.calls
      .at(-1)![0]
      .onStored({ fileId: "new.png", width: 100, height: 100 });
  });
}
function goUndo(editor: Editor) {
  act(() => {
    undo(editor.state, editor.view.dispatch);
  });
}
afterEach(() => {
  document.body.replaceChildren();
});

it("undoes a file applied to an existing empty picture without removing the block", async () => {
  const { editor, container, start } = open([image(null), paragraph]);
  await waitFor(() => {
    return expect(container.querySelector("input[type=file]")).toBeTruthy();
  });
  upload(container, start);
  goUndo(editor);
  expect(editor.state.doc.firstChild?.type.name).toBe("image");
  expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
  act(() => {
    editor.destroy();
  });
});

it("undoes a menu-added picture and its first file together, and restores both on redo", async () => {
  const { editor, container, start } = open([paragraph]);
  const before = editor.getJSON();
  act(() => {
    AddLine.open(editor.view, 0);
  });
  await act(async () => {
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
  });
  act(() => {
    editor.view.dispatch(editor.state.tr.insertText("picture"));
  });
  await act(async () => {
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
  });
  await waitFor(() => {
    return expect(
      screen.getByRole("option", { name: /picture/i }),
    ).toBeTruthy();
  });
  fireEvent.click(screen.getByRole("option", { name: /picture/i }));
  await waitFor(() => {
    return expect(container.querySelector("input[type=file]")).toBeTruthy();
  });
  upload(container, start);
  goUndo(editor);
  expect(editor.getJSON()).toEqual(before);
  act(() => {
    redo(editor.state, editor.view.dispatch);
  });
  expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
    fileId: "new.png",
  });
  act(() => {
    editor.destroy();
  });
});

it("undoes a menu replacement separately after a drop fills a spot added from the slash menu", async () => {
  const { editor, container, start } = open([paragraph]);
  try {
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await act(async () => {
      await new Promise((resolve) => {
        return setTimeout(resolve, 0);
      });
    });
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("picture"));
    });
    await act(async () => {
      await new Promise((resolve) => {
        return setTimeout(resolve, 0);
      });
    });
    await waitFor(() => {
      return expect(
        screen.getByRole("option", { name: /picture/i }),
      ).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("option", { name: /picture/i }));
    const spot = await screen.findByRole("button", {
      name: /choose a picture/i,
    });
    const file = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "dropped.png",
    );
    const drop = new DragEvent("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(drop, "dataTransfer", {
      value: { files: [file], types: ["Files"], dropEffect: "" },
    });
    act(() => {
      spot.dispatchEvent(drop);
    });
    await waitFor(() => {
      return expect(start).toHaveBeenCalledOnce();
    });
    act(() => {
      start.mock.calls[0]![0].onStored({
        fileId: "dropped.png",
        width: 100,
        height: 100,
      });
    });
    expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
      fileId: "dropped.png",
    });

    fireEvent.click(
      await screen.findByRole("button", { name: /change this picture/i }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /choose another picture/i }),
    );
    upload(container, start);
    expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
      fileId: "new.png",
    });

    goUndo(editor);
    expect(editor.state.doc.lastChild?.attrs.picture).toEqual({
      fileId: "dropped.png",
    });
    goUndo(editor);
    expect(editor.state.doc.lastChild?.type.name).toBe("image");
    expect(editor.state.doc.lastChild?.attrs.picture).toBeNull();
    goUndo(editor);
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.firstChild?.textContent).toBe("Hello");
  } finally {
    act(() => {
      editor.destroy();
    });
  }
});

it("starts a line below a selected picture on Enter", async () => {
  const { editor } = open([image(null)]);
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
    );
  });
  act(() => {
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  expect(editor.state.doc.childCount).toBe(2);
  expect(editor.state.doc.lastChild?.type.name).toBe("paragraph");
  act(() => {
    editor.destroy();
  });
});

it("undoes removing a picture through its menu", async () => {
  const { editor } = open([image({ fileId: "old.png" }), paragraph]);
  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  expect(editor.state.doc.firstChild?.type.name).toBe("paragraph");
  goUndo(editor);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "old.png",
  });
  act(() => {
    editor.destroy();
  });
});

it("undoes replacing a picture through its menu", async () => {
  const { editor, container, start } = open([
    image({ fileId: "old.png" }),
    paragraph,
  ]);
  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /choose another picture/i }),
  );
  upload(container, start);
  goUndo(editor);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: "old.png",
  });
  act(() => {
    editor.destroy();
  });
});

it("closes the menu on Escape before Escape selects the picture from a control", async () => {
  const { editor, container } = open([image({ fileId: "old.png" }), paragraph]);
  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  const description = await screen.findByRole("textbox", {
    name: /describe it for people/i,
  });
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)),
    );
  });
  fireEvent.keyDown(description, { key: "Escape" });
  expect(editor.state.selection).toBeInstanceOf(TextSelection);
  await waitFor(() => {
    return expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
  const control = container.querySelector(
    'input[aria-label="Describe this picture"]',
  )!;
  fireEvent.keyDown(control, { key: "Escape" });
  expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  expect(editor.state.selection.from).toBe(0);
  act(() => {
    editor.destroy();
  });
});

it.each(["stale", "refused"] as const)(
  "ignores a completed file when the saver is already %s",
  async (stopped) => {
    let status = "saved";
    const session = {
      isReadOnly: false,
      saving: {
        getSnapshot: () => {
          return { status };
        },
      },
    };
    const { editor, container, start } = open(
      [image(null), paragraph],
      session,
    );
    await waitFor(() => {
      return expect(container.querySelector("input[type=file]")).toBeTruthy();
    });
    status = stopped;
    upload(container, start);
    expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
    act(() => {
      editor.destroy();
    });
  },
);

it("announces a picture after it is added", async () => {
  const { editor, container, start } = open([image(null), paragraph]);
  await waitFor(() => {
    return expect(container.querySelector("input[type=file]")).toBeTruthy();
  });
  upload(container, start);
  expect(screen.getByRole("status").textContent).toBe("Picture added");
  act(() => {
    editor.destroy();
  });
});

it("focuses the menu description and returns focus to the trigger on Escape", async () => {
  const { editor } = open([image({ fileId: "old.png" }), paragraph]);
  const trigger = await screen.findByRole("button", {
    name: /change this picture/i,
  });
  trigger.focus();
  fireEvent.click(trigger);
  const field = await screen.findByRole("textbox", {
    name: /describe it for people/i,
  });
  await waitFor(() => {
    return expect(document.activeElement).toBe(field);
  });
  const caption = field.closest("[role=dialog]")!.querySelector("input")!;
  caption.focus();
  fireEvent.change(caption, { target: { value: "Caption" } });
  expect(document.activeElement).toBe(caption);
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)),
    );
  });
  fireEvent.keyDown(caption, { key: "Escape" });
  expect(editor.state.selection).toBeInstanceOf(TextSelection);
  await waitFor(() => {
    return expect(document.activeElement).toBe(trigger);
  });
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  act(() => {
    editor.destroy();
  });
});

it("closes the picture menu when clicking outside", async () => {
  const { editor } = open([image({ fileId: "old.png" }), paragraph]);
  const trigger = await screen.findByRole("button", {
    name: /change this picture/i,
  });
  trigger.focus();
  fireEvent.click(trigger);
  await screen.findByRole("textbox", { name: /describe it for people/i });
  fireEvent.mouseDown(document.body);
  fireEvent.click(document.body);
  await waitFor(() => {
    return expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });
  act(() => {
    editor.destroy();
  });
});

it("keeps a left-behind spot choosable, shows refusals, and clears provenance after success", async () => {
  const leftBehind = {
    type: "image",
    attrs: {
      id: "image",
      picture: null,
      alt: "A chart",
      caption: "Sales",
      isPictureLeftBehind: true,
    },
  };
  const { editor, container, start, notifyUploads } = open([
    leftBehind,
    paragraph,
  ]);
  const chooser = await screen.findByRole("button", {
    name: /choose a picture/i,
  });
  expect(chooser.textContent).toContain(
    "The picture itself was not copied. Choose it again.",
  );
  const fileInput = container.querySelector(
    "input[type=file]",
  ) as HTMLInputElement;
  const click = vi.spyOn(fileInput, "click");
  fireEvent.click(chooser);
  expect(click).toHaveBeenCalledOnce();
  fireEvent.change(fileInput, {
    target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
  });
  const get = vi
    .spyOn(editor.storage.pictureFiles.uploads, "get")
    .mockReturnValue({ status: "refused", reason: "wrong_type" });
  act(() => {
    notifyUploads();
  });
  await waitFor(() => {
    return expect(
      screen.getByRole("button", { name: /choose a picture/i }).textContent,
    ).toContain("Use a PNG, JPEG or WebP picture");
  });
  expect(screen.queryByText(/picture itself was not copied/i)).toBeNull();
  expect(
    (
      screen.getByRole("button", {
        name: /choose a picture/i,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  get.mockReturnValue(undefined);
  act(() => {
    start.mock.calls
      .at(-1)![0]
      .onStored({ fileId: "new.png", width: 100, height: 100 });
  });
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    picture: { fileId: "new.png" },
    alt: "A chart",
    caption: "Sales",
    isPictureLeftBehind: false,
  });
  act(() => {
    editor.destroy();
  });
});

it("cancels a native image drag before the editor retains dragging state", async () => {
  const { editor, container } = open([
    image({ url: "https://example.com/picture.png" }),
    paragraph,
  ]);
  const img = await waitFor(() => {
    const element = container.querySelector("img[data-page-picture]");
    expect(element).toBeTruthy();
    return element!;
  });
  const drag = new Event("dragstart", { bubbles: true, cancelable: true });
  const dataTransfer = {
    clearData: vi.fn(),
    setData: vi.fn(),
    setDragImage: vi.fn(),
    effectAllowed: "",
    files: [],
    types: [],
  };
  Object.defineProperty(drag, "dataTransfer", { value: dataTransfer });
  let preventedAtTarget = false;
  img.addEventListener(
    "dragstart",
    (event) => {
      preventedAtTarget = event.defaultPrevented;
    },
    { once: true },
  );
  act(() => {
    img.dispatchEvent(drag);
  });
  expect(drag.defaultPrevented).toBe(true);
  expect(preventedAtTarget).toBe(true);
  expect(dataTransfer.setData).not.toHaveBeenCalled();
  expect(editor.view.dragging).toBeFalsy();
  act(() => {
    editor.destroy();
  });
});

it.each(["desktop", "workspace"] as const)(
  "explains why replacing a picture is unavailable in %s",
  async (reason) => {
    const desktopSpy = vi
      .spyOn(desktop, "isDesktop")
      .mockReturnValue(reason === "desktop");
    const { editor, container } = open([
      image({ fileId: "old.png" }),
      paragraph,
    ]);
    if (reason === "workspace") {
      editor.storage.pictureFiles.dataPageId = undefined;
    }
    const trigger = await screen.findByRole("button", {
      name: /change this picture/i,
    });
    trigger.focus();
    fireEvent.click(trigger);
    const description = await screen.findByRole("textbox", {
      name: /describe it for people/i,
    });
    const choice = screen
      .getByText("Choose another picture")
      .closest("button")!;
    expect((choice as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByText(
        reason === "desktop"
          ? "Add pictures in your browser. They show up here as descriptions."
          : "Pictures can be added once the page is saved in a workspace.",
      ),
    ).toBeTruthy();
    expect(description).toBeTruthy();
    expect(screen.getByText("Remove").closest("button")?.disabled).toBe(false);
    const click = vi.spyOn(
      container.querySelector<HTMLInputElement>("input[type=file]")!,
      "click",
    );
    fireEvent.click(choice);
    expect(click).not.toHaveBeenCalled();
    act(() => {
      editor.destroy();
    });
    desktopSpy.mockRestore();
  },
);
