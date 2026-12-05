import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { FileDropzone } from "@/views/DataManagerApp/DataImportView/ManualUploadView/FileDropzone/FileDropzone";
import { FileUrlField } from "@/views/DataManagerApp/DataImportView/ManualUploadView/FileUrlField/FileUrlField";
import type { useFileUrlImport } from "@/views/DataManagerApp/DataImportView/ManualUploadView/useFileUrlImport/useFileUrlImport";
import type { ReactNode } from "react";

type Props = {
  fileUrl: ReturnType<typeof useFileUrlImport>;
  isAcquiring: boolean;
  onFileSubmit: (file: File) => void;
};

/** Dropzone, pasted-link input, and privacy note before a file is chosen. */
export function ManualUploadDropAndUrl({
  fileUrl,
  isAcquiring,
  onFileSubmit,
}: Props): ReactNode {
  return (
    <Stack gap="sm">
      <FileDropzone isLoading={isAcquiring} onSelect={onFileSubmit} />
      <FileUrlField
        url={fileUrl.url}
        errorMessage={fileUrl.errorMessage}
        isBusy={isAcquiring}
        status={fileUrl.status}
        fieldRef={fileUrl.fieldRef}
        onUrlChange={fileUrl.setUrl}
        onSubmit={fileUrl.submitUrl}
      />
      <Text size="xs" c="dimmed">
        <Trans>
          A file you drop stays on this device until you save. A link is
          downloaded by Avandar first, then read here the same way.
        </Trans>
      </Text>
    </Stack>
  );
}
