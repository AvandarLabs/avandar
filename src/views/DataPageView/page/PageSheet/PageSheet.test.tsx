import { render, cleanup } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageSheet } from "@/views/DataPageView/page/PageSheet/PageSheet";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";

vi.mock("@/views/DataPageView/page/PageHeader/PageHeader", () => {
  return {
    PageHeader: () => {
      return <input data-page-title="" />;
    },
  };
});
vi.mock("@/views/DataPageView/page/filters/PageFilterBar/PageFilterBar", () => {
  return {
    PageFilterBar: () => {
      return <input aria-label="Link address" />;
    },
  };
});
vi.mock("@/views/DataPageView/page/PageBody/PageBody", () => {
  return {
    PageBody: () => {
      return (
        <div data-gadget-host="" contentEditable={false}>
          <button>Gadget</button>
          <input aria-label="Gadget input" />
          <div
            contentEditable
            suppressContentEditableWarning
            aria-label="Gadget editor"
          >
            <span>nested</span>
          </div>
        </div>
      );
    },
  };
});

let editor: Editor;
afterEach(() => {
  cleanup();
  editor?.destroy();
});

function setup() {
  editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: "<p>before</p>",
  });
  editor.commands.insertContentAt(7, "!");
  const session = { editor } as DataPageEditorSession;
  return render(
    <DataPageEditorSessionContext.Provider value={session}>
      <PageSheet />
    </DataPageEditorSessionContext.Provider>,
  );
}

function press({
  target,
  options = {},
}: {
  target: Element;
  options?: KeyboardEventInit;
}) {
  const event = new KeyboardEvent("keydown", {
    key: "z",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
    ...options,
  });
  target.dispatchEvent(event);
  return event;
}

it.each([{ key: "z" }, { key: "z", shiftKey: true }, { key: "y" }])(
  "keeps native history in standalone fields for $key",
  (key) => {
    const view = setup();
    const before = editor.state.doc.textContent;
    expect(
      press({ target: view.getByLabelText("Link address"), options: key })
        .defaultPrevented,
    ).toBe(false);
    expect(editor.state.doc.textContent).toBe(before);
    expect(
      press({ target: view.getByLabelText("Gadget input"), options: key })
        .defaultPrevented,
    ).toBe(false);
    expect(
      press({ target: view.getByText("nested"), options: key })
        .defaultPrevented,
    ).toBe(false);
    expect(editor.state.doc.textContent).toBe(before);
  },
);

it.each(["[data-page-title]", "button"])(
  "undoes the page from %s",
  (selector) => {
    const view = setup();
    const before = editor.state.doc.textContent;
    const target = view.container.querySelector(selector)!;
    expect(press({ target }).defaultPrevented).toBe(true);
    expect(editor.state.doc.textContent).not.toBe(before);
  },
);
