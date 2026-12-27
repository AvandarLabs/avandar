import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { closeHistory, redoDepth, undoDepth } from "@tiptap/pm/history";
import { expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { BlockGuards } from "@/views/DataPageView/editor/BlockGuards/BlockGuards";
import { cleanPastedHtml } from "@/views/DataPageView/editor/cleanPastedHtml/cleanPastedHtml";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageHeader } from "@/views/DataPageView/page/PageHeader/PageHeader";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

function _renderHeader() {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), BlockGuards],
    editorProps: { transformPastedHTML: cleanPastedHtml },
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

it("pastes a heading, link, and list above the first gadget in one undo step", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    const original = editor.state.doc;
    openWithPointer();
    fireEvent.paste(openingLine(), {
      clipboardData: {
        getData: (type: string) => {
          return type === "text/html"
            ? '<h2><a href="https://example.org/">June report</a></h2><ul><li><strong>Cases</strong></li></ul>'
            : "June report\nCases";
        },
      },
    });
    const { doc } = editor.state;
    expect(doc.childCount).toBe(3);
    const heading = doc.child(0);
    const list = doc.child(1);
    expect(heading.type.name).toBe("heading");
    expect(heading.firstChild?.marks[0]?.attrs.href).toBe(
      "https://example.org/",
    );
    expect(list.type.name).toBe("bulletList");
    expect(list.firstChild?.firstChild?.firstChild?.marks[0]?.type.name).toBe(
      "bold",
    );
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
    expect(undoDepth(editor.state)).toBe(0);
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("pastes plain text into new paragraphs above the first gadget", () => {
  const { editor, openWithPointer, openingLine } = _renderHeader();
  try {
    openWithPointer();
    fireEvent.paste(openingLine(), {
      clipboardData: {
        getData: (type: string) => {
          return type === "text/plain" ? "June report\nCounty figures" : "";
        },
      },
    });
    const { doc } = editor.state;
    expect(doc.childCount).toBe(3);
    expect(doc.child(0).textContent).toBe("June report");
    expect(doc.child(1).textContent).toBe("County figures");
    expect(doc.child(2).attrs.id).toBe("cases");
  } finally {
    cleanup();
    editor.destroy();
  }
});

it("offers a keyboard-focusable opening line button", () => {
  const { editor, view, openingLine } = _renderHeader();
  try {
    const button = view.getByRole("button", { name: "Write above the first block" });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.change(openingLine(), { target: { value: "Hello" } });
    expect(editor.state.doc.firstChild?.textContent).toBe("Hello");
    expect(editor.state.doc.lastChild?.attrs.id).toBe("cases");
  } finally {
    cleanup();
    editor.destroy();
  }
});
