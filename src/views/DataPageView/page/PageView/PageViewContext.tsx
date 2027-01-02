import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDataPageEditorSession } from "../DataPageEditorSession";
import { isPhone } from "./isPhone";
import { getPagePlace, getViewScroller } from "./pagePlace";
import type { PagePlace } from "./pagePlace";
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
  phone: boolean;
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
 * Keeps PageViewSwitch and PageViewArea in sync without redrawing editor
 * gadgets.
 */
export function PageViewProvider({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  const { editor } = useDataPageEditorSession();
  const [phone] = useState(isPhone);
  const [view, changeView] = useState<PageView>(phone ? "reader" : "edit");
  const area = useRef<HTMLDivElement>(null);
  const place = useRef<PagePlace>(undefined);
  const selectedBlock = useRef<string>(undefined);
  const setView = useCallback(
    (nextView: PageView, options?: { showBlockId?: string }) => {
      if (phone || nextView === view) {
        return;
      }
      const scroller = getViewScroller(area.current, view === "phone");
      // Keep the header and preview line in sight when the page is at its
      // start.
      place.current =
        scroller && scroller.scrollTop > 0 ? getPagePlace(scroller) : undefined;
      selectedBlock.current = options?.showBlockId;
      if (view === "edit") {
        editor.commands.blur();
      }
      changeView(nextView);
    },
    [editor, phone, view],
  );
  const value = useMemo(() => {
    return {
      view,
      isReadingOnly: view !== "edit",
      setView,
      phone,
      area,
      place,
      selectedBlock,
    };
  }, [view, setView, phone]);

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
 * Coordinates view switching and scroll between the page toolbar and preview.
 */
export function usePageViewArea(): Context {
  const value = useContext(PageViewContext);
  if (!value) {
    throw new Error("PageViewArea requires PageViewProvider");
  }
  return value;
}
