import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { FileUrlStatus } from "@/views/DataManagerApp/DataImportView/ManualUploadView/useFileUrlImport/useFileUrlImport";
import type { ReactNode } from "react";

type Props = {
  status: FileUrlStatus;
};

/** Download status line shown underneath the pasted-file URL input. */
export function FileUrlStatusLine({ status }: Props): ReactNode {
  if (status.fileName) {
    return (
      <Text size="sm">
        <Trans>
          Getting {status.fileName} from {status.sourceLabel}
        </Trans>
      </Text>
    );
  }
  return (
    <Text size="sm">
      <Trans>Downloading from {status.sourceLabel}</Trans>
    </Text>
  );
}
