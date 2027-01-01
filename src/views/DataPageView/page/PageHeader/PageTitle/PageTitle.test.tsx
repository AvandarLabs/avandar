/** Opening a copied title preserves the intended text selection. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { createRef } from "react";
import { afterEach, expect, it } from "vitest";
import { Theme } from "@/config/Theme/Theme";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { renderPageHeader } from "../__tests__/PageHeader.fixtures";
import { PageTitle } from "./PageTitle";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

afterEach(cleanup);

it.each([
  ["select-all", "Untitled page (copy)", "X"],
  [true, "Meals (copy)", "Meals (copy)X"],
] as const)("opens with %s selection", (startInTitle, title, expected) => {
  const editor = new Editor({
    extensions: createDataPageNodes(),
    content: "<p>Body</p>",
  });
  setDataPageAttribute(editor, { name: "header", value: { title } });
  const session = {
    editor,
    isReadOnly: false,
    startInTitle,
    titleSelectAllConsumed: { current: false },
  } as DataPageEditorSession;
  render(
    <I18nProvider i18n={i18n}>
      <MantineProvider theme={Theme}>
        <DataPageEditorSessionContext.Provider value={session}>
          <PageTitle input={createRef()} onEnterBody={() => {}} />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  const field = screen.getByRole("textbox", {
    name: "Page title",
  }) as HTMLTextAreaElement;
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, {
    target: {
      value: `${field.value.slice(0, field.selectionStart)}X${field.value.slice(field.selectionEnd)}`,
    },
  });
  expect(field.value).toBe(expected);
  editor.destroy();
});

it("does not focus or select the edited title when it is shown again", () => {
  const { editor, view } = renderPageHeader({
    title: "Untitled page (copy)",
    startInTitle: "select-all",
  });
  const title = view.getByRole("textbox", {
    name: "Page title",
  }) as HTMLTextAreaElement;
  expect(document.activeElement).toBe(title);
  expect(title.selectionStart).toBe(0);
  expect(title.selectionEnd).toBe(title.value.length);
  fireEvent.change(title, { target: { value: "X" } });
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "X", hideTitle: true },
    });
  });
  const button = view.getByRole("button", {
    name: "Write above the first block",
  });
  button.focus();
  act(() => {
    return setDataPageAttribute(editor, {
      name: "header",
      value: { title: "X" },
    });
  });
  const shown = view.getByRole("textbox", {
    name: "Page title",
  }) as HTMLTextAreaElement;
  expect(document.activeElement).toBe(button);
  shown.focus();
  expect(shown.selectionStart).toBe(shown.value.length);
  expect(shown.selectionEnd).toBe(shown.value.length);
  fireEvent.change(shown, {
    target: {
      value: `${shown.value.slice(0, shown.selectionStart)}Y${shown.value.slice(shown.selectionEnd)}`,
    },
  });
  expect(shown.value).toBe("XY");
  editor.destroy();
});
