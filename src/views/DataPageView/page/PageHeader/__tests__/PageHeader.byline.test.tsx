/** Exercises editing and reading the page byline. */
import { act, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { NEUTRAL_SHADES } from "$/config/Theme";
import { i18n } from "@/i18n/i18n";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { renderPageHeader } from "./PageHeader.fixtures";

const profile = vi.hoisted(() => {
  return { name: "Ana López" };
});
vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return {
    useCurrentUserProfile: () => {
      return [{ fullName: profile.name }];
    },
  };
});

afterEach(() => {
  return cleanup();
});

it("edits each enabled field and groups quick typing into one undo", () => {
  const { editor, view } = renderPageHeader();
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "Title", subtitle: "", author: "", date: "" },
    });
  });
  const subtitle = view.getByRole("textbox", { name: "Subtitle" });
  fireEvent.change(subtitle, { target: { value: "A" } });
  fireEvent.change(subtitle, { target: { value: "About" } });
  expect(editor.state.doc.attrs.header).toEqual({
    title: "Title",
    subtitle: "About",
    author: "",
    date: "",
  });
  act(() => {
    editor.commands.undo();
  });
  expect(editor.state.doc.attrs.header.subtitle).toBe("");
  fireEvent.change(view.getByRole("textbox", { name: "Author" }), {
    target: { value: "Ana" },
  });
  fireEvent.change(view.getByRole("textbox", { name: "Date" }), {
    target: { value: "Spring" },
  });
  expect(editor.state.doc.attrs.header).toEqual({
    title: "Title",
    subtitle: "",
    author: "Ana",
    date: "Spring",
  });
  editor.destroy();
});

it("fills the author and date and advances focus", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-26T12:00:00Z"));
  const { editor, view, openingLine } = renderPageHeader();
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "Title", author: "", date: "" },
    });
  });
  fireEvent.click(view.getByRole("button", { name: 'Use "Ana López"' }));
  expect(editor.state.doc.attrs.header.author).toBe("Ana López");
  expect(view.queryByRole("button", { name: 'Use "Ana López"' })).toBeNull();
  expect(document.activeElement).toBe(
    view.getByRole("textbox", { name: "Date" }),
  );
  fireEvent.click(view.getByRole("button", { name: "Use today" }));
  expect(editor.state.doc.attrs.header.date).toBe(
    new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date()),
  );
  expect(document.activeElement).toBe(openingLine());
  editor.destroy();
  vi.useRealTimers();
});

it.each(['Use "Ana López"', "Use today"])(
  "renders %s in the quiet neutral ink",
  (name) => {
    const { editor, view } = renderPageHeader();
    act(() => {
      return setDataPageAttribute(editor, {
        name: "header",
        value: { title: "Title", author: "", date: "" },
      });
    });
    const button = view.getByRole("button", { name });
    expect(button.style.getPropertyValue("--button-color")).toBe(
      NEUTRAL_SHADES[7],
    );
    editor.destroy();
  },
);

it("navigates enabled fields on Enter, including after blur", () => {
  const { editor, view, title, openingLine } = renderPageHeader();
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "Title", subtitle: "", author: "", date: "" },
    });
  });
  const subtitle = view.getByRole("textbox", { name: "Subtitle" });
  const author = view.getByRole("textbox", { name: "Author" });
  const date = view.getByRole("textbox", { name: "Date" });
  fireEvent.keyDown(title, { key: "Enter" });
  expect(document.activeElement).toBe(subtitle);
  fireEvent.keyDown(subtitle, { key: "Enter" });
  expect(document.activeElement).toBe(author);
  fireEvent.blur(author);
  author.focus();
  fireEvent.keyDown(author, { key: "Enter" });
  expect(document.activeElement).toBe(date);
  fireEvent.blur(date);
  date.focus();
  fireEvent.keyDown(date, { key: "Enter" });
  expect(document.activeElement).toBe(openingLine());
  editor.destroy();
});

it("shows only enabled fields and renders filled parts without controls in read-only mode", () => {
  const { editor, view } = renderPageHeader({ isReadOnly: true });
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "Title", subtitle: "Meals", author: "", date: "Spring" },
    });
  });
  expect(view.getByText("Meals")).toBeTruthy();
  expect(view.getByText("Spring")).toBeTruthy();
  expect(view.queryByRole("textbox", { name: "Author" })).toBeNull();
  expect(view.queryByRole("button", { name: "Use today" })).toBeNull();
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "Title", subtitle: "", author: "", date: "" },
    });
  });
  expect(view.queryByText("Meals")).toBeNull();
  expect(view.queryByText("Spring")).toBeNull();
  editor.destroy();
});

it("omits disabled fields and the author suggestion without a profile name", () => {
  profile.name = "";
  const { editor, view } = renderPageHeader();
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "Title", author: "" },
    });
  });
  expect(view.queryByRole("textbox", { name: "Subtitle" })).toBeNull();
  expect(view.queryByRole("textbox", { name: "Date" })).toBeNull();
  expect(view.getByRole("textbox", { name: "Author" })).toBeTruthy();
  expect(view.queryByRole("button", { name: /Use/ })).toBeNull();
  profile.name = "Ana López";
  editor.destroy();
});

it.each(["author", "date"] as const)(
  "groups quick %s edits into one undo",
  (field) => {
    const { editor, view } = renderPageHeader();
    act(() => {
      return setDataPageAttribute(editor, {
        name: "header",
        value: { title: "Title", [field]: "" },
      });
    });
    const input = view.getByRole("textbox", {
      name: field === "author" ? "Author" : "Date",
    });
    fireEvent.change(input, { target: { value: "A" } });
    fireEvent.change(input, { target: { value: "AB" } });
    act(() => {
      editor.commands.undo();
    });
    expect(editor.state.doc.attrs.header[field]).toBe("");
    editor.destroy();
  },
);

it("writes today's date in the active language", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-26T12:00:00Z"));
  i18n.load("en-GB", {});
  i18n.activate("en-GB");
  const { editor, view } = renderPageHeader();
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "Title", date: "" },
    });
  });
  fireEvent.click(view.getByRole("button", { name: "Use today" }));
  expect(editor.state.doc.attrs.header.date).toBe("26 December 2026");
  cleanup();
  editor.destroy();
  i18n.activate("en");
  vi.useRealTimers();
});

it("uses wrapping controls for long subtitle, author and date values", () => {
  const { editor, view } = renderPageHeader();
  const longValue =
    "A long piece of text that can extend beyond the available page width ".repeat(
      8,
    );
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: {
        title: "Title",
        subtitle: longValue,
        author: longValue,
        date: longValue,
      },
    });
  });
  ["Subtitle", "Author", "Date"].forEach((name) => {
    const field = view.getByRole("textbox", { name });
    expect(field.tagName).toBe("TEXTAREA");
    expect((field as HTMLTextAreaElement).value).toBe(longValue);
  });
  editor.destroy();
});
