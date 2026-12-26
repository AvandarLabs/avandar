import { commands } from "@tiptap/core";
import type { RawCommands } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";

/** What belongs to one block and must not appear on both halves of it. */
const OWN_FIELDS = ["id", "spaceAbove", "hint", "cite"];

/**
 * Clears what only one half may keep. The half with the text keeps it, so a
 * comment or link to a heading still points at it when someone adds a line
 * above.
 */
function _clearNewHalf(tr: Transaction): void {
  const { $from } = tr.selection;
  const secondStart = $from.before();
  const first = tr.doc.resolve(secondStart).nodeBefore;
  const second = $from.parent;
  if (!first) {
    return;
  }
  const isFirstNew = first.content.size === 0 && second.content.size > 0;
  const [node, position] = isFirstNew
    ? [first, secondStart - first.nodeSize]
    : [second, secondStart];
  OWN_FIELDS.filter((name) => {
    return name in node.attrs;
  }).forEach((name) => {
    tr.setNodeAttribute(position, name, null);
  });
}

/**
 * Splits the block at the caret in two, like the shared command of the same
 * name, which copies every attribute onto both halves.
 */
export const splitDataPageBlock: RawCommands["splitBlock"] = (options) => {
  return (props) => {
    const isSplit = commands.splitBlock(options)(props);
    if (isSplit && props.dispatch) {
      _clearNewHalf(props.tr);
    }
    return isSplit;
  };
};
