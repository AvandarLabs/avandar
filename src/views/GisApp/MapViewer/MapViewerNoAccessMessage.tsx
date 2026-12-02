import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import css from "@/views/GisApp/MapViewer/MapViewer.module.css";
import type { ReactNode } from "react";

/** Shown inside the read-only map viewer when the user cannot open the map. */
export function MapViewerNoAccessMessage(): ReactNode {
  return (
    <Stack align="center" gap={4} className={css.mapViewerStateMessage}>
      <IconLock size={24} aria-hidden />
      <Text fw={600} size="sm" ta="center">
        <Trans>You don't have access to this map</Trans>
      </Text>
      <Text size="xs" c="dimmed" ta="center">
        <Trans>
          Ask the map's owner to share the map and its data with you.
        </Trans>
      </Text>
    </Stack>
  );
}
