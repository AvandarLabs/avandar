import { act, fireEvent, waitFor } from "@testing-library/react";
import { undo } from "@tiptap/pm/history";
import { afterEach, expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import {
  cleanupHeaderPicturesFixtures,
  createHeaderPicturesFixture,
} from "@/views/DataPageView/__tests__/headerPictures.fixtures";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageTemplates } from "@/views/DataPageView/templates/DataPageTemplates/DataPageTemplates";
import { applyTemplate } from "@/views/DataPageView/page/BlankPageChoices/applyTemplate/applyTemplate";

afterEach(cleanupHeaderPicturesFixtures);

it("keeps an outstanding logo upload through an article template", async () => {
  const pending =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const upload = vi
    .spyOn(DataPagePictureClient, "upload")
    .mockReturnValue(pending.promise);
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({
      header: {
        title: "Title",
        author: "Author",
        logo: { picture: null, alt: "" },
      },
    });
    start.mockRestore();
    const input = view.container.querySelector<HTMLInputElement>(
      'input[data-header-picture-input="logo"]',
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    act(() => {
      return applyTemplate(editor, {
        template: DataPageTemplates[2]!,
        translate: ({ message }) => {
          return message ?? "";
        },
      });
    });
    await act(async () => {
      pending.resolve({
        status: "stored",
        fileId: "uploaded",
        width: 1,
        height: 1,
      });
      await storage.uploads.waitUntilIdle();
    });
    expect(getDataPageAttribute(editor.state, "header").logo?.picture).toEqual({
      fileId: "uploaded",
    });
    expect(upload).toHaveBeenCalledTimes(1);
  } finally {
    pending.resolve({ status: "refused", reason: "wrong_type" });
    upload.mockRestore();
  }
});

it("retains a failed logo and retries it after applying an article", async () => {
  const upload = vi
    .spyOn(DataPagePictureClient, "upload")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({
      status: "stored",
      fileId: "retried",
      width: 1,
      height: 1,
    });
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({
      header: {
        title: "Title",
        author: "Author",
        logo: { picture: null, alt: "" },
      },
    });
    start.mockRestore();
    const input = view.container.querySelector<HTMLInputElement>(
      'input[data-header-picture-input="logo"]',
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    await act(async () => {
      await storage.uploads.waitUntilIdle();
    });
    act(() => {
      return applyTemplate(editor, {
        template: DataPageTemplates[2]!,
        translate: ({ message }) => {
          return message ?? "";
        },
      });
    });
    fireEvent.click(view.getByRole("button", { name: "Try again" }));
    await act(async () => {
      await storage.uploads.waitUntilIdle();
    });
    expect(getDataPageAttribute(editor.state, "header").logo?.picture).toEqual({
      fileId: "retried",
    });
    expect(upload).toHaveBeenCalledTimes(2);
  } finally {
    upload.mockRestore();
  }
});

