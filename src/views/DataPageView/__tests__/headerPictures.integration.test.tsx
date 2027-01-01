/** Behavioral checks for cover and logo editing in the page header. */
import { act, createEvent, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import { setUpSavingTest } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/__tests__/createDataPageSaverFixture";
import {
  cleanupHeaderPicturesFixtures,
  createHeaderPicturesFixture,
} from "./headerPictures.fixtures";
import type { User } from "$/models/User/User";

afterEach(cleanupHeaderPicturesFixtures);

it.each(["cover", "logo"] as const)(
  "adds a %s with one undo while keeping a newer title",
  (part) => {
    const { editor, start, view } = createHeaderPicturesFixture({ header: { title: "", [part]: { picture: null, alt: "" } } });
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
      [part]: { picture: null, alt: "" },
    });
  },
);

it.each(["cover", "logo"] as const)(
  "ignores a %s upload after editability or account changes",
  (part) => {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "", [part]: { picture: null, alt: "" } } });
    const file = new File(["picture"], "picture.png", { type: "image/png" });
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, { target: { files: [file] } });
    storage.expectedAccountId = "other" as User.Id;
    act(() => {
      start.mock.calls[0]![0].onStored({ fileId: "one", width: 1, height: 1 });
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: null, alt: "" });
    storage.expectedAccountId = "account" as User.Id;
    editor.setEditable(false);
    act(() => {
      start.mock.calls[0]![0].onStored({ fileId: "one", width: 1, height: 1 });
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: null, alt: "" });
  },
);

