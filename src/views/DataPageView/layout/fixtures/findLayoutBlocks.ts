import { LayoutPages } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** Every block with an id, whatever it is in, by where it starts. */
export function findLayoutBlocks(
  doc: ProseMirrorNode,
): Array<[position: number, id: string]> {
  const blocks: Array<[position: number, id: string]> = [];
  doc.descendants((node, position) => {
    if (node.type.isInGroup("pageBlock")) {
      blocks.push([position, LayoutPages.getBlockId(node)]);
    }
    return [
      "row",
      "column",
      "container",
      "cellContainer",
      "canvasArea",
      "canvasItem",
    ].includes(node.type.name);
  });
  return blocks;
}
