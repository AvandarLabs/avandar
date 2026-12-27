import { commitFocusedBoxTitle } from "@/views/DataPageView/editor/nodeViews/createBoxNodeView/createBoxNodeView";
import { trackPointer } from "@/views/DataPageView/editor/interactions/trackPointer";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";
import type { EditorView } from "@tiptap/pm/view";

/** Where a pointer is during a resize. */
type DragPoint = {
  clientX: number;

  /** Whether Alt is held, which turns stops off. */
  isAltPressed: boolean;

  /** How far the pointer has moved since the press. */
  delta: { x: number; y: number };
};

type StartLayoutDragOptions = {
  view: EditorView;
  event: PointerEvent;
  cursor: string;

  /** What the page would change for a pointer position. */
  getChanges: (point: DragPoint) => readonly LayoutChange[];

  /** Runs once the pointer is released, whether or not anything changed. */
  onEnd?: () => void;
};

/**
 * Resizes something on the page with the pointer. The page shows the change as
 * the pointer moves and saves it on release as one undo step. Escape puts it
 * back. Every resize handle uses it.
 */
export function startLayoutDrag(
  options: Readonly<StartLayoutDragOptions>,
): void {
  const { view, event, cursor, getChanges, onEnd } = options;
  if (view.isDestroyed || !view.editable) {
    return;
  }
  commitFocusedBoxTitle(view);
  const startDoc = view.state.doc;
  const isStale = () => {
    return view.isDestroyed || !view.editable || view.state.doc !== startDoc;
  };
  let changes: readonly LayoutChange[] = [];
  event.preventDefault();
  const cancel = trackPointer({
    event,
    cursor,
    onMove: ({ clientX, clientY, altKey }) => {
      if (isStale()) {
        cancel();
        return;
      }
      changes = getChanges({
        clientX,
        isAltPressed: altKey,
        delta: { x: clientX - event.clientX, y: clientY - event.clientY },
      });
      LayoutStyles.preview(view, changes);
    },
    onEnd: ({ isCanceled }) => {
      onEnd?.();
      if (view.isDestroyed) {
        return;
      }
      if (isCanceled || isStale() || changes.length === 0) {
        LayoutStyles.preview(view, []);
        return;
      }
      LayoutStyles.commit(view, { changes });
      // So that the undo keys work right after letting go.
      view.focus();
    },
  });
}
