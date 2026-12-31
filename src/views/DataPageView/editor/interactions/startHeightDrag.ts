import { startLayoutDrag } from "@/views/DataPageView/editor/interactions/startLayoutDrag";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import type { EditorView } from "@tiptap/pm/view";

/** Changes the height of the block at `position` by dragging its edge. */
export function startHeightDrag(
  options: Readonly<{
    view: EditorView;
    position: number;
    event: PointerEvent;
  }>,
): void {
  const { view, position, event } = options;
  const { doc } = view.state;
  const height = BlockSizes.getHeight(doc.nodeAt(position)!);
  if (height !== undefined) {
    startLayoutDrag({
      view,
      event,
      cursor: "row-resize",
      getChanges: ({ delta }) => {
        return BlockSizes.getHeightChanges(doc, {
          position,
          height: height + delta.y,
        });
      },
    });
  }
}
