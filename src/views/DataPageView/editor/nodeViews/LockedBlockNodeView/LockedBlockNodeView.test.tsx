import { render, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { DecorationSet } from "@tiptap/pm/view";
import { expect, it, vi } from "vitest";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { LockedBlockNodeView } from "@/views/DataPageView/editor/nodeViews/LockedBlockNodeView/LockedBlockNodeView";
import type { Node } from "@tiptap/core";
import type { ReactNodeViewProps } from "@tiptap/react";

vi.mock("@/views/DataPageView/blocks/PictureBlock", () => {
  return {
    PictureBlock: () => {
      return <span>picture</span>;
    },
  };
});
vi.mock("@/views/DataPageView/blocks/CanvasArea", () => {
  return {
    CanvasArea: () => {
      return <span>canvas</span>;
    },
  };
});
vi.mock(
  "@/views/DataPageView/editor/nodeViews/LockedBlockView/LockedBlockView",
  () => {
    return {
      LockedBlockView: () => {
        return <span>locked</span>;
      },
    };
  },
);

it.each([
  ["image", "picture"],
  ["canvas", "canvas"],
  ["container", "locked"],
])("draws the %s block with its view", (type, expected) => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createDataPageNodes(),
    content: {
      type: "doc",
      content: [{ type: "lockedBlock", attrs: { block: { type } } }],
    },
  });
  const props: ReactNodeViewProps = {
    editor,
    node: editor.state.doc.firstChild!,
    view: editor.view,
    getPos: () => {
      return 0;
    },
    HTMLAttributes: {},
    decorations: [],
    innerDecorations: DecorationSet.empty,
    extension: editor.extensionManager.extensions[0] as Node,
    selected: false,
    updateAttributes: vi.fn(),
    deleteNode: vi.fn(),
    ref: { current: null },
  };
  render(<LockedBlockNodeView {...props} />);
  expect(screen.getByText(expected)).toBeTruthy();
  editor.destroy();
});
