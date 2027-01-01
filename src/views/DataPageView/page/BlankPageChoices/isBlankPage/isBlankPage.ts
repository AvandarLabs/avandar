import type { Node } from "@tiptap/pm/model";

/** Whether the editor has only an empty, unprompted writing line. */
export function isBlankPage(doc: Node): boolean {
  const line = doc.firstChild;
  return (
    doc.childCount === 1 &&
    line?.type.name === "paragraph" &&
    line.content.size === 0 &&
    !line.attrs.hint
  );
}
