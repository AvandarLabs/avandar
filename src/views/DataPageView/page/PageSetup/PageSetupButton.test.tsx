import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import {
  cleanupHeaderPicturesFixtures,
  createHeaderPicturesFixture,
} from "@/views/DataPageView/__tests__/headerPictures.fixtures";

afterEach(cleanupHeaderPicturesFixtures);

it("shows the title switch only while the title is hidden, including after undo", async () => {
  const { editor, view } = createHeaderPicturesFixture({
    header: { title: "Title", hideTitle: true },
  });
  const setup = view.getByRole("button", { name: "Page setup" });
  setup.focus();
  fireEvent.click(setup);
  const titleSwitch = await view.findByRole("switch", { name: "Title" });
  titleSwitch.focus();
  fireEvent.click(titleSwitch);
  await waitFor(() => {
    return expect(
      view.getByRole("switch", { name: "Cover picture" }),
    ).toHaveFocus();
  });
  await waitFor(() => {
    return expect(view.queryByRole("switch", { name: "Title" })).toBeNull();
  });
  expect(view.getByRole("textbox", { name: "Page title" })).toBeTruthy();
  expect(editor.state.doc.attrs.header.hideTitle).toBeUndefined();
  fireEvent.keyDown(view.getByRole("switch", { name: "Cover picture" }), {
    key: "Escape",
    code: "Escape",
  });
  await waitFor(() => {
    return expect(
      view.getByRole("button", { name: "Page setup" }),
    ).toHaveFocus();
  });
  fireEvent.click(view.getByRole("button", { name: "Page setup" }));
  await act(async () => {
    expect(editor.commands.undo()).toBe(true);
  });
  expect(editor.state.doc.attrs.header.hideTitle).toBe(true);
  expect(await view.findByRole("switch", { name: "Title" })).toBeTruthy();
});

it("restores a cover and its description after turning it off and on, and after undo", async () => {
  const cover = { picture: { fileId: "old" }, alt: "A view" };
  const { editor, view } = createHeaderPicturesFixture({
    header: { title: "Title", cover },
  });
  fireEvent.click(view.getByRole("button", { name: "Page setup" }));
  const toggle = await view.findByRole("switch", { name: "Cover picture" });
  fireEvent.click(toggle);
  expect(editor.state.doc.attrs.header.cover).toBeUndefined();
  fireEvent.click(toggle);
  expect(editor.state.doc.attrs.header.cover).toEqual(cover);
  act(() => {
    editor.commands.undo();
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.header.cover).toEqual(cover);
});

it("changes width in one undo while the panel stays open", async () => {
  const { editor, view } = createHeaderPicturesFixture();
  fireEvent.click(view.getByRole("button", { name: "Page setup" }));
  const selected = await view.findByRole("radio", { name: /Standard/ });
  selected.focus();
  fireEvent.keyDown(selected, { key: "ArrowDown", code: "ArrowDown" });
  expect(editor.state.doc.attrs.style.width).toBe("full");
  expect(view.getByRole("radio", { name: /Full window/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  act(() => {
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.style.width).toBe("standard");
});

it("does not show setup to readers", () => {
  const { view } = createHeaderPicturesFixture({ isReadOnly: true });
  expect(view.queryByRole("button", { name: "Page setup" })).toBeNull();
});

it("discards an in-flight cover when it is turned off", async () => {
  const pending =
    Promise.withResolvers<
      Awaited<ReturnType<typeof DataPagePictureClient.upload>>
    >();
  const upload = vi
    .spyOn(DataPagePictureClient, "upload")
    .mockReturnValue(pending.promise);
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", cover: { picture: null, alt: "" } },
    });
    start.mockRestore();
    const input = view.container.querySelector<HTMLInputElement>(
      'input[data-header-picture-input="cover"]',
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    fireEvent.click(view.getByRole("button", { name: "Page setup" }));
    fireEvent.click(await view.findByRole("switch", { name: "Cover picture" }));
    expect(editor.state.doc.attrs.header.cover).toBeUndefined();
    await act(async () => {
      pending.resolve({
        status: "stored",
        fileId: "later",
        width: 1,
        height: 1,
      });
      await storage.uploads.waitUntilIdle();
    });
    expect(editor.state.doc.attrs.header.cover).toBeUndefined();
    expect(view.queryByRole("button", { name: /Choose a picture/ })).toBeNull();
  } finally {
    pending.resolve({ status: "refused", reason: "wrong_type" });
    upload.mockRestore();
  }
});

it("changes colors and headings without changing the header or other style fields", async () => {
  const { editor, view } = createHeaderPicturesFixture({
    header: { title: "Title" },
  });
  const initial = editor.state.doc.attrs.style;
  fireEvent.click(view.getByRole("button", { name: "Page setup" }));
  fireEvent.click(await view.findByRole("radio", { name: "Ocean" }));
  fireEvent.click(view.getByText("Serif"));
  expect(editor.state.doc.attrs.header).toEqual({ title: "Title" });
  expect(editor.state.doc.attrs.style).toEqual({
    ...initial,
    theme: "ocean",
    typography: "serif",
  });
  act(() => {
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.style).toEqual({ ...initial, theme: "ocean" });
});

it("returns focus to setup on Escape", async () => {
  const { view } = createHeaderPicturesFixture();
  const button = view.getByRole("button", { name: "Page setup" });
  button.focus();
  fireEvent.click(button);
  const radio = await view.findByRole("radio", { name: /Standard/ });
  radio.focus();
  fireEvent.keyDown(radio, { key: "Escape", code: "Escape" });
  await waitFor(() => {
    return expect(button).toHaveFocus();
  });
});

it.each(["editor lock", "stale", "refused"] as const)(
  "ignores all setup mutations after %s before the session rerenders",
  async (lock) => {
    const header = {
      title: "Title",
      hideTitle: true,
      cover: { picture: null, alt: "A view" },
    };
    const { editor, session, storage, view } = createHeaderPicturesFixture({
      header,
    });
    const initialStyle = editor.state.doc.attrs.style;
    const discard = vi.spyOn(storage.uploads, "discard");
    fireEvent.click(view.getByRole("button", { name: "Page setup" }));
    const titleSwitch = await view.findByRole("switch", { name: "Title" });
    if (lock === "editor lock") {
      editor.setEditable(false);
    } else {
      vi.spyOn(session.saving, "getSnapshot").mockReturnValue({
        status: lock,
        revision: 1,
      });
    }
    fireEvent.click(titleSwitch);
    fireEvent.click(view.getByRole("switch", { name: "Cover picture" }));
    fireEvent.click(view.getByRole("switch", { name: "Subtitle" }));
    fireEvent.click(view.getByRole("radio", { name: /Narrow/ }));
    fireEvent.click(view.getByRole("radio", { name: "Ocean" }));
    fireEvent.click(view.getByText("Serif"));
    expect(editor.state.doc.attrs.header).toEqual(header);
    expect(editor.state.doc.attrs.style).toEqual(initialStyle);
    expect(discard).not.toHaveBeenCalled();
  },
);

it("does not move focus when another control reveals the title", async () => {
  const { view } = createHeaderPicturesFixture({
    header: { title: "Title", hideTitle: true },
  });
  fireEvent.click(view.getByRole("button", { name: "Page setup" }));
  const titleSwitch = await view.findByRole("switch", { name: "Title" });
  const width = view.getByRole("radio", { name: /Standard/ });
  width.focus();
  fireEvent.click(titleSwitch);
  expect(width).toHaveFocus();
});
