import { act, renderHook } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { useTextSelection } from "@/views/DataPageView/page/TextToolbar/useTextSelection";
import { useTextToolbarKeys } from "@/views/DataPageView/page/TextToolbar/useTextToolbarKeys";

let editor: Editor;
afterEach(() => editor?.destroy());
function open(content: string) {
  editor = new Editor({ element: document.createElement("div"), extensions: createDataPageNodes(), content });
  return editor;
}
it("offers all selected text to the toolbar", () => {
  const editor = open("<p>Read this</p>");
  const { result } = renderHook(() => useTextSelection(editor));
  act(() => { editor.commands.selectAll(); });
  expect(result.current).toEqual({ type: "words", from: 1, to: 10 });
});
it("does not offer all selected code to the toolbar", () => {
  const editor = open("<pre><code>code</code></pre>");
  const { result } = renderHook(() => useTextSelection(editor));
  act(() => { editor.commands.selectAll(); });
  expect(result.current).toBeUndefined();
});
it("opens the link action for Mod+K and leaves composing keys alone", () => {
  const editor = open("<p>Read</p>");
  const onLink = vi.fn();
  renderHook(() => useTextToolbarKeys({ editor, onEnter: undefined, onClose: undefined, onLink }));
  const composing = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, isComposing: true, cancelable: true });
  editor.view.dom.dispatchEvent(composing);
  expect(composing.defaultPrevented).toBe(false);
  const event = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true });
  editor.view.dom.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(onLink).toHaveBeenCalledOnce();
});
it.each(["gadget", "lockedBlock"])("hides the toolbar when Select All includes a %s", (type) => {
  const editor = open("<p>Read</p>");
  editor.commands.setContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Read" }] }, { type }] });
  const { result } = renderHook(() => useTextSelection(editor));
  act(() => { editor.commands.selectAll(); });
  expect(result.current).toBeUndefined();
});
