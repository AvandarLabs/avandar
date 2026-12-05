import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { Dropzone } from "@mantine/dropzone";
import { IconFileSpreadsheet, IconUpload, IconX } from "@tabler/icons-react";
import classes from "@/components/AppDropzone/AppDropzone.module.css";
import type { ReactNode } from "react";

const ICON_SIZE = 96;

/** Centered overlay card rendered inside the full-screen file dropzone. */
export function AppDropzoneCard(): ReactNode {
  return (
    <div className={classes.card}>
      <div className={classes.iconWrapper}>
        <Dropzone.Accept>
          <IconUpload
            size={ICON_SIZE}
            color="var(--mantine-color-blue-6)"
            stroke={1.5}
          />
        </Dropzone.Accept>
        <Dropzone.Reject>
          <IconX
            size={ICON_SIZE}
            color="var(--mantine-color-red-6)"
            stroke={1.5}
          />
        </Dropzone.Reject>
        <Dropzone.Idle>
          <IconFileSpreadsheet
            size={ICON_SIZE}
            color="var(--mantine-color-blue-6)"
            stroke={1.5}
          />
        </Dropzone.Idle>
      </div>
      <Stack align="center" gap="xs">
        <Text size="xl" fw={600}>
          <Trans>Drop to import</Trans>
        </Text>
        <Text size="sm" c="dimmed">
          <Trans>CSV or Excel file</Trans>
        </Text>
      </Stack>
    </div>
  );
}
