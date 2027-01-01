/** Opening a copied title preserves the intended text selection. */
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { Theme } from "@/config/Theme/Theme";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { createRef } from "react";
import { PageTitle } from "./PageTitle";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

afterEach(cleanup);

it.each([
  ["select-all", "Untitled page (copy)", "X"],
  [true, "Meals (copy)", "Meals (copy)X"],
] as const)("opens with %s selection", (startInTitle, title, expected) => {
  const editor = new Editor({ extensions: createDataPageNodes(), content: "<p>Body</p>" });
  setDataPageAttribute(editor, { name: "header", value: { title } });
  const session = { editor, isReadOnly: false, startInTitle } as DataPageEditorSession;
  render(<I18nProvider i18n={i18n}><MantineProvider theme={Theme}><DataPageEditorSessionContext.Provider value={session}><PageTitle input={createRef()} onEnterBody={() => {}} /></DataPageEditorSessionContext.Provider></MantineProvider></I18nProvider>);
  const field = screen.getByRole("textbox", { name: "Page title" }) as HTMLTextAreaElement;
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: `${field.value.slice(0, field.selectionStart)}X${field.value.slice(field.selectionEnd)}` } });
  expect(field.value).toBe(expected);
  editor.destroy();
});
