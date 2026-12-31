/** Behavioral checks for cover and logo editing in the page header. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import * as desktop from "$/platform/isDesktop";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import { setUpSavingTest } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/__tests__/createDataPageSaverFixture";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

const editors: Editor[] = [];
afterEach(() => {
  cleanup();
  editors.splice(0).forEach((editor) => {
    editor.destroy();
  });
});

function _setup({
  header = { title: "" },
  isReadOnly = false,
}: {
  header?: Record<string, unknown>;
  isReadOnly?: boolean;
} = {}) {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), PictureFilesExtension],
    content: {
      type: "doc",
      attrs: { header },
      content: [{ type: "paragraph" }],
    },
  });
  editors.push(editor);
  const storage = editor.storage.pictureFiles;
  storage.dataPageId = "page" as DataPage.Id;
  storage.expectedAccountId = "account" as User.Id;
  const start = vi.spyOn(storage.uploads, "start").mockImplementation(() => {});
  const session = {
    editor,
    isReadOnly,
    saving: {
      getSnapshot: () => {
        return { status: "saved" };
      },
    },
  } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <QueryClientProvider client={new QueryClient()}>
          <DataPageEditorSessionContext.Provider value={session}>
            <PageHeader />
          </DataPageEditorSessionContext.Provider>
        </QueryClientProvider>
      </MantineProvider>
    </I18nProvider>,
  );
  return { editor, storage, session, start, view };
}

it.each(["cover", "logo"] as const)(
  "adds a %s with one undo while keeping a newer title",
  (part) => {
    const { editor, start, view } = _setup();
    const file = new File(["picture"], "picture.png", { type: "image/png" });
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, { target: { files: [file] } });
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0]![0].expectedAccountId).toBe("account");
    fireEvent.change(view.getByRole("textbox", { name: "Page title" }), {
      target: { value: "New title" },
    });
    act(() => {
      start.mock.calls[0]![0].onStored({ fileId: "one", width: 1, height: 1 });
    });
    expect(getDataPageAttribute(editor.state, "header")).toMatchObject({
      title: "New title",
      [part]: { picture: { fileId: "one" }, alt: "" },
    });
    act(() => {
      editor.commands.undo();
    });
    expect(getDataPageAttribute(editor.state, "header")).toEqual({
      title: "New title",
    });
  },
);

it.each(["cover", "logo"] as const)(
  "ignores a %s upload after editability or account changes",
  (part) => {
    const { editor, storage, start, view } = _setup();
    const file = new File(["picture"], "picture.png", { type: "image/png" });
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, { target: { files: [file] } });
    storage.expectedAccountId = "other" as User.Id;
    act(() => {
      start.mock.calls[0]![0].onStored({ fileId: "one", width: 1, height: 1 });
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
    storage.expectedAccountId = "account" as User.Id;
    editor.setEditable(false);
    act(() => {
      start.mock.calls[0]![0].onStored({ fileId: "one", width: 1, height: 1 });
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
  },
);

it.each(["cover", "logo"] as const)(
  "shows an empty %s spot and saves only its description",
  (part) => {
    const { editor, view } = _setup({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    expect(
      view.queryByRole("button", {
        name: part === "cover" ? "Add a cover picture" : "Add a logo",
      }),
    ).toBeNull();
    expect(view.getByRole("button", { name: /Choose a picture/ })).toBeTruthy();
    const description = view.getByRole("textbox", {
      name: "Describe this picture",
    });
    fireEvent.change(description, { target: { value: "A view" } });
    fireEvent.blur(description);
    expect(getDataPageAttribute(editor.state, "header")).toEqual({
      title: "Title",
      [part]: { picture: null, alt: "A view" },
    });
  },
);

it.each(["cover", "logo"] as const)(
  "hides an empty %s and editing actions from readers",
  (part) => {
    const { view } = _setup({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
      isReadOnly: true,
    });
    expect(view.queryByRole("button")).toBeNull();
    expect(
      view.queryByRole("textbox", { name: "Describe this picture" }),
    ).toBeNull();
  },
);

it.each(["cover", "logo"] as const)(
  "removes the %s field and restores its description on undo",
  async (part) => {
    const original = { picture: { fileId: "missing" }, alt: "A view" };
    const { editor, view } = _setup({
      header: { title: "Title", [part]: original },
    });
    fireEvent.click(view.getByRole("button", { name: "Change this picture" }));
    fireEvent.click((await view.findAllByText("Remove")).at(-1)!);
    expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
    act(() => {
      editor.commands.undo();
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual(
      original,
    );
  },
);

it.each(["cover", "logo"] as const)(
  "lets an author choose a missing undescribed %s again",
  (part) => {
    const { view } = _setup({
      header: {
        title: "Title",
        [part]: { picture: { fileId: "missing" }, alt: "" },
      },
    });
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    const click = vi.spyOn(input, "click");
    fireEvent.click(
      view.getByRole("button", { name: "Picture without a description" }),
    );
    expect(click).toHaveBeenCalledOnce();
  },
);

it.each(["cover", "logo"] as const)(
  "does not restore a %s changed and undone while an upload waits",
  (part) => {
    const original = { picture: { fileId: "old" }, alt: "" };
    const { editor, start, view } = _setup({
      header: { title: "Title", [part]: original },
    });
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    act(() => {
      setDataPageAttribute(editor, {
        name: "header",
        value: { title: "Title" },
      });
      editor.commands.undo();
    });
    act(() => {
      start.mock.calls[0]![0].onStored({ fileId: "new", width: 1, height: 1 });
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual(
      original,
    );
  },
);

it.each(["cover", "logo"] as const)(
  "checks the live saver before applying a %s upload",
  async (part) => {
    const { editor, session, start, view } = _setup();
    const { saver } = setUpSavingTest([{ status: "stale" }]);
    session.saving = { ...session.saving, getSnapshot: saver.getSnapshot };
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    saver.markChanged();
    await saver.saveNow();
    expect(saver.getSnapshot().status).toBe("stale");
    act(() => {
      start.mock.calls[0]![0].onStored({ fileId: "new", width: 1, height: 1 });
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
    saver.dispose();
  },
);

it.each(["cover", "logo"] as const)(
  "hides a missing undescribed %s from readers",
  (part) => {
    const { view } = _setup({
      header: {
        title: "Title",
        [part]: { picture: { fileId: "missing" }, alt: "" },
      },
      isReadOnly: true,
    });
    expect(view.queryByText("Picture without a description")).toBeNull();
    expect(view.queryByRole("button")).toBeNull();
  },
);

it.each(["cover", "logo"] as const)(
  "removes an empty %s in one undo and keeps its spot actionable",
  (part) => {
    const original = { picture: null, alt: "Existing description" };
    const { editor, view } = _setup({
      header: { title: "Title", [part]: original },
    });
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    const click = vi.spyOn(input, "click");
    fireEvent.click(view.getByRole("button", { name: /Choose a picture/ }));
    expect(click).toHaveBeenCalledOnce();
    fireEvent.click(view.getByRole("button", { name: "Remove" }));
    expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
    act(() => {
      editor.commands.undo();
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual(
      original,
    );
  },
);

it.each(["cover", "logo"] as const)(
  "shows a failed %s replacement and offers retry",
  (part) => {
    const original = { picture: { fileId: "old" }, alt: "A view" };
    const { editor, storage, view } = _setup({
      header: { title: "Title", [part]: original },
    });
    const failed = { status: "failed" } as const;
    vi.spyOn(storage.uploads, "get").mockImplementation((key) => {
      return key === `header-${part}` ? failed : undefined;
    });
    const retry = vi
      .spyOn(storage.uploads, "tryAgain")
      .mockImplementation(() => {});
    act(() => {
      setDataPageAttribute(editor, {
        name: "header",
        value: { title: "New title", [part]: original },
      });
    });
    expect(view.getByText("The picture was not added.")).toBeTruthy();
    fireEvent.click(view.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledWith(`header-${part}`);
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual(
      original,
    );
  },
);

it.each(["cover", "logo"] as const)(
  "does not suggest dropping onto a %s spot",
  (part) => {
    const { view } = _setup({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    expect(view.queryByText("or drop one here")).toBeNull();
  },
);

it.each([
  ["cover", "failed"],
  ["cover", "refused"],
  ["logo", "failed"],
  ["logo", "refused"],
] as const)(
  "removes a %s after a %s replacement and restores its add action",
  async (part, outcome) => {
    const upload = vi.spyOn(DataPagePictureClient, "upload");
    if (outcome === "failed") {
      upload.mockRejectedValue(new Error("offline"));
    } else {
      upload.mockResolvedValue({ status: "refused", reason: "wrong_type" });
    }
    const { editor, storage, start, view } = _setup({
      header: {
        title: "Title",
        [part]: { picture: { fileId: "old" }, alt: "A view" },
      },
    });
    start.mockRestore();
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    await act(async () => {
      await storage.uploads.waitUntilIdle();
    });
    expect(storage.uploads.get(`header-${part}`)?.status).toBe(outcome);
    fireEvent.click(view.getByRole("button", { name: "Change this picture" }));
    fireEvent.click((await view.findAllByText("Remove")).at(-1)!);
    expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
    expect(storage.uploads.get(`header-${part}`)).toBeUndefined();
    expect(
      view.getByRole("button", {
        name: part === "cover" ? "Add a cover picture" : "Add a logo",
      }),
    ).toBeTruthy();
    upload.mockRestore();
  },
);

it.each([
  ["cover", "failed"],
  ["cover", "refused"],
  ["logo", "failed"],
  ["logo", "refused"],
] as const)(
  "dismisses an initial %s upload after it is %s",
  async (part, outcome) => {
    const upload = vi.spyOn(DataPagePictureClient, "upload");
    try {
      if (outcome === "failed") {
        upload.mockRejectedValue(new Error("offline"));
      } else {
        upload.mockResolvedValue({ status: "refused", reason: "wrong_type" });
      }
      const { editor, storage, start, view } = _setup();
      start.mockRestore();
      fireEvent.change(view.getByRole("textbox", { name: "Page title" }), {
        target: { value: "Before adding the picture" },
      });
      const input = view.container.querySelector<HTMLInputElement>(
        `input[data-header-picture-input="${part}"]`,
      )!;
      fireEvent.change(input, {
        target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
      });
      await act(async () => {
        await storage.uploads.waitUntilIdle();
      });

      expect(storage.uploads.get(`header-${part}`)?.status).toBe(outcome);
      fireEvent.click(view.getByRole("button", { name: "Remove" }));
      expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
      expect(storage.uploads.get(`header-${part}`)).toBeUndefined();
      expect(
        view.getByRole("button", {
          name: part === "cover" ? "Add a cover picture" : "Add a logo",
        }),
      ).toBeTruthy();
      act(() => {
        editor.commands.undo();
      });
      expect(getDataPageAttribute(editor.state, "header")).toEqual({
        title: "",
      });
    } finally {
      upload.mockRestore();
    }
  },
);

it.each(["cover", "logo"] as const)(
  "explains how to replace a missing undescribed %s on desktop",
  async (part) => {
    const isDesktop = vi.spyOn(desktop, "isDesktop").mockReturnValue(true);
    try {
      const { view } = _setup({
        header: {
          title: "Title",
          [part]: { picture: { fileId: "missing" }, alt: "" },
        },
      });
      const input = view.container.querySelector<HTMLInputElement>(
        `input[data-header-picture-input="${part}"]`,
      )!;
      const click = vi.spyOn(input, "click");
      expect(
        view.queryByRole("button", { name: "Picture without a description" }),
      ).toBeNull();
      fireEvent.click(view.getByRole("button", { name: "Change this picture" }));
      expect(
        await view.findByText(
          "Add pictures in your browser. They show up here as descriptions.",
        ),
      ).toBeTruthy();
      const replace = view.getByText("Choose another picture").closest("button")!;
      expect(replace.disabled).toBe(true);
      fireEvent.click(replace);
      expect(click).not.toHaveBeenCalled();
    } finally {
      isDesktop.mockRestore();
    }
  },
);
