import { useMediaQuery } from "@mantine/hooks";
import { useLocation, useMatchRoute } from "@tanstack/react-router";
import { useState } from "react";

/** The task views that hide the list by default. */
const TASK_ROUTES = [
  "/$workspaceSlug/data-manager/dictionaries/new",
  "/$workspaceSlug/data-manager/$datasetId/apply-dictionaries",
  "/$workspaceSlug/data-manager/crosswalks/new",
  "/$workspaceSlug/data-manager/crosswalks/$crosswalkId",
] as const;

type UseListPaneToggleResult = {
  isTaskView: boolean;
  isToggleOffered: boolean;
  isListShown: boolean;
  onToggleList: () => void;
};

/**
 * Whether the Data Sources list shows beside the current view. A task view
 * (creating a dictionary, applying dictionaries, mapping a crosswalk) hides
 * it by default to free width for its tables, and Show list brings it back
 * until the pathname changes, including on coming back to the same route
 * later.
 * Every other view always shows it. On a phone the list and the view never
 * share the row, so the toggle is not offered. Used by `DataManagerApp` and
 * its toolbar.
 */
export function useListPaneToggle(): UseListPaneToggleResult {
  const matchRoute = useMatchRoute();
  const pathname = useLocation({
    select: (location) => {
      return location.pathname;
    },
  });
  // `undefined` before the first measure, which counts as not a phone.
  const isPhone = useMediaQuery("(width < 48em)") === true;
  const [isShown, setIsShown] = useState(false);
  const [shownPathname, setShownPathname] = useState(pathname);
  if (shownPathname !== pathname) {
    // The choice belongs to one visit of a pathname, so any change resets it.
    setShownPathname(pathname);
    setIsShown(false);
  }
  const isTaskView = TASK_ROUTES.some((to) => {
    return Boolean(matchRoute({ to }));
  });
  return {
    isTaskView,
    isToggleOffered: isTaskView && !isPhone,
    isListShown: !isTaskView || isShown,
    onToggleList: () => {
      setIsShown((current) => {
        return !current;
      });
    },
  };
}
