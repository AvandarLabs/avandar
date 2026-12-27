import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { closeHistory, redoDepth, undoDepth } from "@tiptap/pm/history";
import { expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

function _renderHeader() {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: {
      type: "doc",
      content: [
        {
          type: "gadget",
          attrs: { id: "cases", kind: "sample", settings: {} },
        },
      ],
    },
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
  return {
    editor,
    title: view.getByRole("textbox", { name: "Page title" }),
    openWithPointer: () => {
      fireEvent.click(view.getByRole("banner").lastElementChild!);
    },
    openingLine: () => view.getByRole("textbox", { name: "Opening line" }),
  };
}

it.each(["Enter", "ArrowDown"])(
  "%s from the title lets someone write before a first gadget",
  (key) => {
    const { editor, title, openingLine } = _renderHeader();
    try {
      fireEvent.keyDown(title, { key });
      fireEvent.change(openingLine(), { target: { value: "June report" } });
      expect(editor.state.doc.firstChild?.textContent).toBe("June report");
      expect(editor.state.doc.lastChild?.attrs.id).toBe("cases");
    } finally {
      cleanup();
      editor.destroy();
    }
  },
);

it("preserves the document and redo history when the opening line is left blank", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    const { schema, tr } = editor.state;
    editor.view.dispatch(
      closeHistory(tr.insert(0, schema.nodes.paragraph!.create())),
    );
    editor.commands.undo();
    const original = editor.state.doc;
    expect(redoDepth(editor.state)).toBe(1);
    openWithPointer();
    fireEvent.blur(openingLine());
    expect(editor.state.doc.eq(original)).toBe(true);
    expect(undoDepth(editor.state)).toBe(0);
    expect(redoDepth(editor.state)).toBe(1);
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("undoes the opening sentence and its new paragraph together", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    const original = editor.state.doc;
    openWithPointer();
    fireEvent.change(openingLine(), { target: { value: "The June figures." } });
    expect(editor.state.doc.firstChild?.textContent).toBe("The June figures.");
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
  } finally {
    cleanup();
    editor.destroy();
  }
});
