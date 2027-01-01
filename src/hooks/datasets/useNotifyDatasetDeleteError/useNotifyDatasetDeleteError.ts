import { useLingui } from "@lingui/react/macro";
import { DatasetDeleteError } from "@/clients/datasets/DatasetClient/DatasetDeleteError";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";

/**
 * Returns an `onError` handler for a dataset delete mutation, such as the one
 * behind a Delete Dataset menu item. A `DatasetDeleteError` becomes a
 * translated notification chosen by its `reason`.
 *
 * Any other error is logged, and the message says that the outcome is unknown:
 * a delete removes the files before the row, so it can fail halfway. Pass this
 * as `onError`, because a mutation without one shows the error's raw message in
 * development builds.
 */
export function useNotifyDatasetDeleteError(): (error: Error) => void {
  const { t } = useLingui();

  return (error) => {
    if (error instanceof DatasetDeleteError) {
      notifyError({
        title: t`Dataset not deleted`,
        message:
          error.reason === "not_allowed"
            ? t`You don't have permission to delete this dataset, or it has already been deleted.`
            : t`The dataset could not be fully deleted. Its data may already be gone. Check it in Data Sources and delete it again.`,
      });
      return;
    }
    Logger.error(error, { devMsg: "Deleting a dataset failed" });
    notifyError({
      title: t`We could not confirm that the dataset was deleted`,
      message: t`Its data may already be gone. Check it in Data Sources, and delete it again if it is still there.`,
    });
  };
}
