import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import { Theme } from "@/config/Theme/Theme";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import { PictureFilesExtension } from "@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { RenderResult } from "@testing-library/react";
import type { JSONContent } from "@tiptap/core";

type HeaderFixture = {
  editor: Editor;
  view: RenderResult;
  title: HTMLElement;
  openWithPointer: () => void;
  openingLine: () => HTMLElement;
};

function _makeHeaderEditor({
  content,
  title,
}: Readonly<{ content?: JSONContent[]; title?: string }>): Editor {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), BlockGuards, PictureFilesExtension],
    editorProps: { transformPastedHTML: cleanPastedHtml },
    content: {
      type: "doc",
      content: content ?? [
        {
          type: "gadget",
          attrs: { id: "cases", kind: "sample", settings: {} },
        },
      ],
    },
  });
  if (title !== undefined) {
    setDataPageAttribute(editor, {
      name: "header",
      value: { title: title },
    });
  }
  editor.storage.pictureFiles.dataPageId = "saved-page" as DataPage.Id;
  editor.storage.pictureFiles.expectedAccountId = "opening-account" as User.Id;
  return editor;
}

/** Opens the page header with a body editor for the opening line tests. */
export function renderPageHeader(
  options: {
    content?: JSONContent[];
    isReadOnly?: boolean;
    title?: string;
    startInTitle?: true | "select-all";
  } = {},
): HeaderFixture {
  const editor = _makeHeaderEditor(options);
  const session = {
    editor,
    startInTitle: options.startInTitle,
    titleSelectAllConsumed: { current: false },
    isReadOnly: options.isReadOnly ?? false,
  } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider theme={Theme}>
        <DataPageEditorSessionContext.Provider value={session}>
          <PageHeader />
          <EditorContent editor={editor} />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  return {
    editor,
    view,
    title: view.getByRole("textbox", { name: "Page title" }),
    openWithPointer: () => {
      fireEvent.click(view.getByRole("banner").lastElementChild!);
    },
    openingLine: () => {
      return view.getByRole("textbox", { name: "Opening line" });
    },
  };
}
