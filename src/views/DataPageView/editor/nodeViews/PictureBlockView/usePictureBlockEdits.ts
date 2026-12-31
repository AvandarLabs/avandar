import { closeHistory } from "@tiptap/pm/history";
import { useState } from "react";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { updatePictureBlock } from "@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock";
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
  node,
}: PictureBlockTarget): void {
  const pos = getPos();
  if (typeof pos === "number" && editor.isEditable) {
    editor.view.dispatch(
      closeHistory(editor.state.tr.delete(pos, pos + node.nodeSize)),
    );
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
      _removePictureBlock({ editor, getPos, node });
    },
    onAlt: (alt) => {
      const burst = opened ? "alt" : undefined;
      updatePictureBlock(editor, { id, changes: { alt }, burst });
    },
    onCaption: (caption) => {
      updatePictureBlock(editor, {
        id,
        changes: { caption },
        burst: "caption",
      });
    },
  };
}
