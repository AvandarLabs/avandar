// @vitest-environment happy-dom
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { redo, undo, undoDepth } from "@tiptap/pm/history";
import { EditorContent } from "@tiptap/react";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";

function _editor(hinted = false): Editor {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const editor = new Editor({
    element,
    extensions: [
      ...createDataPageNodes(),
      DataPageUpkeep,
      createSlashMenuExtension(),
    ],
    content: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: hinted ? { id: "hinted", hint: "Say why" } : { id: "hello" },
          content: hinted ? [] : [{ type: "text", text: "Hello" }],
        },
      ],
    },
  });
  render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <EditorContent editor={editor} />
      </MantineProvider>
    </I18nProvider>,
  );
  editor.view.focus();
  return editor;
}

async function _settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
  });
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("add line history", () => {
  it("undoes and redoes a filtered add-menu choice in one step", async () => {
    const editor = _editor();
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("he"));
    });
    await _settle();
    const option = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((element) => element.textContent?.includes("Large heading"));
    expect(option).toBeDefined();
    act(() => {
      fireEvent.click(option!);
    });
    await _settle();
    const chosen = editor.getJSON();
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(before);
    expect(undoDepth(editor.state)).toBe(0);
    act(() => {
      redo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(chosen);
    act(() => {
      editor.destroy();
    });
  });

  it("promotes an escaped filtered query into one undoable edit", async () => {
    const editor = _editor();
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("quo"));
    });
    await _settle();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await _settle();
    expect(editor.state.doc.textContent).toBe("Hello/quo");
    const after = editor.getJSON();
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(before);
    expect(undoDepth(editor.state)).toBe(0);
    act(() => {
      redo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(after);
    act(() => {
      editor.destroy();
    });
  });

  it("cancels a query erased back to the slash without history", async () => {
    const editor = _editor();
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("quo"));
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.delete(9, 12));
    });
    await _settle();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await _settle();
    expect(editor.getJSON()).toEqual(before);
    expect(undoDepth(editor.state)).toBe(0);
    act(() => {
      editor.destroy();
    });
  });

  it("promotes deleting a new temporary slash", async () => {
    const editor = _editor();
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.delete(8, 9));
    });
    await _settle();
    expect(editor.state.doc.childCount).toBe(2);
    const after = editor.getJSON();
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(before);
    act(() => {
      redo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(after);
    act(() => {
      editor.destroy();
    });
  });

  it("restores a hinted blank after a filtered choice", async () => {
    const editor = _editor();
    act(() => {
      editor.commands.setContent({
        type: "doc",
        content: [
          {
            type: "paragraph",
            attrs: { id: "hinted", hint: "Say why", align: "center" },
          },
        ],
      });
    });
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("quo"));
    });
    await _settle();
    const option = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((element) => element.textContent?.includes("Quote"));
    expect(option).toBeDefined();
    act(() => {
      fireEvent.click(option!);
    });
    await _settle();
    const after = editor.getJSON();
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(before);
    act(() => {
      redo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(after);
    act(() => {
      editor.destroy();
    });
  });

  it("promotes pasted content and cancels filtered search on undo", async () => {
    const editor = _editor();
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(
        editor.state.tr.insertText("pasted", 9).setMeta("paste", true),
      );
    });
    await _settle();
    expect(editor.state.doc.textContent).toBe("Hello/pasted");
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(before);
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("he"));
    });
    await _settle();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "z",
          ctrlKey: true,
          bubbles: true,
        }),
      );
    });
    await _settle();
    expect(editor.getJSON()).toEqual(before);
    act(() => {
      editor.destroy();
    });
  });

  it("promotes splitting a search with no matching choices", async () => {
    const editor = _editor();
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("xyz"));
    });
    await _settle();
    expect(AddLine.getCleanDoc(editor.view).toJSON()).toEqual(before);
    act(() => {
      editor.commands.splitBlock();
    });
    await _settle();
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(before);
    expect(undoDepth(editor.state)).toBe(0);
    act(() => {
      editor.destroy();
    });
  });

  it("keeps an earlier edit separate when an escaped search is undone", async () => {
    const editor = _editor();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("CURRENT", 6));
    });
    const before = editor.getJSON();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await _settle();
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText("quo"));
    });
    await _settle();
    act(() => {
      editor.view.dom.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await _settle();
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.getJSON()).toEqual(before);
    act(() => {
      editor.destroy();
    });
  });

  it("restores a hinted blank through escaped query undo and redo", async () => {
    const editor = _editor(true);
    const before = editor.getJSON();
    act(() => { AddLine.open(editor.view, 0); });
    await _settle();
    act(() => { editor.view.dispatch(editor.state.tr.insertText("quo")); });
    await _settle();
    act(() => {
      editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await _settle();
    expect(editor.state.doc.textContent).toBe("/quo");
    expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(0);
    const after = editor.getJSON();
    act(() => { undo(editor.state, editor.view.dispatch); });
    expect(editor.getJSON()).toEqual(before);
    act(() => { redo(editor.state, editor.view.dispatch); });
    expect(editor.getJSON()).toEqual(after);
    act(() => { editor.destroy(); });
  });

  it("preserves pending redo after erasing and cancelling a query", async () => {
    const editor = _editor();
    act(() => { editor.view.dispatch(editor.state.tr.insertText("!", 6)); });
    const edited = editor.getJSON();
    act(() => { undo(editor.state, editor.view.dispatch); });
    const before = editor.getJSON();
    act(() => { AddLine.open(editor.view, 0); });
    await _settle();
    act(() => { editor.view.dispatch(editor.state.tr.insertText("quo")); });
    await _settle();
    act(() => { editor.view.dispatch(editor.state.tr.delete(9, 12)); });
    await _settle();
    act(() => {
      editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await _settle();
    expect(editor.getJSON()).toEqual(before);
    act(() => { redo(editor.state, editor.view.dispatch); });
    expect(editor.getJSON()).toEqual(edited);
    act(() => { editor.destroy(); });
  });


  it("preserves hinted text redo after erasing and cancelling a query", async () => {
    const editor = _editor(true);
    act(() => { editor.view.dispatch(editor.state.tr.insertText("abc", 1)); });
    const typed = editor.getJSON();
    act(() => { undo(editor.state, editor.view.dispatch); });
    const before = editor.getJSON();
    act(() => { AddLine.open(editor.view, 0); });
    await _settle();
    act(() => { editor.view.dispatch(editor.state.tr.insertText("quo")); });
    await _settle();
    act(() => { editor.view.dispatch(editor.state.tr.delete(2, 5)); });
    await _settle();
    act(() => {
      editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await _settle();
    expect(editor.getJSON()).toEqual(before);
    expect(undoDepth(editor.state)).toBe(0);
    act(() => { redo(editor.state, editor.view.dispatch); });
    expect(editor.getJSON()).toEqual(typed);
    act(() => { editor.destroy(); });
  });


  it("restores the hint when deleting the slash on a reused blank", async () => {
    const editor = _editor(true);
    const before = editor.getJSON();
    act(() => { AddLine.open(editor.view, 0); });
    await _settle();
    act(() => { editor.view.dispatch(editor.state.tr.delete(1, 2)); });
    await _settle();
    expect(editor.getJSON()).toEqual(before);
    expect(undoDepth(editor.state)).toBe(0);
    act(() => { editor.destroy(); });
  });

});
