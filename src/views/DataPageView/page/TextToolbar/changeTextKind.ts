import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { leaveLists } from "@/views/DataPageView/editor/leaveLists/leaveLists";
import { TextKind } from "@/views/DataPageView/page/TextToolbar/TextKind";
import type { Editor } from "@tiptap/core";

/** Gives every selected line a kind, as one undo step. */
export function changeTextKind(editor: Editor, kind: TextKind): void {
  focusDataPage(editor);
  editor
    .chain()
    .command(({ tr }) => {
      leaveLists(tr);
      TextKind.set(tr, kind);
      return true;
    })
    .run();
}
