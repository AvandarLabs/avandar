import { useLingui } from "@lingui/react/macro";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import type { OpenFindLocationsModalOptions } from "@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal";

/**
 * Gets what opens Find locations, from the dataset actions menu or the
 * Locations section. It loads the window only then, so the pages and their map
 * stay out of the dataset page's first download, and tells the person when
 * that fails.
 */
export function useOpenFindLocations(): (
  options: OpenFindLocationsModalOptions,
) => Promise<void> {
  const { t } = useLingui();
  return async (options) => {
    try {
      const { openFindLocationsModal } =
        await import("@/views/DataManagerApp/FindLocationsModal/openFindLocationsModal");
      openFindLocationsModal(options);
    } catch (error) {
      Logger.error("Could not open Find locations", { error });
      notifyError({
        title: t`Find locations could not open`,
        message: t`Check your internet connection, then try again. If it keeps failing, reload the page.`,
      });
    }
  };
}
