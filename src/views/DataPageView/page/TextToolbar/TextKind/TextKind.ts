import { matchLiteral } from "@avandar/utils";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

/** The kinds of text someone can choose for a line. */
export const TEXT_KINDS = [
  "text",
  "heading1",
  "heading2",
  "heading3",
  "quote",
] as const;

/** One of the kinds of text someone can choose. */
export type TextKind = (typeof TEXT_KINDS)[number];

/** What a selection is, which can also be a kind nobody can choose. */
export type SelectedTextKind = TextKind | "heading4" | "mixed";

type NodeOptions = { name: string; attributes: Record<string, unknown> };

function _getNodeOptions(kind: TextKind): NodeOptions {
  return matchLiteral(kind, {
    text: { name: "paragraph", attributes: {} },
    heading1: { name: "heading", attributes: { level: 1 } },
    heading2: { name: "heading", attributes: { level: 2 } },
    heading3: { name: "heading", attributes: { level: 3 } },
    quote: { name: "quote", attributes: {} },
  });
}

function _getKind(node: ProseMirrorNode): SelectedTextKind {
  switch (node.type.name) {
    case "heading":
      return `heading${node.attrs.level}` as SelectedTextKind;
    case "quote":
      return "quote";
    default:
      return "text";
  }
}

type PlacedNode = { node: ProseMirrorNode; position: number };

/** The lines a selection touches. */
function _getSelectedLines(options: {
  doc: ProseMirrorNode;
  from: number;
  to: number;
}): PlacedNode[] {
  const { doc, from, to } = options;
  const lines: PlacedNode[] = [];
  doc.nodesBetween(from, to, (node, position) => {
    if (node.isTextblock && node.type.spec.code !== true) {
      lines.push({ node, position });
    }
  });
  return lines;
}

/** The kind of text that is selected, or changes it. */
export const TextKind = {
  /** The one kind of every selected line, or `mixed`. */
  getSelected: (state: EditorState): SelectedTextKind => {
    const { from, to } = state.selection;
    const kinds = new Set(
      _getSelectedLines({ doc: state.doc, from, to }).map(({ node }) => {
        return _getKind(node);
      }),
    );
    const [kind = "text"] = kinds;
    return kinds.size > 1 ? "mixed" : kind;
  },

  /**
   * Gives every selected line a kind. Each keeps its id, so that comments and
   * links still point at it. Take the lines out of their lists first.
   */
  set: (tr: Transaction, kind: TextKind): void => {
    const { name, attributes } = _getNodeOptions(kind);
    const type = tr.doc.type.schema.nodes[name]!;
    const { from, to } = tr.selection;
    _getSelectedLines({ doc: tr.doc, from, to }).forEach(
      ({ node, position }) => {
        const $line = tr.doc.resolve(position);
        const index = $line.index();
        if ($line.parent.canReplaceWith(index, index + 1, type)) {
          tr.setNodeMarkup(position, type, { ...node.attrs, ...attributes });
        }
      },
    );
  },
};
