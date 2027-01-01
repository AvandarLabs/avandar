import { closeHistory } from "@tiptap/pm/history";
import { useState } from "react";
import { removeDataPageBlock } from "@/views/DataPageView/editor/removeDataPageBlock";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { PictureBlockUpdates } from "@/views/DataPageView/pictures/PictureBlockUpdates/PictureBlockUpdates";
import type { ReactNodeViewProps } from "@tiptap/react";

type PictureBlockEdits = {
  opened: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onClose: () => void;
  onRemove: () => void;
  onAlt: (alt: string) => void;
  onCaption: (caption: string) => void;
};

type PictureBlockTarget = Pick<
  ReactNodeViewProps,
  "editor" | "getPos" | "node"
>;

function _removePictureBlock({
  editor,
  getPos,
}: Pick<PictureBlockTarget, "editor" | "getPos">): void {
  const pos = getPos();
  if (typeof pos === "number" && editor.isEditable) {
    const tr = closeHistory(editor.state.tr);
    removeDataPageBlock(tr, pos);
    editor.view.dispatch(tr);
  }
}

/** Tracks PictureBlockView's menu and applies the author's edits. */
export function usePictureBlockEdits({
  editor,
  getPos,
  node,
}: PictureBlockTarget): PictureBlockEdits {
  const [opened, setOpened] = useState(false);
  const { id } = node.attrs;
  const onSelect = () => {
    const pos = getPos();
    if (typeof pos === "number") {
      selectDataPageBlock(editor.view, pos);
    }
  };
  return {
    opened,
    onSelect,
    onOpen: () => {
      onSelect();
      setOpened(true);
    },
    onClose: () => {
      setOpened(false);
    },
    onRemove: () => {
      _removePictureBlock({ editor, getPos });
    },
    onAlt: (alt) => {
      const burst = opened ? "alt" : undefined;
      PictureBlockUpdates.update(editor, { id, changes: { alt }, burst });
    },
    onCaption: (caption) => {
      PictureBlockUpdates.update(editor, {
        id,
        changes: { caption },
        burst: "caption",
      });
    },
  };
}
