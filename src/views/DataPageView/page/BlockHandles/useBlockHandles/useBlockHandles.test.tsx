import { act, renderHook } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { expect, it } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { useBlockHandles } from "@/views/DataPageView/page/BlockHandles/useBlockHandles/useBlockHandles";

it("hides selected block handles until the editor or handles are focused", () => {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: createDataPageNodes(),
    content: { type: "doc", content: [{ type: "horizontalRule" }] },
  });
  editor.view.dispatch(
    editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
  );
  const { result, unmount } = renderHook(() => {
    return useBlockHandles(editor);
  });
  expect(result.current.block).toBeUndefined();
  act(() => {
    editor.view.dom.focus();
  });
  expect(result.current.block?.position).toBe(0);
  act(() => {
    result.current.onHandlesFocusChange(true);
    editor.view.dom.blur();
  });
  expect(result.current.block?.position).toBe(0);
  act(() => {
    result.current.onHandlesFocusChange(false);
  });
  expect(result.current.block).toBeUndefined();
  unmount();
  editor.destroy();
  element.remove();
});
