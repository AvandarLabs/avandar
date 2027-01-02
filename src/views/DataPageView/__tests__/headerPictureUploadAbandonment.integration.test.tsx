import { act, fireEvent } from "@testing-library/react";
import { redo, undo } from "@tiptap/pm/history";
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

afterEach(cleanupHeaderPicturesFixtures);

it("keeps an upload alive when only its alt text changes", async () => {
  const pending =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const upload = vi
    .spyOn(DataPagePictureClient, "upload")
    .mockReturnValue(pending.promise);
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", logo: { picture: null, alt: "" } },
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
    act(() => {
      return setDataPageAttribute(editor, {
        name: "header",
        value: {
          title: "Title",
          logo: { picture: null, alt: "New description" },
        },
      });
    });
    expect(view.getByLabelText("Adding picture")).toBeTruthy();
    await act(async () => {
      pending.resolve({
        status: "stored",
        fileId: "logo",
        width: 1,
        height: 1,
      });
      await storage.uploads.waitUntilIdle();
    });
    expect(getDataPageAttribute(editor.state, "header").logo).toEqual({
      picture: { fileId: "logo" },
      alt: "New description",
    });
  } finally {
    pending.resolve({ status: "refused", reason: "wrong_type" });
    upload.mockRestore();
  }
});

it.each(["cover", "logo"] as const)(
  "preserves an empty %s description through Article, history and upload",
  async (part) => {
    const upload = vi.spyOn(DataPagePictureClient, "upload").mockResolvedValue({
      status: "stored",
      fileId: "fresh",
      width: 1,
      height: 1,
    });
    try {
      const { editor, storage, start, view } = createHeaderPicturesFixture({
        header: {
          title: "Title",
          author: "Author",
          [part]: { picture: null, alt: "" },
        },
        withChoices: true,
      });
      start.mockRestore();
      const description = view.getByRole("textbox", {
        name: "Describe this picture",
      });
      fireEvent.change(description, { target: { value: "  A view  " } });
      fireEvent.blur(description);
      const before = editor.getJSON();
      fireEvent.click(
        view.getByRole("button", { name: /Article or blog post/ }),
      );
      const after = editor.getJSON();
      expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({
        picture: null,
        alt: "  A view  ",
      });
      act(() => {
        expect(undo(editor.state, editor.view.dispatch)).toBe(true);
      });
      expect(editor.getJSON()).toEqual(before);
      act(() => {
        expect(redo(editor.state, editor.view.dispatch)).toBe(true);
      });
      expect(editor.getJSON()).toEqual(after);
      fireEvent.change(
        view.container.querySelector<HTMLInputElement>(
          `input[data-header-picture-input="${part}"]`,
        )!,
        {
          target: {
            files: [new File(["x"], "new.png", { type: "image/png" })],
          },
        },
      );
      await act(async () => {
        await storage.uploads.waitUntilIdle();
      });
      expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({
        picture: { fileId: "fresh" },
        alt: "  A view  ",
      });
    } finally {
      upload.mockRestore();
    }
  },
);

it("lets a truly empty logo follow the Article template", () => {
  const { editor, view } = createHeaderPicturesFixture({
    header: {
      title: "Title",
      author: "Author",
      logo: { picture: null, alt: " " },
    },
    withChoices: true,
  });
  fireEvent.click(view.getByRole("button", { name: /Article or blog post/ }));
  expect(getDataPageAttribute(editor.state, "header").logo).toBeUndefined();
  expect(getDataPageAttribute(editor.state, "header").cover).toEqual({
    picture: null,
    alt: "",
  });
});
