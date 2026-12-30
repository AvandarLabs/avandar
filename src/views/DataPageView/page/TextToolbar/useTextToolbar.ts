import { useEditorState } from "@tiptap/react";
import { useEffect, useState } from "react";
import { useTextSelection } from "@/views/DataPageView/page/TextToolbar/useTextSelection";
import type { TextToolbarTarget } from "@/views/DataPageView/page/TextToolbar/useTextSelection";
import type { Editor } from "@tiptap/react";

/** What someone has closed or opened for one selection. It ends with it. */
type Choice = { key: string; view: "closed" | "linkField" };

/** The open text toolbar, and the ways to change what it shows. */
export type OpenTextToolbar = {
  target: TextToolbarTarget;
  isLinkFieldOpen: boolean;
  onOpenLinkField: () => void;

  /** Closes it until something else is selected. */
  onClose: () => void;

  /** Goes back from the link field to the buttons. */
  onReset: () => void;
};

function _createOpenToolbar(options: {
  target: TextToolbarTarget;
  key: string;
  view: Choice["view"] | undefined;
  setChoice: (choice: Choice | undefined) => void;
}): OpenTextToolbar | undefined {
  const { target, key, view, setChoice } = options;
  if (view === "closed") {
    return undefined;
  }
  return {
    target,
    isLinkFieldOpen: view === "linkField",
    onOpenLinkField: () => {
      setChoice({ key, view: "linkField" });
    },
    onClose: () => {
      setChoice({ key, view: "closed" });
    },
    onReset: () => {
      setChoice(undefined);
    },
  };
}

/**
 * What the text toolbar shows now, or undefined while it is closed. It is open
 * while the page or the toolbar itself has the focus.
 */
export function useTextToolbar(
  options: Readonly<{ editor: Editor; hasFocus: boolean }>,
): {
  toolbar: OpenTextToolbar | undefined;
  onOpenLinkField: (() => void) | undefined;
} {
  const { editor, hasFocus } = options;
  const [choice, setChoice] = useState<Choice>();
  useEffect(
    function resetChoiceOnSelectionUpdate() {
      const onSelectionUpdate = () => {
        setChoice(undefined);
      };
      editor.on("selectionUpdate", onSelectionUpdate);
      return () => {
        editor.off("selectionUpdate", onSelectionUpdate);
      };
    },
    [editor],
  );
  const target = useTextSelection(editor);
  const isPageFocused = useEditorState({
    editor,
    selector: () => {
      return editor.isFocused;
    },
  });
  const key = target ? `${target.type}:${target.from}:${target.to}` : undefined;
  const onOpenLinkField =
    key && isPageFocused
      ? () => {
          setChoice({ key, view: "linkField" });
        }
      : undefined;
  if (!target || !key || !(isPageFocused || hasFocus)) {
    return { toolbar: undefined, onOpenLinkField };
  }
  const view = choice?.key === key ? choice.view : undefined;
  return {
    onOpenLinkField,
    toolbar: _createOpenToolbar({ target, key, view, setChoice }),
  };
}
