import { liftListItem } from "@tiptap/pm/schema-list";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { Transaction } from "@tiptap/pm/state";

function _findListedLine(tr: Transaction): number | undefined {
  const { from, to } = tr.selection;
  let found: number | undefined;
  tr.doc.nodesBetween(from, to, (node, position, parent) => {
    if (node.isTextblock && parent?.type.name === "listItem") {
      found ??= position + 1;
    }
    return found === undefined;
  });
  return found;
}

function _liftLine(options: { tr: Transaction; position: number }): boolean {
  const { tr, position } = options;
  const { doc } = tr;
  const state = EditorState.create({
    doc,
    selection: TextSelection.create(doc, position),
  });
  return liftListItem(doc.type.schema.nodes.listItem!)(state, (lift) => {
    lift.steps.forEach((step) => {
      return tr.step(step);
    });
  });
}

/** Takes every selected line out of its lists, preserving the selection. */
export function leaveLists(tr: Transaction): void {
  let line = _findListedLine(tr);
  while (line !== undefined && _liftLine({ tr, position: line })) {
    line = _findListedLine(tr);
  }
}

/** Lifts selected list lines one level for the list keyboard shortcut. */
export function liftListItemsOneLevel(tr: Transaction): boolean {
  const positions: number[] = [];
  tr.doc.nodesBetween(
    tr.selection.from,
    tr.selection.to,
    (node, position, parent) => {
      if (node.isTextblock && parent?.type.name === "listItem") {
        positions.push(position + 1);
      }
    },
  );
  let lifted = false;
  positions.reverse().forEach((position) => {
    lifted = _liftLine({ tr, position }) || lifted;
  });
  return lifted;
}
