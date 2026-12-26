import { focusDataPage } from "@/views/DataPageView/editor/focusDataPage";
import { TextKind } from "@/views/DataPageView/page/TextToolbar/TextKind";
import type { Editor, SingleCommands } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";

/** Takes the selected lines out of their lists, one level at a time. */
function _leaveLists(options: {
  tr: Transaction;
  commands: SingleCommands;
}): void {
  const { tr, commands } = options;
  const { $from } = tr.selection;
  const isInList = $from.depth > 1 && $from.node(-1).type.name === "listItem";
  if (isInList && commands.liftListItem("listItem")) {
    _leaveLists(options);
  }
}

/** Gives every selected line a kind, as one undo step. */
export function changeTextKind(editor: Editor, kind: TextKind): void {
  focusDataPage(editor);
  editor
    .chain()
    .command(({ tr, commands }) => {
      _leaveLists({ tr, commands });
      TextKind.set(tr, kind);
      return true;
    })
    .run();
}
