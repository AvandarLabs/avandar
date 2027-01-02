import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import type { Editor } from "@tiptap/react";

/** Selects and reveals the block requested by PagePreviewNotice. */
export function selectBlockById(editor: Editor, id: string): void {
  let position: number | undefined;
  editor.state.doc.descendants((node, nodePosition) => {
    if (position === undefined && node.attrs.id === id) {
      position = nodePosition;
    }
    return position === undefined;
  });
  if (position === undefined) {
    return;
  }

  selectDataPageBlock(editor.view, position);
  editor.view.dispatch(editor.state.tr.scrollIntoView());
}
