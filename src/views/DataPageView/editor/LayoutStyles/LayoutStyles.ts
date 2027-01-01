import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { joinUndoBurst } from "@/views/DataPageView/editor/joinUndoBurst/joinUndoBurst";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

type LayoutStylesState = {
  preview: readonly LayoutChange[];
  decorations: DecorationSet;
};

type LayoutStylesMeta = { preview: readonly LayoutChange[] };

const pluginKey = new PluginKey<LayoutStylesState>("layoutStyles");

function _toPixels(value: number | null | undefined): string | undefined {
  return typeof value === "number" ? `${value}px` : undefined;
}

/** The styles that draw one node's stored sizes, for the page's CSS. */
function _getStyles(options: {
  typeName: string;
  attrs: ProseMirrorNode["attrs"];
}): Record<string, string | undefined> {
  const { typeName, attrs } = options;
  return typeName === "column"
    ? { "--column-width": String(attrs.width) }
    : {
        "--block-space-above": _toPixels(attrs.spaceAbove),
        "--block-height": _toPixels(attrs.height),
        "text-align": attrs.align ?? undefined,
      };
}

function _buildDecorations(options: {
  doc: ProseMirrorNode;
  preview: readonly LayoutChange[];
}): DecorationSet {
  const { doc, preview } = options;
  const previewByPosition = new Map<number, LayoutChange["attributes"]>();
  preview.forEach(({ position, attributes }) => {
    previewByPosition.set(position, {
      ...previewByPosition.get(position),
      ...attributes,
    });
  });
  const decorations: Decoration[] = [];
  doc.descendants((node, position) => {
    if (node.isInline) {
      return false;
    }
    const styles = _getStyles({
      typeName: node.type.name,
      attrs: { ...node.attrs, ...previewByPosition.get(position) },
    });
    const style = Object.entries(styles)
      .flatMap(([name, value]) => {
        return value === undefined ? [] : [`${name}: ${value}`];
      })
      .join("; ");
    if (style) {
      decorations.push(
        Decoration.node(position, position + node.nodeSize, { style }),
      );
    }
    return !node.isTextblock;
  });
  return DecorationSet.create(doc, decorations);
}

function _buildState(options: LayoutStylesMeta & { doc: ProseMirrorNode }) {
  return {
    preview: options.preview,
    decorations: _buildDecorations(options),
  };
}

function _applyTransaction(options: {
  tr: Transaction;
  previous: LayoutStylesState;
}): LayoutStylesState {
  const { tr, previous } = options;
  const meta: LayoutStylesMeta | undefined = tr.getMeta(pluginKey);
  return meta || tr.docChanged
    ? _buildState({ doc: tr.doc, preview: meta?.preview ?? [] })
    : previous;
}

function _applyChanges(options: {
  tr: Transaction;
  changes: readonly LayoutChange[];
}): Transaction {
  const { tr, changes } = options;
  changes.forEach((change) => {
    setBlockAttributes(tr, change);
  });
  return tr;
}

function _commit(
  view: EditorView,
  options: Readonly<{ changes: readonly LayoutChange[]; burst?: string }>,
): void {
  const { changes, burst } = options;
  const tr = _applyChanges({ tr: view.state.tr, changes }).setMeta(pluginKey, {
    preview: [],
  });
  view.dispatch(
    burst === undefined
      ? closeHistory(tr)
      : joinUndoBurst({ view, tr, name: burst }),
  );
}

/**
 * Draws the sizes a page stores: column widths, heights, and extra space. A
 * resize drag calls `preview` on every pointer move, which only changes how
 * the page looks, and `commit` once at the end, so the whole drag is one undo
 * step.
 */
export const LayoutStyles = {
  /** The editor extension that has to be installed for the rest to work. */
  extension: Extension.create({
    name: "layoutStyles",
    addProseMirrorPlugins: () => {
      return [
        new Plugin<LayoutStylesState>({
          key: pluginKey,
          state: {
            init: (_config, state: EditorState) => {
              return _buildState({ doc: state.doc, preview: [] });
            },
            apply: (tr, previous) => {
              return _applyTransaction({ tr, previous });
            },
          },
          props: {
            decorations: (state) => {
              return pluginKey.getState(state)?.decorations;
            },
          },
        }),
      ];
    },
  }),

  /** Shows changes without making them. An empty list goes back. */
  preview: (view: EditorView, changes: readonly LayoutChange[]): void => {
    view.dispatch(
      view.state.tr
        .setMeta(pluginKey, { preview: changes })
        .setMeta("addToHistory", false),
    );
  },

  /**
   * Makes changes as one undo step. Changes that name the same `burst` in
   * quick succession, as when an arrow key is held down, share a step.
   */
  commit: _commit,
};
