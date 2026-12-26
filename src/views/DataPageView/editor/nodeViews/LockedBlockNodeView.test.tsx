import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LockedBlockNodeView } from "@/views/DataPageView/editor/nodeViews/LockedBlockNodeView";
import type { ReactNodeViewProps } from "@tiptap/react";

vi.mock("@/views/DataPageView/blocks/PictureBlock/PictureBlock", () => ({ PictureBlock: () => <span>picture</span> }));
vi.mock("@/views/DataPageView/blocks/CanvasArea/CanvasArea", () => ({ CanvasArea: () => <span>canvas</span> }));
vi.mock("@/views/DataPageView/editor/nodeViews/LockedBlockView", () => ({ LockedBlockView: () => <span>locked</span> }));

it.each([["image", "picture"], ["canvas", "canvas"], ["container", "locked"]])("draws the %s block with its view", (type, expected) => {
  const props = { node: { attrs: { block: { type } } } } as unknown as ReactNodeViewProps;
  render(<LockedBlockNodeView {...props} />);
  expect(screen.getByText(expected)).toBeTruthy();
});
