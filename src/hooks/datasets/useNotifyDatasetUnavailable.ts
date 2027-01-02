import { useLingui } from "@lingui/react/macro";
import { notifyError } from "@/utils/notifications/notify";

/**
 * Returns a function that says a dataset is no longer available. Call it when
 * a delete resolves with `wasDeleted: false`. The dataset could not be read,
 * which looks the same after a deletion and after a loss of access, so the
 * message claims neither.
 */
export function useNotifyDatasetUnavailable(): () => void {
  const { t } = useLingui();
  return () => {
    notifyError({
      title: t`This dataset is no longer available`,
      message: t`It may have been deleted, or you may no longer have access to it. If you still need it, ask a workspace admin.`,
    });
  };
}
