// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { createPageInteractions } from "@/views/DataPageView/editor/interactions/createPageInteractions";
import { createColumnNodeView } from "@/views/DataPageView/editor/nodeViews/createColumnNodeView/createColumnNodeView";
import type { NodeViewRendererProps } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

it("keeps the column identity in its DOM as the node changes", () => {
  const type = {};
  const node = { type, attrs: { id: "first" } };
  const render = createColumnNodeView({ interactions: createPageInteractions() });
  const result = render({ node, view: {}, getPos: () => 0 } as unknown as NodeViewRendererProps);
  const dom = result.dom as HTMLElement;
  expect(dom.dataset.tileId).toBe("first");
  expect(result.update?.({ type, attrs: { id: "second" } } as unknown as ProseMirrorNode, [], {} as never)).toBe(true);
  expect(dom.dataset.tileId).toBe("second");
  result.update?.({ type, attrs: { id: null } } as unknown as ProseMirrorNode, [], {} as never);
  expect(dom.dataset.tileId).toBe("null");
});