it.each(["cover", "logo"] as const)(
  "shows an empty %s spot and saves only its description",
  (part) => {
    const { editor, view } = createHeaderPicturesFixture({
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
    const { view } = createHeaderPicturesFixture({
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
    const { editor, view } = createHeaderPicturesFixture({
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
    const { editor, start, view } = createHeaderPicturesFixture({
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
    const { editor, session, start, view } = createHeaderPicturesFixture({ header: { title: "", [part]: { picture: null, alt: "" } } });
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
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: null, alt: "" });
    saver.dispose();
  },
);

it.each(["cover", "logo"] as const)(
  "hides a missing undescribed %s from readers",
  (part) => {
    const { view } = createHeaderPicturesFixture({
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
    const { editor, view } = createHeaderPicturesFixture({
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
    const { editor, storage, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: original },
    });
    const input = view.container.querySelector<HTMLInputElement>(
      `input[data-header-picture-input="${part}"]`,
    )!;
    fireEvent.change(input, {
      target: { files: [new File(["x"], "x.png", { type: "image/png" })] },
    });
    const key = start.mock.calls[0]![0].key;
    const failed = { status: "failed" } as const;
    vi.spyOn(storage.uploads, "get").mockImplementation((requested) => {
      return requested === key ? failed : undefined;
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
    expect(retry).toHaveBeenCalledWith(key);
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual(
      original,
    );
  },
);

it.each(["cover", "logo"] as const)(
  "accepts dropped and pasted files on an empty %s with one undo",
  (part) => {
    const { editor, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    const file = new File(["picture"], "picture.png", { type: "image/png" });
    const transfer = { types: ["Files"], files: [file], dropEffect: "" };
    fireEvent.dragOver(spot, { dataTransfer: transfer });
    expect(view.getByText("Drop to add")).toBeTruthy();
    fireEvent.dragLeave(spot, { dataTransfer: transfer });
    expect(view.getByText("or drop one here")).toBeTruthy();
    fireEvent.drop(spot, { dataTransfer: transfer });
    expect(start).toHaveBeenCalledOnce();
    act(() => start.mock.calls[0]![0].onStored({ fileId: "one", width: 1, height: 1 }));
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: { fileId: "one" }, alt: "" });
    act(() => { editor.commands.undo(); });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: null, alt: "" });
    const restored = view.getByRole("button", { name: /Choose a picture/ });
    act(() => { restored.focus(); });
    fireEvent.paste(restored, { clipboardData: { files: [file], getData: () => "" } });
    expect(start).toHaveBeenCalledTimes(2);
  },
);

it.each(["cover", "logo"] as const)("leaves text paste alone on %s", (part) => {
  const { start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  const file = new File(["x"], "x.png", { type: "image/png" });
  act(() => { spot.focus(); });
  for (const files of [[], [file]]) {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { files, getData: (type: string) => type === "text/html" ? "<p>Text</p>" : "Text" } });
    fireEvent(spot, event);
    expect(event.defaultPrevented).toBe(false);
  }
  expect(start).not.toHaveBeenCalled();
});

it.each(["cover", "logo"] as const)("uses only the first dropped file on %s", (part) => {
  const { start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  const files = [new File(["1"], "1.png"), new File(["2"], "2.png")];
  fireEvent.drop(view.getByRole("button", { name: /Choose a picture/ }), { dataTransfer: { types: ["Files"], files } });
  expect(start).toHaveBeenCalledOnce();
  expect(start.mock.calls[0]![0].file).toBe(files[0]);
});

it.each(["cover", "logo"] as const)("refuses a drop on a stale %s", (part) => {
  const { session, start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  session.saving = { ...session.saving, getSnapshot: () => ({ status: "stale" }) } as typeof session.saving;
  const transfer = { types: ["Files"], files: [new File(["x"], "x.png")], dropEffect: "" };
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  const event = createEvent.dragOver(spot, { dataTransfer: transfer });
  fireEvent(spot, event);
  expect(event.dataTransfer?.dropEffect).toBe("none");
  fireEvent.drop(spot, { dataTransfer: transfer });
  expect(start).not.toHaveBeenCalled();
});


it.each(["cover", "logo"] as const)("keeps the %s description through paste and undo", (part) => {
  const { editor, start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  const description = view.getByRole("textbox", { name: "Describe this picture" });
  fireEvent.change(description, { target: { value: "A view" } });
  fireEvent.blur(description);
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  act(() => { spot.focus(); });
  fireEvent.paste(spot, { clipboardData: { files: [new File(["x"], "x.png")], getData: () => "" } });
  expect(start).toHaveBeenCalledOnce();
  act(() => start.mock.calls[0]![0].onStored({ fileId: "one", width: 1, height: 1 }));
  expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: { fileId: "one" }, alt: "A view" });
  act(() => { editor.commands.undo(); });
  expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: null, alt: "A view" });
});

it.each(["cover", "logo"] as const)("blocks %s drops after a refused save", (part) => {
  const { session, start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  session.saving = { ...session.saving, getSnapshot: () => ({ status: "refused" }) } as typeof session.saving;
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
  const event = createEvent.dragOver(spot, { dataTransfer: transfer });
  fireEvent(spot, event);
  expect(event.dataTransfer?.dropEffect).toBe("none");
  fireEvent.drop(spot, { dataTransfer: transfer });
  expect(start).not.toHaveBeenCalled();
});

it.each(["cover", "logo"] as const)("blocks a second file while %s is uploading", (part) => {
  const { storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  vi.spyOn(storage.uploads, "get").mockReturnValue({ status: "working", previewAddress: "blob:preview" });
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
  const event = createEvent.dragOver(spot, { dataTransfer: transfer });
  fireEvent(spot, event);
  expect(event.dataTransfer?.dropEffect).toBe("none");
  fireEvent.drop(spot, { dataTransfer: transfer });
  expect(start).not.toHaveBeenCalled();
});

it.each(["cover", "logo"] as const)("does not make a stored %s a drop target", (part) => {
  const { start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: { fileId: "old" }, alt: "A view" } } });
  const target = view.container.querySelector("[data-header-stored-picture]")!;
  fireEvent.drop(target, { dataTransfer: { types: ["Files"], files: [new File(["x"], "x.png")] } });
  expect(start).not.toHaveBeenCalled();
  expect(view.queryByText("or drop one here")).toBeNull();
});

it.each(["cover", "logo"] as const)("blocks %s drops outside a workspace", (part) => {
  const { start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } }, withoutWorkspace: true });
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  expect(view.getByText("Pictures can be added once the page is saved in a workspace.")).toBeTruthy();
  const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
  const event = createEvent.dragOver(spot, { dataTransfer: transfer });
  fireEvent(spot, event);
  expect(event.dataTransfer?.dropEffect).toBe("none");
  fireEvent.drop(spot, { dataTransfer: transfer });
  expect(start).not.toHaveBeenCalled();
});

it.each(["cover", "logo"] as const)("blocks %s drops in the desktop app", (part) => {
  document.documentElement.dataset.avaPlatform = "desktop";
  try {
    const { start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    expect(view.getByText("Add pictures in your browser. They show up here as descriptions.")).toBeTruthy();
    const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
    const event = createEvent.dragOver(spot, { dataTransfer: transfer });
    fireEvent(spot, event);
    expect(event.dataTransfer?.dropEffect).toBe("none");
    fireEvent.drop(spot, { dataTransfer: transfer });
    expect(start).not.toHaveBeenCalled();
  } finally { delete document.documentElement.dataset.avaPlatform; }
});


it.each(["cover", "logo"] as const)("shows a validation error for a PDF dropped on %s", async (part) => {
  const { editor, start, storage, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  start.mockRestore();
  const session = vi.spyOn(AuthClient, "getCurrentSession").mockResolvedValue({ user: { id: "account" } } as Awaited<ReturnType<typeof AuthClient.getCurrentSession>>);
  try {
    fireEvent.drop(view.getByRole("button", { name: /Choose a picture/ }), { dataTransfer: { types: ["Files"], files: [new File(["%PDF"], "document.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(view.getByText("Use a PNG, JPEG or WebP picture")).toBeTruthy());
    await storage.uploads.waitUntilIdle();
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: null, alt: "" });
  } finally { session.mockRestore(); }
});

it.each(["cover", "logo"] as const)("accepts a document-targeted paste only while the empty %s spot has focus", (part) => {
  const { start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  const file = new File(["x"], "x.png", { type: "image/png" });
  const paste = (target: EventTarget) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { files: [file], getData: () => "" } });
    fireEvent(target, event);
    return event;
  };
  act(() => { spot.focus(); });
  expect(paste(document.body).defaultPrevented).toBe(true);
  expect(start).toHaveBeenCalledOnce();
  expect(paste(view.getByRole("textbox", { name: "Describe this picture" })).defaultPrevented).toBe(false);
  expect(start).toHaveBeenCalledOnce();
  act(() => { view.getByRole("textbox", { name: "Describe this picture" }).focus(); });
  expect(paste(document.body).defaultPrevented).toBe(false);
  expect(start).toHaveBeenCalledOnce();
  act(() => { spot.focus(); });
  expect(paste(spot).defaultPrevented).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
});

it.each(["cover", "logo"] as const)(
  "adds a picture from a paste on the main element containing the focused %s spot",
  (part) => {
    const { start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    const main = view.getByRole("main");
    const unrelatedMain = document.createElement("main");
    view.container.append(unrelatedMain);
    const file = new File(["picture"], "picture.png", { type: "image/png" });
    const paste = (target: HTMLElement) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", {
        value: { files: [file], getData: () => "" },
      });
      fireEvent(target, event);
      return event;
    };

    expect(paste(main).defaultPrevented).toBe(false);
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    act(() => { spot.focus(); });
    expect(paste(unrelatedMain).defaultPrevented).toBe(false);
    expect(start).not.toHaveBeenCalled();

    expect(paste(main).defaultPrevented).toBe(true);
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0]?.[0].file).toBe(file);
  },
);

it.each(["cover", "logo"] as const)("keeps text and blocked document pastes out of the focused %s", (part) => {
  const { session, start, view } = createHeaderPicturesFixture({ header: { title: "Title", [part]: { picture: null, alt: "" } } });
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  act(() => { spot.focus(); });
  const file = new File(["x"], "x.png", { type: "image/png" });
  const paste = (text: string) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { files: [file], getData: (type: string) => type === "text/html" ? text : "" } });
    fireEvent(document.body, event);
    return event;
  };
  expect(paste("<p>Text</p>").defaultPrevented).toBe(false);
  session.saving = { ...session.saving, getSnapshot: () => ({ status: "stale" }) } as typeof session.saving;
  expect(paste("").defaultPrevented).toBe(false);
  expect(start).not.toHaveBeenCalled();
});
