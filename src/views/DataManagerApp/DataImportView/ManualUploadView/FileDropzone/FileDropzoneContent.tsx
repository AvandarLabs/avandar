import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { Dropzone } from "@mantine/dropzone";
import { IconFileImport, IconFileX, IconUpload } from "@tabler/icons-react";
import css from "@/views/DataManagerApp/DataImportView/ManualUploadView/FileDropzone/FileDropzone.module.css";
import type { ReactNode } from "react";

const ICON_SIZE = 28;

/** State-dependent icons and prompt text displayed inside FileDropzone. */
export function FileDropzoneContent(): ReactNode {
  return (
    <Stack align="center" gap="xs">
      <Dropzone.Accept>
        <IconUpload
          size={ICON_SIZE}
          stroke={1.4}
          aria-hidden
          className={css.fileDropzoneIconAccept}
        />
      </Dropzone.Accept>
      <Dropzone.Reject>
        <IconFileX
          size={ICON_SIZE}
          stroke={1.4}
          aria-hidden
          className={css.fileDropzoneIconReject}
        />
      </Dropzone.Reject>
      <Dropzone.Idle>
        <IconFileImport
          size={ICON_SIZE}
          stroke={1.4}
          aria-hidden
          className={css.fileDropzoneIconIdle}
        />
      </Dropzone.Idle>

      <Stack align="center" gap={2}>
        <Text size="sm" fw={500}>
          <Trans>Drop a file here, or click to browse</Trans>
        </Text>
        <Text size="xs" c="dimmed">
          <Trans>CSV, Excel, or PDF. One file at a time.</Trans>
        </Text>
      </Stack>
    </Stack>
  );
}
