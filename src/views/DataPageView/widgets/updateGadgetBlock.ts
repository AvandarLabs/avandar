import { closeHistory } from "@tiptap/pm/history";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst/joinUndoBurst";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Editor } from "@tiptap/core";

/** New values for some fields of a gadget. Undefined takes a field away. */
export type GadgetBlockChanges = Partial<
  Omit<DataPageDocument.GadgetBlock, "id" | "type">
>;

/**
 * Changes the gadget with this id, wherever it is on the page now. Each call
 * is an undo step of its own, unless calls in quick succession share a
 * `burst`, for example while someone types a title.
 */
export function updateGadgetBlock(
  editor: Editor,
  options: Readonly<{
    id: string;
    changes: GadgetBlockChanges;
    burst?: string;
  }>,
): void {
  const { id, changes, burst } = options;
  const { view } = editor;
  const { tr, doc } = view.state;
  doc.descendants((node, position) => {
    if (node.type.name === "gadget" && node.attrs.id === id) {
      setBlockAttributes(tr, {
        position,
        attributes: Object.fromEntries(
          Object.entries(changes).map(([name, value]) => {
            return [name, value ?? null];
          }),
        ),
      });
    }
  });
  if (!tr.docChanged) {
    return;
  }
  view.dispatch(
    burst === undefined
      ? closeHistory(tr)
      : joinUndoBurst({ view, tr, name: `${burst}:${id}` }),
  );
}
