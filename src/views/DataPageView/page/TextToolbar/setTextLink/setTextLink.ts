import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import type { Editor } from "@tiptap/core";

/**
 * Gives the selected words a link, or the whole link at the caret another
 * address. Without an address it takes the link away.
 */
export function setTextLink(editor: Editor, href: string | undefined): void {
  focusDataPage(editor);
  const chain = editor.chain();
  if (editor.state.selection.empty) {
    chain.extendMarkRange("link");
  }
  (href === undefined ? chain.unsetLink() : chain.setLink({ href })).run();
}
