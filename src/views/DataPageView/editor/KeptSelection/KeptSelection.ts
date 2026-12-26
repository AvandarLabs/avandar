import { Extension } from "@tiptap/core";
import {
  AllSelection,
  Plugin,
  Selection,
  TextSelection,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/**
 * Marks the selected words while the focus is elsewhere, because browsers stop
 * showing a selection then. The page's styles show the mark only while someone
 * uses the text toolbar, for example to type a link for those words.
 */
export const KeptSelection = Extension.create({
  name: "keptSelection",
  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        props: {
          decorations: ({ doc, selection }) => {
            if (editor.isFocused || selection.empty) {
              return null;
            }
            let { from, to } = selection;
            if (selection instanceof AllSelection) {
              from = Selection.atStart(doc).from;
              to = Selection.atEnd(doc).to;
              if (
                from >= to ||
                !doc.resolve(from).parent.isTextblock ||
                !doc.resolve(to).parent.isTextblock
              ) {
                return null;
              }
            } else if (!(selection instanceof TextSelection)) {
              return null;
            }
            return DecorationSet.create(doc, [
              Decoration.inline(from, to, { "data-kept-selection": "" }),
            ]);
          },
        },
      }),
    ];
  },
});
