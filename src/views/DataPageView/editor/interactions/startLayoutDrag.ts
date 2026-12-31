import { trackPointer } from "@/views/DataPageView/editor/interactions/trackPointer";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles/LayoutStyles";
import { BoxNodeView } from "@/views/DataPageView/editor/nodeViews/BoxNodeView/BoxNodeView";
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

  /**
   * Runs once the gesture is over, whether or not anything changed. It is
   * abandoned when it was cancelled, or the page changed or stopped being
   * editable under it.
   */
  onEnd?: (options: { isAbandoned: boolean }) => void;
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
  BoxNodeView.commitFocusedTitle(view);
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
    onEnd: (isCanceled) => {
      const isAbandoned = isCanceled || isStale();
      onEnd?.({ isAbandoned });
      if (view.isDestroyed) {
        return;
      }
      if (isAbandoned || changes.length === 0) {
        LayoutStyles.preview(view, []);
        return;
      }
      LayoutStyles.commit(view, { changes });
      // So that the undo keys work right after letting go.
      view.focus();
    },
  });
}
