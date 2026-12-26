import { Extension } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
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
            const { from, to, empty } = selection;
            return editor.isFocused ||
              empty ||
              !(selection instanceof TextSelection)
              ? null
              : DecorationSet.create(doc, [
                  Decoration.inline(from, to, { "data-kept-selection": "" }),
                ]);
          },
        },
      }),
    ];
  },
});
