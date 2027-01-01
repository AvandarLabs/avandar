import { Extension } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

function _selectedPicture({
  selection,
}: EditorState): { position: number; isInItem: boolean } | undefined {
  if (!(selection instanceof NodeSelection)) {
    return undefined;
  }
  const { node, from } = selection;
  if (node.type.name === "image") {
    return { position: from, isInItem: false };
  }
  if (
    node.type.name === "canvasItem" &&
    node.childCount === 1 &&
    node.firstChild?.type.name === "image"
  ) {
    return { position: from + 1, isInItem: true };
  }
  return undefined;
}

function _focusControl({
  view,
  position,
}: {
  view: EditorView;
  position: number;
}): boolean {
  const element = view.nodeDOM(position);
  const control =
    element instanceof HTMLElement
      ? element.querySelector<HTMLElement>(
          "button:not(:disabled), input:not([type=hidden]):not([hidden]), textarea",
        )
      : null;
  control?.focus();
  return control !== null;
}

/** Lets the keyboard into the controls of a selected picture. */
export const PictureKeys = Extension.create({
  name: "pictureKeys",
  priority: 1020,
  addKeyboardShortcuts() {
    const { editor } = this;
    return {
      Tab: () => {
        const picture = _selectedPicture(editor.state);
        return (
          picture?.isInItem === false &&
          _focusControl({ view: editor.view, position: picture.position })
        );
      },
      Enter: () => {
        const picture = _selectedPicture(editor.state);
        return (
          picture?.isInItem === true &&
          _focusControl({ view: editor.view, position: picture.position })
        );
      },
    };
  },
});
