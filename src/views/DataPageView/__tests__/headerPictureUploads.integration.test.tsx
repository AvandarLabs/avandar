/** Exercises feedback and availability for header picture uploads. */
import { act, fireEvent } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import * as desktop from "$/platform/isDesktop";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import {
  cleanupHeaderPicturesFixtures,
  createHeaderPicturesFixture,
} from "./headerPictures.fixtures";

afterEach(cleanupHeaderPicturesFixtures);

it.each([
  ["cover", "stored"],
  ["logo", "refused"],
] as const)("announces a %s upload until it is %s", async (part, status) => {
  const pending =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const upload = vi
    .spyOn(DataPagePictureClient, "upload")
    .mockReturnValue(pending.promise);
  try {
    const { session, storage, start, view } = createHeaderPicturesFixture({
      header: { title: "", [part]: { picture: null, alt: "" } },
    });
    start.mockRestore();
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    expect(session.interactions.getSnapshot().announcement.text).toBe(
      "Adding picture",
    );
    await act(async () => {
      pending.resolve(
        status === "stored"
          ? { status, fileId: "uploaded", width: 1, height: 1 }
          : { status, reason: "wrong_type" },
      );
      await storage.uploads.waitUntilIdle();
    });
    expect(session.interactions.getSnapshot().announcement.text).toBe(
      status === "stored" ? "Picture added" : "The picture was not added.",
    );
  } finally {
    pending.resolve({ status: "refused", reason: "wrong_type" });
    upload.mockRestore();
  }
});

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
    const { editor, storage, start, view } = createHeaderPicturesFixture({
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
    const message =
      outcome === "failed"
        ? "The picture was not added."
        : "Use a PNG, JPEG or WebP picture";
    expect(view.getByText(message)).toBeTruthy();
    fireEvent.click(view.getByRole("button", { name: "Change this picture" }));
    fireEvent.click((await view.findAllByText("Remove")).at(-1)!);
    expect(getDataPageAttribute(editor.state, "header")[part]).toBeUndefined();
    expect(view.queryByText(message)).toBeNull();
    expect(view.getByRole("button", { name: "Page setup" })).toBeTruthy();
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
      const { editor, storage, start, view } = createHeaderPicturesFixture({
        header: { title: "", [part]: { picture: null, alt: "" } },
      });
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

      const message =
        outcome === "failed"
          ? "The picture was not added."
          : "Use a PNG, JPEG or WebP picture";
      expect(view.getByText(message)).toBeTruthy();
      fireEvent.click(view.getByRole("button", { name: "Remove" }));
      expect(
        getDataPageAttribute(editor.state, "header")[part],
      ).toBeUndefined();
      expect(view.queryByText(message)).toBeNull();
      expect(view.getByRole("button", { name: "Page setup" })).toBeTruthy();
      act(() => {
        editor.commands.undo();
      });
      expect(getDataPageAttribute(editor.state, "header")).toEqual({
        title: "Before adding the picture",
        [part]: { picture: null, alt: "" },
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
      const { view } = createHeaderPicturesFixture({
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
      fireEvent.click(
        view.getByRole("button", { name: "Change this picture" }),
      );
      expect(
        await view.findByText(
          "Add pictures in your browser. They show up here as descriptions.",
        ),
      ).toBeTruthy();
      const replace = view
        .getByText("Choose another picture")
        .closest("button")!;
      expect(replace.disabled).toBe(true);
      fireEvent.click(replace);
      expect(click).not.toHaveBeenCalled();
    } finally {
      isDesktop.mockRestore();
    }
  },
);
