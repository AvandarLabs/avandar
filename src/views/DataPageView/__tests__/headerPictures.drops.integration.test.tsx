import { act, createEvent, fireEvent } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import {
  cleanupHeaderPicturesFixtures,
  createHeaderPicturesFixture,
} from "./headerPictures.fixtures";

afterEach(cleanupHeaderPicturesFixtures);

it.each(["cover", "logo"] as const)(
  "uses only the first dropped file on %s",
  (part) => {
    const { start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    const files = [new File(["1"], "1.png"), new File(["2"], "2.png")];
    fireEvent.drop(view.getByRole("button", { name: /Choose a picture/ }), {
      dataTransfer: { types: ["Files"], files },
    });
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0]![0].file).toBe(files[0]);
  },
);

it.each(["cover", "logo"] as const)("refuses a drop on a stale %s", (part) => {
  const { session, start, view } = createHeaderPicturesFixture({
    header: { title: "Title", [part]: { picture: null, alt: "" } },
  });
  session.saving = {
    ...session.saving,
    getSnapshot: () => {
      return { status: "stale" };
    },
  } as typeof session.saving;
  const transfer = {
    types: ["Files"],
    files: [new File(["x"], "x.png")],
    dropEffect: "",
  };
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  const event = createEvent.dragOver(spot, { dataTransfer: transfer });
  fireEvent(spot, event);
  expect((event as DragEvent).dataTransfer?.dropEffect).toBe("none");
  fireEvent.drop(spot, { dataTransfer: transfer });
  expect(start).not.toHaveBeenCalled();
});

it.each(["cover", "logo"] as const)(
  "keeps the %s description through paste and undo",
  (part) => {
    const { editor, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    const description = view.getByRole("textbox", {
      name: "Describe this picture",
    });
    fireEvent.change(description, { target: { value: "A view" } });
    fireEvent.blur(description);
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    act(() => {
      spot.focus();
    });
    fireEvent.paste(spot, {
      clipboardData: {
        files: [new File(["x"], "x.png")],
        getData: () => {
          return "";
        },
      },
    });
    expect(start).toHaveBeenCalledOnce();
    act(() => {
      return start.mock.calls[0]![0].onStored({
        fileId: "one",
        width: 1,
        height: 1,
      });
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({
      picture: { fileId: "one" },
      alt: "A view",
    });
    act(() => {
      editor.commands.undo();
    });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({
      picture: null,
      alt: "A view",
    });
  },
);

it.each(["cover", "logo"] as const)(
  "blocks %s drops after a refused save",
  (part) => {
    const { session, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    session.saving = {
      ...session.saving,
      getSnapshot: () => {
        return { status: "refused" };
      },
    } as typeof session.saving;
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
    const event = createEvent.dragOver(spot, { dataTransfer: transfer });
    fireEvent(spot, event);
    expect((event as DragEvent).dataTransfer?.dropEffect).toBe("none");
    fireEvent.drop(spot, { dataTransfer: transfer });
    expect(start).not.toHaveBeenCalled();
  },
);

it.each(["cover", "logo"] as const)(
  "blocks a second file while %s is uploading",
  (part) => {
    const { storage, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    vi.spyOn(storage.uploads, "get").mockReturnValue({
      status: "working",
      previewAddress: "blob:preview",
    });
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
    const event = createEvent.dragOver(spot, { dataTransfer: transfer });
    fireEvent(spot, event);
    expect((event as DragEvent).dataTransfer?.dropEffect).toBe("none");
    fireEvent.drop(spot, { dataTransfer: transfer });
    expect(start).not.toHaveBeenCalled();
  },
);

it.each(["cover", "logo"] as const)(
  "does not make a stored %s a drop target",
  (part) => {
    const { start, view } = createHeaderPicturesFixture({
      header: {
        title: "Title",
        [part]: { picture: { fileId: "old" }, alt: "A view" },
      },
    });
    const target = view.container.querySelector(
      "[data-header-stored-picture]",
    )!;
    fireEvent.drop(target, {
      dataTransfer: { types: ["Files"], files: [new File(["x"], "x.png")] },
    });
    expect(start).not.toHaveBeenCalled();
    expect(view.queryByText("or drop one here")).toBeNull();
  },
);

it.each(["cover", "logo"] as const)(
  "blocks %s drops outside a workspace",
  (part) => {
    const { start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
      withoutWorkspace: true,
    });
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    expect(
      view.getByText(
        "Pictures can be added once the page is saved in a workspace.",
      ),
    ).toBeTruthy();
    const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
    const event = createEvent.dragOver(spot, { dataTransfer: transfer });
    fireEvent(spot, event);
    expect((event as DragEvent).dataTransfer?.dropEffect).toBe("none");
    fireEvent.drop(spot, { dataTransfer: transfer });
    expect(start).not.toHaveBeenCalled();
  },
);

it.each(["cover", "logo"] as const)(
  "blocks %s drops in the desktop app",
  (part) => {
    document.documentElement.dataset.avaPlatform = "desktop";
    try {
      const { start, view } = createHeaderPicturesFixture({
        header: { title: "Title", [part]: { picture: null, alt: "" } },
      });
      const spot = view.getByRole("button", { name: /Choose a picture/ });
      expect(
        view.getByText(
          "Add pictures in your browser. They show up here as descriptions.",
        ),
      ).toBeTruthy();
      const transfer = { types: ["Files"], files: [new File(["x"], "x.png")] };
      const event = createEvent.dragOver(spot, { dataTransfer: transfer });
      fireEvent(spot, event);
      expect((event as DragEvent).dataTransfer?.dropEffect).toBe("none");
      fireEvent.drop(spot, { dataTransfer: transfer });
      expect(start).not.toHaveBeenCalled();
    } finally {
      delete document.documentElement.dataset.avaPlatform;
    }
  },
);
