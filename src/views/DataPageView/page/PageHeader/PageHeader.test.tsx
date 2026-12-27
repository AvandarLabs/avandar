import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

it("starts a line before the first block from the space below the title", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: { type: "doc", content: [{ type: "horizontalRule" }] },
  });
  const session = { editor, isReadOnly: false } as DataPageEditorSession;
  const view = render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DataPageEditorSessionContext.Provider value={session}>
          <PageHeader />
        </DataPageEditorSessionContext.Provider>
      </MantineProvider>
    </I18nProvider>,
  );
  try {
    fireEvent.mouseDown(view.getByRole("banner").lastElementChild!);
    expect(editor.state.doc.firstChild?.type.name).toBe("paragraph");
    expect(editor.state.doc.lastChild?.type.name).toBe("horizontalRule");
    expect(editor.state.selection.from).toBe(1);
  } finally {
    cleanup();
    editor.destroy();
  }
});
