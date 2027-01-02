import { Portal, VisuallyHidden } from "@mantine/core";
import { useSyncExternalStore } from "react";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { DragLabel } from "@/views/DataPageView/page/PageOverlays/DragLabel/DragLabel";
import css from "@/views/DataPageView/page/PageOverlays/PageOverlays.module.css";
import type { ReactNode } from "react";

/**
 * What is drawn over the page while blocks are arranged. A block being dragged
 * fades, and a line or a frame shows where it would land. A gap being dragged
 * says how wide the columns beside it are. Changes made without a mouse are
 * said by screen readers.
 */
export function PageOverlays(): ReactNode {
  const { interactions } = useDataPageEditorSession();
  const { drag, resize, announcement } = useSyncExternalStore(
    interactions.subscribe,
    interactions.getSnapshot,
  );
  return (
    <>
      <VisuallyHidden role="status">
        <span key={announcement.id}>{announcement.text}</span>
      </VisuallyHidden>
      <Portal>
        {drag ? (
          <div className={css.pageOverlaysSource} style={drag.source} />
        ) : null}
        {drag?.line ? (
          <div
            data-drop-line=""
            className={
              drag.isOnCanvas ? css.pageOverlaysPlace : css.pageOverlaysLine
            }
            style={drag.line}
          />
        ) : null}
        {drag ? <DragLabel drag={drag} /> : null}
        {resize?.guide ? (
          <div className={css.pageOverlaysLine} style={resize.guide} />
        ) : null}
        {resize ? (
          <div
            data-size-badge=""
            className={css.pageOverlaysBadge}
            style={{ left: resize.badge.left, top: resize.badge.top }}
          >
            {resize.badge.text}
          </div>
        ) : null}
      </Portal>
    </>
  );
}
