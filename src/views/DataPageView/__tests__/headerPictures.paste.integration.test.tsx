import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import {
  cleanupHeaderPicturesFixtures,
  createHeaderPicturesFixture,
} from "./headerPictures.fixtures";

afterEach(cleanupHeaderPicturesFixtures);

it.each(["cover", "logo"] as const)("leaves text paste alone on %s", (part) => {
  const { start, view } = createHeaderPicturesFixture({
    header: { title: "Title", [part]: { picture: null, alt: "" } },
  });
  const spot = view.getByRole("button", { name: /Choose a picture/ });
  const file = new File(["x"], "x.png", { type: "image/png" });
  act(() => {
    spot.focus();
  });
  [[], [file]].forEach((files) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: {
        files,
        getData: (type: string) => {
          return type === "text/html" ? "<p>Text</p>" : "Text";
        },
      },
    });
    fireEvent(spot, event);
    expect(event.defaultPrevented).toBe(false);
  });
  expect(start).not.toHaveBeenCalled();
});

it.each([
  { part: "cover", html: "", plain: "picture.png" },
  { part: "logo", html: "", plain: "picture.png" },
  {
    part: "cover",
    html: '<img src="https://example.invalid/picture.png">',
    plain: "https://example.invalid/picture.png",
  },
  {
    part: "logo",
    html: '<img src="https://example.invalid/picture.png">',
    plain: "https://example.invalid/picture.png",
  },
] as const)(
  "uploads a picture pasted onto an empty $part with plain text $plain",
  ({ part, html, plain }) => {
    const { start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    const file = new File(["picture"], "picture.png", { type: "image/png" });
    act(() => {
      spot.focus();
    });
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: {
        files: [file],
        getData: (type: string) => {
          if (type === "text/html") {
            return html;
          }
          return type === "text/plain" ? plain : "";
        },
      },
    });
    fireEvent(spot, event);
    expect(event.defaultPrevented).toBe(true);
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0]?.[0].file).toBe(file);
  },
);

it.each(["cover", "logo"] as const)(
  "shows a validation error for a PDF dropped on %s",
  async (part) => {
    const { editor, start, storage, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    start.mockRestore();
    const session = vi
      .spyOn(AuthClient, "getCurrentSession")
      .mockResolvedValue({ user: { id: "account" } } as Awaited<
        ReturnType<typeof AuthClient.getCurrentSession>
      >);
    try {
      fireEvent.drop(view.getByRole("button", { name: /Choose a picture/ }), {
        dataTransfer: {
          types: ["Files"],
          files: [
            new File(["%PDF"], "document.pdf", { type: "application/pdf" }),
          ],
        },
      });
      await waitFor(() => {
        return expect(
          view.getByText("Use a PNG, JPEG or WebP picture"),
        ).toBeTruthy();
      });
      await storage.uploads.waitUntilIdle();
      expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({
        picture: null,
        alt: "",
      });
    } finally {
      session.mockRestore();
    }
  },
);

it.each(["cover", "logo"] as const)(
  "accepts a document-targeted paste only while the empty %s spot has focus",
  (part) => {
    const { start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    const file = new File(["x"], "x.png", { type: "image/png" });
    const paste = (target: HTMLElement | Document) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", {
        value: {
          files: [file],
          getData: () => {
            return "";
          },
        },
      });
      fireEvent(target, event);
      return event;
    };
    act(() => {
      spot.focus();
    });
    expect(paste(document.body).defaultPrevented).toBe(true);
    expect(start).toHaveBeenCalledOnce();
    expect(
      paste(view.getByRole("textbox", { name: "Describe this picture" }))
        .defaultPrevented,
    ).toBe(false);
    expect(start).toHaveBeenCalledOnce();
    act(() => {
      view.getByRole("textbox", { name: "Describe this picture" }).focus();
    });
    expect(paste(document.body).defaultPrevented).toBe(false);
    expect(start).toHaveBeenCalledOnce();
    act(() => {
      spot.focus();
    });
    expect(paste(spot).defaultPrevented).toBe(true);
    expect(start).toHaveBeenCalledTimes(2);
  },
);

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
        value: {
          files: [file],
          getData: () => {
            return "";
          },
        },
      });
      fireEvent(target, event);
      return event;
    };

    expect(paste(main).defaultPrevented).toBe(false);
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    act(() => {
      spot.focus();
    });
    expect(paste(unrelatedMain).defaultPrevented).toBe(false);
    expect(start).not.toHaveBeenCalled();

    expect(paste(main).defaultPrevented).toBe(true);
    expect(start).toHaveBeenCalledOnce();
    expect(start.mock.calls[0]?.[0].file).toBe(file);
  },
);

it.each(["cover", "logo"] as const)(
  "keeps text and blocked document pastes out of the focused %s",
  (part) => {
    const { session, start, view } = createHeaderPicturesFixture({
      header: { title: "Title", [part]: { picture: null, alt: "" } },
    });
    const spot = view.getByRole("button", { name: /Choose a picture/ });
    act(() => {
      spot.focus();
    });
    const file = new File(["x"], "x.png", { type: "image/png" });
    const paste = (text: string) => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", {
        value: {
          files: [file],
          getData: (type: string) => {
            return type === "text/html" ? text : "";
          },
        },
      });
      fireEvent(document.body, event);
      return event;
    };
    expect(paste("<p>Text</p>").defaultPrevented).toBe(false);
    session.saving = {
      ...session.saving,
      getSnapshot: () => {
        return { status: "stale" };
      },
    } as typeof session.saving;
    expect(paste("").defaultPrevented).toBe(false);
    expect(start).not.toHaveBeenCalled();
  },
);
