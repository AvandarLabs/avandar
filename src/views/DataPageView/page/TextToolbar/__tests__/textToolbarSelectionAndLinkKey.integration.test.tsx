import { act, renderHook } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { KeptSelection } from "@/views/DataPageView/editor/KeptSelection";
import { useTextSelection } from "@/views/DataPageView/page/TextToolbar/useTextSelection";
import { useTextToolbarKeys } from "@/views/DataPageView/page/TextToolbar/useTextToolbarKeys";

let activeEditor: Editor;
afterEach(() => {
  return activeEditor?.destroy();
});
function open(content: string) {
  activeEditor = new Editor({
    element: document.createElement("div"),
    extensions: [...createDataPageNodes(), KeptSelection],
    content,
  });
  return activeEditor;
}
it("offers all selected text to the toolbar", () => {
  const editor = open("<p>Read this</p>");
  const { result } = renderHook(() => {
    return useTextSelection(editor);
  });
  act(() => {
    editor.commands.selectAll();
  });
  expect(result.current).toEqual({ type: "words", from: 1, to: 10 });
});
it("does not offer all selected code to the toolbar", () => {
  const editor = open("<pre><code>code</code></pre>");
  const { result } = renderHook(() => {
    return useTextSelection(editor);
  });
  act(() => {
    editor.commands.selectAll();
  });
  expect(result.current).toBeUndefined();
});
it("opens the link action for Mod+K and leaves composing keys alone", () => {
  const editor = open("<p>Read</p>");
  const onLink = vi.fn();
  renderHook(() => {
    return useTextToolbarKeys({
      editor,
      onEnter: undefined,
      onClose: undefined,
      onLink,
    });
  });
  const composing = new KeyboardEvent("keydown", {
    key: "k",
    ctrlKey: true,
    isComposing: true,
    cancelable: true,
  });
  editor.view.dom.dispatchEvent(composing);
  expect(composing.defaultPrevented).toBe(false);
  const event = new KeyboardEvent("keydown", {
    key: "k",
    ctrlKey: true,
    cancelable: true,
  });
  editor.view.dom.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(onLink).toHaveBeenCalledOnce();
});
it.each(["gadget", "lockedBlock", "image"])(
  "hides the toolbar when Select All includes a %s",
  (type) => {
    const editor = open("<p>Read</p>");
    editor.commands.setContent({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Read" }] },
        { type },
      ],
    });
    const { result } = renderHook(() => {
      return useTextSelection(editor);
    });
    act(() => {
      editor.commands.selectAll();
    });
    expect(result.current).toBeUndefined();
  },
);

it.each(["<hr><p>Hello</p>", "<p>Hello</p><hr>", "<hr><p>Hello</p><hr>"])(
  "keeps all selected text highlighted beside dividers: %s",
  (content) => {
    const editor = open(content);
    const { result } = renderHook(() => {
      return useTextSelection(editor);
    });
    act(() => {
      editor.commands.selectAll();
    });
    expect(result.current?.type).toBe("words");
    expect(
      editor.view.dom.querySelector("[data-kept-selection]")?.textContent,
    ).toBe("Hello");
  },
);

it.each(["gadget", "lockedBlock", "image", "codeBlock"])(
  "keeps no selection highlight for %s",
  (type) => {
    const editor = open("<p>Hello</p>");
    editor.commands.setContent({
      type: "doc",
      content:
        type === "codeBlock"
          ? [{ type, content: [{ type: "text", text: "code" }] }]
          : [
              { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
              { type },
            ],
    });
    const { result } = renderHook(() => {
      return useTextSelection(editor);
    });
    act(() => {
      editor.commands.selectAll();
    });
    expect(result.current).toBeUndefined();
    expect(editor.view.dom.querySelector("[data-kept-selection]")).toBeNull();
  },
);
