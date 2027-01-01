import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** Finds eligible text for Select All in the toolbar and kept highlight. */
export function getAllSelectionTextRange(
  doc: ProseMirrorNode,
): { from: number; to: number } | undefined {
  let from: number | undefined;
  let to: number | undefined;
  let hasWords = false;
  let hasProtectedBlock = false;
  doc.descendants((node, pos) => {
    if (
      node.type.name === "gadget" ||
      node.type.name === "lockedBlock" ||
      node.type.name === "image"
    ) {
      hasProtectedBlock = true;
    }
    if (node.isTextblock && !node.type.spec.code) {
      from ??= pos + 1;
      to = pos + 1 + node.content.size;
      hasWords ||= node.textContent.trim() !== "";
    }
  });
  return !hasProtectedBlock &&
    hasWords &&
    from !== undefined &&
    to !== undefined
    ? { from, to }
    : undefined;
}
