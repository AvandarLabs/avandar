import { t as translate } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { DatasetDeleteError } from "@/clients/datasets/DatasetClient/DatasetDeleteError";
import { isRefusedWebSaveError } from "@/utils/isRefusedWebSaveError/isRefusedWebSaveError";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";

/**
 * Returns why the web server refused a delete and what to do next. The files
 * are removed before the row, so each message says that they may be gone.
 */
function _deleteRefusalMessage(reason: string): string {
  switch (reason) {
    case "forbidden":
      return translate`You do not have permission to delete it. Ask a workspace admin for access. Its data files may already be gone.`;
    case "unavailable":
    case "deleted":
      return translate`It may already have been deleted, or your access may have changed. Reload the page to check. Its data files may already be gone.`;
    case "changed":
      return translate`Someone else changed it after you opened it. Reload the page, then delete it again. Its data files may already be gone.`;
    default:
      return translate`Reload the page, then try again. Its data files may already be gone.`;
  }
}

/**
 * Returns an `onError` handler for a dataset delete mutation, such as the one
 * behind a Delete Dataset menu item. A `DatasetDeleteError` becomes a
 * translated notification chosen by its `reason`, and so does a delete that the
 * web server refused.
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
    if (isRefusedWebSaveError(error)) {
      notifyError({
        title: t`Dataset not deleted`,
        message: _deleteRefusalMessage(error.reason),
      });
      return;
    }
    notifyError({
      title: t`We could not confirm that the dataset was deleted`,
      message: t`Its data may already be gone. Check it in Data Sources, and delete it again if it is still there.`,
    });
  };
}
