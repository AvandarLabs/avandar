import { useEffect, useRef } from "react";

/**
 * Keeps `document.title` synchronized with the active dashboard's title and
 * restores the previous tab title when leaving the dashboard or when the
 * title becomes unavailable.
 *
 * Use in `DashboardEditorView` and `DashboardViewerView`.
 */
export function useDashboardDocumentTitle(title: string | undefined): void {
  const previousTitleRef = useRef<string | undefined>(undefined);

  useEffect(
    function syncDocumentTitle() {
      const trimmed = title?.trim();
      if (!trimmed) {
        if (previousTitleRef.current !== undefined) {
          document.title = previousTitleRef.current;
          previousTitleRef.current = undefined;
        }
        return;
      }
      if (previousTitleRef.current === undefined) {
        previousTitleRef.current = document.title;
      }
      document.title = trimmed;
    },
    [title],
  );

  useEffect(function restorePreviousTitleOnUnmount() {
    return () => {
      if (previousTitleRef.current !== undefined) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = undefined;
      }
    };
  }, []);
}
