// @vitest-environment happy-dom
/** Exercises the editor's picture controls and file choice. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import { PictureBlockView } from "./PictureBlockView";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureUpload } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";

const editors: Editor[] = [];
afterEach(() => {
  cleanup();
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _makePictureViewProps(editable = true) {
  const editor = new Editor({
    editable,
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      content: [{ type: "image", attrs: { id: "image", picture: null, alt: "" } }],
    },
  });
  editors.push(editor);
  const storage = editor.storage.pictureFiles;
  storage.dataPageId = "page" as DataPage.Id;
  storage.expectedAccountId = "account" as User.Id;
  return {
    editor,
    node: editor.state.doc.firstChild!,
    decorations: [],
    getPos: () => {
      return 0;
    },
  };
}

function _open(editable = true) {
  const props = _makePictureViewProps(editable);
  const start = vi.spyOn(props.editor.storage.pictureFiles.uploads, "start");
  start.mockImplementation(() => {});
  const result = render(
    <MantineProvider>
      <I18nProvider i18n={i18n}>
        <PictureBlockView {...props} />
      </I18nProvider>
    </MantineProvider>,
  );
  return { ...result, start };
}

it("chooses a file with the editor's opening account", () => {
  const { container, start } = _open();
  const input =
    container.querySelector<HTMLInputElement>('input[type="file"]')!;
  const click = vi.spyOn(input, "click");
  fireEvent.click(screen.getByRole("button", { name: /choose a picture/i }));
  expect(click).toHaveBeenCalledOnce();
  const file = new File(["picture"], "a.png", { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({
      key: "image",
      file,
      dataPageId: "page",
      expectedAccountId: "account",
    }),
  );
});

it("leaves an empty read-only picture without controls", () => {
  _open(false);
  expect(screen.queryByRole("button")).toBeNull();
});

it("mounts a node view for an inserted picture and prevents dragging it", async () => {
  const { EditorContent, useEditor } = await import("@tiptap/react");
  const { createDataPageNodes } =
    await import("@/views/DataPageView/document/createDataPageNodes");
  const { createDataPageNodeViews } =
    await import("@/views/DataPageView/editor/nodeViews/createDataPageNodeViews");
  const { PictureFilesExtension } =
    await import("@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension");
  const { NodeSelection } = await import("@tiptap/pm/state");
  const { PictureKeys } =
    await import("@/views/DataPageView/pictures/PictureKeys/PictureKeys");
  let activeEditor: ReturnType<typeof useEditor>;
  function Page() {
    const editor = useEditor({
      extensions: [
        ...createDataPageNodes(createDataPageNodeViews({} as never)),
        PictureFilesExtension,
        PictureKeys,
      ],
      content: {
        type: "doc",
        content: [{ type: "paragraph", attrs: { id: "text" } }],
      },
    });
    activeEditor = editor;
    return <EditorContent editor={editor} />;
  }
  const { container } = render(
    <MantineProvider>
      <I18nProvider i18n={i18n}>
        <Page />
      </I18nProvider>
    </MantineProvider>,
  );
  const { act, waitFor } = await import("@testing-library/react");
  await waitFor(() => {
    expect(activeEditor).toBeTruthy();
  });
  activeEditor!.storage.pictureFiles.dataPageId = "page" as DataPage.Id;
  act(() => {
    activeEditor!.commands.insertContentAt(0, {
      type: "image",
      attrs: { id: "inserted", picture: null, alt: "" },
    });
  });
  await waitFor(() => {
    expect(
      container.querySelector('[data-tile-id="inserted"] button'),
    ).toBeTruthy();
  });
  const outer = container.querySelector('[data-tile-id="inserted"]')!;
  const hover = new DragEvent("dragover", { bubbles: true, cancelable: true });
  Object.defineProperty(hover, "dataTransfer", {
    value: { types: ["Files"], dropEffect: "" },
  });
  act(() => {
    outer.querySelector("button")!.dispatchEvent(hover);
  });
  expect(hover.defaultPrevented).toBe(true);
  expect(screen.getByText("Drop to add")).toBeTruthy();
  expect(container.querySelector("[data-drop-line]")).toBeNull();
  act(() => {
    outer.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
  });
  expect(screen.queryByText("Drop to add")).toBeNull();
  act(() => {
    activeEditor!.view.dispatch(
      activeEditor!.state.tr.setSelection(
        NodeSelection.create(activeEditor!.state.doc, 0),
      ),
    );
  });
  expect(activeEditor!.state.selection).toBeInstanceOf(NodeSelection);
  act(() => {
    activeEditor!.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
  });
  expect(document.activeElement).toBe(outer.querySelector("button"));
  const drag = new Event("dragstart", { bubbles: true, cancelable: true });
  outer.querySelector("button")!.dispatchEvent(drag);
  expect(drag.defaultPrevented).toBe(true);
});

it("hides the working preview and controls when the session becomes read-only", async () => {
  const { DataPageEditorSessionContext } =
    await import("@/views/DataPageView/page/DataPageEditorSession");
  const props = _makePictureViewProps();
  vi.spyOn(props.editor.storage.pictureFiles.uploads, "get").mockReturnValue({
    status: "working",
    previewAddress: "blob:preview",
  });
  const page = (isReadOnly: boolean) => {
    return (
      <MantineProvider>
        <I18nProvider i18n={i18n}>
          <DataPageEditorSessionContext.Provider
            value={{ isReadOnly } as never}
          >
            <PictureBlockView {...props} />
          </DataPageEditorSessionContext.Provider>
        </I18nProvider>
      </MantineProvider>
    );
  };
  const { rerender } = render(page(false));
  expect(screen.getByLabelText("Adding picture")).toHaveAttribute(
    "aria-busy",
    "true",
  );
  expect(screen.getByRole("status").textContent).toBe("Adding picture");
  rerender(page(true));
  expect(screen.queryByLabelText("Adding picture")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("does not announce an earlier success after a replacement fails", async () => {
  const updates =
    await import("@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock");
  const update = vi.spyOn(updates, "updatePictureBlock").mockReturnValue(true);
  let state: PictureUpload | undefined;
  const props = _makePictureViewProps();
  const { uploads } = props.editor.storage.pictureFiles;
  const start = vi.spyOn(uploads, "start").mockImplementation(() => {});
  vi.spyOn(uploads, "get").mockImplementation(() => {
    return state;
  });
  const page = () => {
    return (
      <MantineProvider>
        <I18nProvider i18n={i18n}>
          <PictureBlockView {...props} />
        </I18nProvider>
      </MantineProvider>
    );
  };
  const { container, rerender } = render(page());
  const chooseFile = () => {
    return fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
  };
  chooseFile();
  const { act } = await import("@testing-library/react");
  act(() => {
    start.mock.calls[0]![0].onStored({ fileId: "first", width: 1, height: 1 });
  });
  expect(screen.getByRole("status").textContent).toBe("Picture added");
  chooseFile();
  state = { status: "working", previewAddress: "blob:replacement" };
  rerender(page());
  expect(screen.getByRole("status").textContent).toBe("Adding picture");
  state = { status: "failed" };
  rerender(page());
  expect(screen.getByRole("status").textContent).toBe("");
  expect(screen.getByText("The picture was not added.")).toBeTruthy();
  update.mockRestore();
});
