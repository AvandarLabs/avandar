import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { BufferFilterDoneButton } from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/BufferFilterDoneButton";
import { BufferFilterTargetPicker } from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/BufferFilterTargetPicker";
import { getBufferFilterTargetsFromLayers } from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/getBufferFilterTargetsFromLayers/getBufferFilterTargetsFromLayers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ReactNode } from "react";

type Props = {
  layers: readonly MapLayer.T[];
  bufferLayerId: MapLayer.Id;
  onFilter: (targetLayerId: MapLayer.Id) => void;
  onDone: () => void;
};

/**
 * The buffer tool's second step: offers to filter a point layer by the
 * buffer just added and open that layer's feature list. Rendered by
 * `BufferMapToolPopover` after a confirm. When every point layer would form
 * a dependency loop, it says so instead of showing an empty picker.
 */
export function BufferFilterStep({
  layers,
  bufferLayerId,
  onFilter,
  onDone,
}: Props): ReactNode {
  const { t } = useLingui();
  const targets = getBufferFilterTargetsFromLayers({ layers, bufferLayerId });
  const hasNoTargets =
    targets.length === 0 && layers.some(propEq("id", bufferLayerId));
  return (
    <Stack gap="xs" maw={280}>
      <Text size="sm" role="status">{t`Buffer added.`}</Text>
      {hasNoTargets ? (
        <>
          <Text size="sm" c="dimmed">
            {t`No layer can be filtered by this buffer.`}
          </Text>
          <BufferFilterDoneButton onDone={onDone} autoFocus />
        </>
      ) : (
        <BufferFilterTargetPicker
          targets={targets}
          onFilter={onFilter}
          onDone={onDone}
        />
      )}
    </Stack>
  );
}
