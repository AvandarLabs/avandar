import { lazy, Suspense, useLayoutEffect } from "react";
import { useDataPageEditorSession } from "../DataPageEditorSession";
import { getViewScroller, showPagePlace } from "./pagePlace";
import classes from "./PageView.module.css";
import { usePageViewArea } from "./PageViewContext";
import { selectBlockById } from "./selectBlockById";
import type { ReactNode } from "react";

const PageReaderView = lazy(async () => {
  const module = await import("./PageReaderView");
  return { default: module.PageReaderView };
});

/** Switches the visible page while keeping the editor and its state mounted. */
export function PageViewArea({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  const { view, area, place, selectedBlock } = usePageViewArea();
  const { editor } = useDataPageEditorSession();
  useLayoutEffect(
    function restoreEditorPlace() {
      if (view !== "edit") {
        return;
      }
      if (selectedBlock.current) {
        selectBlockById(editor, selectedBlock.current);
        selectedBlock.current = undefined;
        return;
      }

      const scroller = getViewScroller(area.current, false);
      if (scroller) {
        showPagePlace(scroller, place.current);
      }
    },
    [view, area, editor, place, selectedBlock],
  );

  return (
    <div ref={area} className={classes.area}>
      <div className={classes.editArea} hidden={view !== "edit"}>
        {children}
      </div>
      {view === "edit" ? null : (
        <Suspense fallback={null}>
          <PageReaderView view={view} />
        </Suspense>
      )}
    </div>
  );
}
