import { isDefined } from "@avandar/utils";
import { NodeSelection } from "@tiptap/pm/state";
import type {
  Fragment,
  Node as ProseMirrorNode,
  ResolvedPos,
  Slice,
} from "@tiptap/pm/model";
import type { EditorState, Selection } from "@tiptap/pm/state";

const KEPT_NODE_NAMES = ["gadget", "lockedBlock", "image"];

/** Returns the active block NodeSelection, if one is selected. */
export function getSelectedBlock(
  state: EditorState,
): NodeSelection | undefined {
  const { selection } = state;
  return selection instanceof NodeSelection && selection.node.isBlock
    ? selection
    : undefined;
}

/** Returns whether the current selection spans a kept block node. */
export function hasKeptBlock({ selection, doc }: EditorState): boolean {
  let found = false;
  if (!selection.empty) {
    doc.nodesBetween(selection.from, selection.to, (node) => {
      if (KEPT_NODE_NAMES.includes(node.type.name)) {
        found = true;
      }
    });
  }
  return found;
}

/** Returns whether the selection targets a guarded or kept block. */
export function isGuardedSelection(state: EditorState): boolean {
  return getSelectedBlock(state) !== undefined || hasKeptBlock(state);
}

/** Returns whether the given fragment contains any locked block node. */
export function hasLockedBlock(content: Fragment): boolean {
  let found = false;
  content.descendants((node) => {
    if (node.type.name === "lockedBlock") {
      found = true;
    }
  });
  return found;
}

function _findIsolatingAncestor(
  $position: ResolvedPos,
): ProseMirrorNode | undefined {
  const depth = Array.from({ length: $position.depth }, (_, index) => {
    return $position.depth - index;
  }).find((candidate) => {
    return $position.node(candidate).type.spec.isolating === true;
  });
  return depth === undefined ? undefined : $position.node(depth);
}

/** Whether a pasted slice must be placed outside the selection's cell. */
export function isTooWideForCell(options: {
  doc: ProseMirrorNode;
  selection: Selection;
  slice: Slice;
}): boolean {
  const { doc, selection, slice } = options;
  const cells = [
    _findIsolatingAncestor(selection.$from),
    _findIsolatingAncestor(selection.$to),
  ].filter(isDefined);
  return slice.content.content.some(({ type }) => {
    return (
      !type.isInline &&
      doc.type.contentMatch.matchType(type) !== null &&
      cells.some((cell) => {
        return cell.type.contentMatch.matchType(type) === null;
      })
    );
  });
}

/**
 * Whether the caret is in a blank line that is all its column or box holds.
 * Deleting there takes the column or box away, instead of merging it into its
 * neighbor.
 */
export function isCaretInLoneBlankLine(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  return (
    empty &&
    $from.depth > 1 &&
    $from.parent.isTextblock &&
    $from.parent.content.size === 0 &&
    $from.node(-1).childCount === 1 &&
    $from.node(-1).type.spec.isolating === true
  );
}
