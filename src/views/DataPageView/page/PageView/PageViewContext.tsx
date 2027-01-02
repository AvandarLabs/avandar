import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDataPageEditorSession } from "../DataPageEditorSession";
import { PagePlace } from "./PagePlace/PagePlace";
import type { ReactNode, RefObject } from "react";

/** Available views in the data page editor. */
export type PageView = "edit" | "reader" | "phone";

/** View state and controls exposed to the page toolbar. */
export type PageViewState = {
  view: PageView;
  isReadingOnly: boolean;
  setView: (view: PageView, options?: { showBlockId?: string }) => void;
};

type Context = PageViewState & {
  area: RefObject<HTMLDivElement | null>;
  place: RefObject<PagePlace | undefined>;
  selectedBlock: RefObject<string | undefined>;
};

const PageViewContext = createContext<Context | undefined>(undefined);

const DEFAULT_VIEW: PageViewState = {
  view: "edit",
  isReadingOnly: false,
  setView: () => {},
};

/**
 * Supplies view and scroll state to PageViewArea, PageReaderView and
 * PageViewSwitch. DataPageEditor mounts it so PageSetupButton and
 * UndoRedoButtons can follow the selected view.
 */
export function PageViewProvider({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  const { editor } = useDataPageEditorSession();
  const [view, changeView] = useState<PageView>("edit");
  const area = useRef<HTMLDivElement>(null);
  const place = useRef<PagePlace>(undefined);
  const selectedBlock = useRef<string>(undefined);
  const setView = useCallback(
    (nextView: PageView, options?: { showBlockId?: string }) => {
      if (nextView === view) {
        return;
      }
      const scroller = PagePlace.getScrollerFromArea(
        area.current ?? undefined,
        view === "phone",
      );
      // Keep the header and preview line in sight when the page is at its
      // start.
      place.current =
        scroller && scroller.scrollTop > 0
          ? PagePlace.fromScroller(scroller)
          : undefined;
      selectedBlock.current = options?.showBlockId;
      if (view === "edit") {
        editor.commands.blur();
      }
      changeView(nextView);
    },
    [editor, view],
  );
  const value = useMemo(() => {
    return {
      view,
      isReadingOnly: view !== "edit",
      setView,
      area,
      place,
      selectedBlock,
    };
  }, [view, setView]);

  return (
    <PageViewContext.Provider value={value}>
      {children}
    </PageViewContext.Provider>
  );
}

/** The current view for page controls inside an open editor. */
export function usePageView(): PageViewState {
  return useContext(PageViewContext) ?? DEFAULT_VIEW;
}

/**
 * Gives PageViewArea, PageReaderView and PageViewSwitch the selected view,
 * scroll position and view-switch controls.
 */
export function usePageViewArea(): Context {
  const value = useContext(PageViewContext);
  if (!value) {
    throw new Error("PageViewArea requires PageViewProvider");
  }
  return value;
}
