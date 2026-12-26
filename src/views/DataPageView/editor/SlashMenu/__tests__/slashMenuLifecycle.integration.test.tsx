// @vitest-environment happy-dom
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { undo } from "@tiptap/pm/history";
import { EditorContent } from "@tiptap/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine";
import { createSlashMenuExtension } from "@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension";

function _editor(): Editor {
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
          attrs: { id: "hello" },
          content: [{ type: "text", text: "Hello" }],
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

describe("slash menu lifecycle", () => {
  it("cancels an untouched line on undo without undoing typing", async () => {
    const editor = _editor();
    editor.view.dispatch(editor.state.tr.insertText("CURRENT", 6));
    AddLine.open(editor.view, 0);
    editor.view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }),
    );
    await _settle();
    expect(editor.state.doc.textContent).toBe("HelloCURRENT");
    editor.destroy();
  });

  it("mounts a settled menu and inserts a choice without Map.groupBy", async () => {
    const editor = _editor();
    const originalGroupBy = Object.getOwnPropertyDescriptor(Map, "groupBy");
    Object.defineProperty(Map, "groupBy", {
      value: undefined,
      configurable: true,
    });
    try {
      act(() => {
        return AddLine.open(editor.view, 0);
      });
      await _settle();
      expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(1);
      const option = document.querySelector<HTMLElement>('[role="option"]');
      expect(option).not.toBeNull();
      act(() => {
        return fireEvent.click(option!);
      });
      await _settle();
      expect(editor.state.doc.textContent).not.toContain("/");
      act(() => {
        undo(editor.state, editor.view.dispatch);
      });
      expect(editor.state.doc.textContent).toBe("Hello");
      expect(editor.state.doc.childCount).toBe(1);
    } finally {
      if (originalGroupBy) {
        Object.defineProperty(Map, "groupBy", originalGroupBy);
      } else {
        Reflect.deleteProperty(Map, "groupBy");
      }
      act(() => {
        return editor.destroy();
      });
    }
  });

  it("restores a hinted blank line after undoing a choice", async () => {
    const editor = _editor();
    editor.commands.setContent({
      type: "doc",
      content: [
        { type: "paragraph", attrs: { hint: "Say why", align: "center" } },
      ],
    });
    act(() => {
      return AddLine.open(editor.view, 0);
    });
    await _settle();
    const option = document.querySelector<HTMLElement>('[role="option"]');
    expect(option).not.toBeNull();
    act(() => {
      return fireEvent.click(option!);
    });
    await _settle();
    act(() => {
      undo(editor.state, editor.view.dispatch);
    });
    expect(editor.state.doc.firstChild?.attrs.hint).toBe("Say why");
    expect(editor.state.doc.firstChild?.attrs.align).toBe("center");
    expect(editor.state.doc.textContent).toBe("");
    act(() => {
      return editor.destroy();
    });
  });

  it("opens when the suggestion decoration has no ID", async () => {
    const editor = _editor();
    const original = Element.prototype.getAttribute;
    const getAttribute = vi
      .spyOn(Element.prototype, "getAttribute")
      .mockImplementation(function (name) {
        return name === "data-decoration-id" ? null : original.call(this, name);
      });
    try {
      act(() => {
        AddLine.open(editor.view, 0);
      });
      await _settle();
      expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(1);
    } finally {
      getAttribute.mockRestore();
      act(() => {
        editor.destroy();
      });
    }
  });

  it("does not mount after immediate blur", async () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    editor.view.dom.dispatchEvent(
      new FocusEvent("blur", {
        relatedTarget: document.createElement("textarea"),
      }),
    );
    await _settle();
    expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(0);
    expect(editor.state.doc.textContent).toBe("Hello");
    editor.destroy();
  });

  it("does not mount after immediate destruction", async () => {
    const editor = _editor();
    AddLine.open(editor.view, 0);
    editor.destroy();
    await _settle();
    expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(0);
  });
});