it.each(["pending", "failed"] as const)(
  "discards an undone %s cover before Article adds a new slot",
  async (status) => {
    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof DataPagePictureClient.upload>>
      >();
    const upload = vi.spyOn(DataPagePictureClient, "upload");
    if (status === "pending") {
      upload.mockReturnValueOnce(pending.promise);
    } else {
      upload.mockRejectedValueOnce(new Error("offline"));
    }
    upload.mockResolvedValueOnce({
      status: "stored",
      fileId: "new-cover",
      width: 1,
      height: 1,
    });
    try {
      const { editor, storage, start, view } = createHeaderPicturesFixture({
        header: { title: "Title", author: "Author" },
        withChoices: true,
      });
      start.mockRestore();
      act(() => {
        return setDataPageAttribute(editor, {
          name: "header",
          value: {
            title: "Title",
            author: "Author",
            cover: { picture: null, alt: "" },
          },
        });
      });
      const input = view.container.querySelector<HTMLInputElement>(
        'input[data-header-picture-input="cover"]',
      )!;
      fireEvent.change(input, {
        target: { files: [new File(["x"], "old.png", { type: "image/png" })] },
      });
      if (status === "pending") {
        await waitFor(() => {
          return expect(upload).toHaveBeenCalledTimes(1);
        });
      }
      if (status === "failed") {
        await act(async () => {
          await storage.uploads.waitUntilIdle();
        });
      }
      act(() => {
        expect(undo(editor.state, editor.view.dispatch)).toBe(true);
      });
      expect(view.queryByLabelText("Adding picture")).toBeNull();
      expect(view.queryByRole("button", { name: "Try again" })).toBeNull();
      fireEvent.click(
        view.getByRole("button", { name: /Article or blog post/ }),
      );
      expect(view.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(storage.uploads.getWorkingCount()).toBe(0);
      pending.resolve({
        status: "stored",
        fileId: "old-cover",
        width: 1,
        height: 1,
      });
      const newInput = view.container.querySelector<HTMLInputElement>(
        'input[data-header-picture-input="cover"]',
      )!;
      fireEvent.change(newInput, {
        target: { files: [new File(["y"], "new.png", { type: "image/png" })] },
      });
      await act(async () => {
        await storage.uploads.waitUntilIdle();
      });
      expect(
        getDataPageAttribute(editor.state, "header").cover?.picture,
      ).toEqual({ fileId: "new-cover" });
    } finally {
      pending.resolve({ status: "refused", reason: "wrong_type" });
      upload.mockRestore();
    }
  },
);

it.each(["Blank", "Article or blog post"])(
  "keeps a pending logo visible through choosing %s",
  async (choice) => {
    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof DataPagePictureClient.upload>>
      >();
    const upload = vi
      .spyOn(DataPagePictureClient, "upload")
      .mockReturnValue(pending.promise);
    try {
      const { editor, storage, start, view } = createHeaderPicturesFixture({
        header: {
          title: "Title",
          author: "Author",
          logo: { picture: null, alt: "" },
        },
        withChoices: true,
      });
      start.mockRestore();
      fireEvent.change(
        view.container.querySelector<HTMLInputElement>(
          'input[data-header-picture-input="logo"]',
        )!,
        {
          target: {
            files: [new File(["x"], "logo.png", { type: "image/png" })],
          },
        },
      );
      expect(storage.uploads.getWorkingCount()).toBe(1);
      expect(view.getByLabelText("Adding picture")).toBeTruthy();
      const before = editor.getJSON();
      fireEvent.click(view.getByRole("button", { name: new RegExp(choice) }));
      if (choice === "Blank") {
        expect(editor.getJSON()).toEqual(before);
      }
      expect(view.getByLabelText("Adding picture")).toBeTruthy();
      expect(storage.uploads.getWorkingCount()).toBe(1);
      await act(async () => {
        pending.resolve({
          status: "stored",
          fileId: "logo",
          width: 1,
          height: 1,
        });
        await storage.uploads.waitUntilIdle();
      });
      expect(
        getDataPageAttribute(editor.state, "header").logo?.picture,
      ).toEqual({ fileId: "logo" });
      expect(upload).toHaveBeenCalledTimes(1);
    } finally {
      pending.resolve({ status: "refused", reason: "wrong_type" });
      upload.mockRestore();
    }
  },
);

it("retries a failed logo after choosing Article", async () => {
  const upload = vi
    .spyOn(DataPagePictureClient, "upload")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({
      status: "stored",
      fileId: "logo",
      width: 1,
      height: 1,
    });
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({
      header: {
        title: "Title",
        author: "Author",
        logo: { picture: null, alt: "" },
      },
      withChoices: true,
    });
    start.mockRestore();
    fireEvent.change(
      view.container.querySelector<HTMLInputElement>(
        'input[data-header-picture-input="logo"]',
      )!,
      {
        target: { files: [new File(["x"], "logo.png", { type: "image/png" })] },
      },
    );
    await act(async () => {
      await storage.uploads.waitUntilIdle();
    });
    fireEvent.click(view.getByRole("button", { name: /Article or blog post/ }));
    fireEvent.click(view.getByRole("button", { name: "Try again" }));
    await act(async () => {
      await storage.uploads.waitUntilIdle();
    });
    expect(getDataPageAttribute(editor.state, "header").logo?.picture).toEqual({
      fileId: "logo",
    });
  } finally {
    upload.mockRestore();
  }
});
