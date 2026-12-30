import { Extension } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";

function _isAtPageStart(editor: Editor): boolean {
  const { selection } = editor.state;
  const isInFirstBlock = Array.from(
    {
      length:
        selection.$from.depth + (selection instanceof NodeSelection ? 1 : 0),
    },
    (_, depth) => {
      return selection.$from.index(depth) === 0;
    },
  ).every(Boolean);
  return (
    isInFirstBlock &&
    (selection instanceof NodeSelection ||
      (selection.empty && editor.view.endOfTextblock("up")))
  );
}

/** Goes from the first line of a page up to its title with the up arrow. */
export function createTitleKeys(
  options: Readonly<{ onEnterTitle: () => void }>,
): Extension {
  return Extension.create({
    name: "titleKeys",
    addKeyboardShortcuts() {
      return {
        ArrowUp: ({ editor }) => {
          if (!_isAtPageStart(editor)) {
            return false;
          }
          options.onEnterTitle();
          return true;
        },
      };
    },
  });
}
