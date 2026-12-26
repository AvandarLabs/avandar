import { useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { IconZoomIn } from "@tabler/icons-react";
import css from "@/views/GisApp/panels/FeatureInspector/ClusterFeatureTable/ClusterFeatureTable.module.css";
import type { ReactNode } from "react";

type Props = {
  pointCount: number;
  hasZoomError: boolean;
  onZoomToCluster: () => void;
};

/** Feature count summary, zoom button, and zoom error feedback. */
export function ClusterFeatureTableToolbar(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <Group className={css.clusterFeatureTableToolbar} justify="space-between">
        <Text size="sm" c="dimmed">
          {t`${props.pointCount} features`}
        </Text>
        <Button
          variant="subtle"
          size="xs"
          leftSection={<IconZoomIn size={14} />}
          onClick={props.onZoomToCluster}
        >
          {t`Zoom to cluster`}
        </Button>
      </Group>
      {props.hasZoomError ? (
        <Text c="red" size="xs" px="sm" pb="xs">
          {t`Could not zoom to this cluster.`}
        </Text>
      ) : null}
    </>
  );
}
