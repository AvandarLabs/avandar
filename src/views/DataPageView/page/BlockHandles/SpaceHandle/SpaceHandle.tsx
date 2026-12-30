import { useState } from "react";
import { startLayoutDrag } from "@/views/DataPageView/editor/interactions/startLayoutDrag";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import css from "@/views/DataPageView/page/BlockHandles/SpaceHandle/SpaceHandle.module.css";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { HandledBlock } from "@/views/DataPageView/page/BlockHandles/measureHandledBlock";
import type { PointerEvent, ReactNode } from "react";

type Props = { block: HandledBlock };

/**
 * The small bar above a block across the page. Dragging it down adds space
 * there, and dragging it up takes that space away again.
 */
export function SpaceHandle({ block }: Props): ReactNode {
  const { editor, interactions } = useDataPageEditorSession();
  const [isDragging, setIsDragging] = useState(false);
  const { view, state } = editor;
  const { position, top } = block;
  const spaceAbove = BlockSizes.getSpaceAbove(state.doc, position);
  if (spaceAbove === undefined) {
    return null;
  }
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) {
      return;
    }
    interactions.closeMenu();
    setIsDragging(true);
    startLayoutDrag({
      view,
      event: event.nativeEvent,
      cursor: "row-resize",
      getChanges: ({ delta }) => {
        return BlockSizes.getSpaceChanges(state.doc, {
          position,
          spaceAbove: spaceAbove + delta.y,
        });
      },
      onEnd: () => {
        setIsDragging(false);
      },
    });
  };
  return (
    <div
      aria-hidden
      data-space-handle=""
      data-dragging={isDragging || undefined}
      className={css.spaceHandle}
      style={{ top }}
      onPointerDown={onPointerDown}
    />
  );
}
