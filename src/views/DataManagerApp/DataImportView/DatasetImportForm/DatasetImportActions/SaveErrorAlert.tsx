import { Callout } from "@avandar/ui";
import { IconAlertCircle } from "@tabler/icons-react";
import { UntranslatedDetail } from "@/components/UntranslatedDetail/UntranslatedDetail";
import { getMessageFromError } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/getMessageFromError/getMessageFromError";
import type { DatasetImportCopy } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useDatasetImportCopy";
import type { ReactNode } from "react";

type Props = {
  copy: DatasetImportCopy;
  saveError: Error | undefined;
};

/**
 * Inline alert for the last dataset save failure, shown above the save
 * controls. Renders nothing when no failure is active.
 *
 * Rendered by `DatasetImportActions` so a failed save stays visible on the
 * sticky bar after the toast is dismissed.
 */
export function SaveErrorAlert({
  copy,
  saveError,
}: Readonly<Props>): ReactNode {
  if (saveError === undefined) {
    return null;
  }
  const detail = getMessageFromError(saveError);
  return (
    <Callout.Error
      role="alert"
      icon={<IconAlertCircle size={18} aria-hidden />}
      title={copy.saveErrorTitle}
      titleOrder={4}
      titleSize="sm"
      message={copy.saveErrorMessage}
      messageSize="sm"
    >
      {detail === undefined ? null : <UntranslatedDetail detail={detail} />}
    </Callout.Error>
  );
}
