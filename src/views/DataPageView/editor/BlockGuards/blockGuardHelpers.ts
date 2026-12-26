import { NodeSelection } from "@tiptap/pm/state";
import type { Fragment } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";

const KEPT_NODE_NAMES = ["gadget", "lockedBlock"];

export function getSelectedBlock(state: EditorState): NodeSelection | undefined {
  const { selection } = state;
  return selection instanceof NodeSelection && selection.node.isBlock ? selection : undefined;
}

export function hasKeptBlock({ selection, doc }: EditorState): boolean {
  let found = false;
  if (!selection.empty) {
    doc.nodesBetween(selection.from, selection.to, (node) => {
      if (KEPT_NODE_NAMES.includes(node.type.name)) found = true;
    });
  }
  return found;
}

export function isGuardedSelection(state: EditorState): boolean {
  return getSelectedBlock(state) !== undefined || hasKeptBlock(state);
}

export function hasLockedBlock(content: Fragment): boolean {
  let found = false;
  content.descendants((node) => {
    if (node.type.name === "lockedBlock") found = true;
  });
  return found;
}
