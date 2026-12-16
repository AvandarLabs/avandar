import { useLingui } from "@lingui/react/macro";
import { Button, Group, Select } from "@mantine/core";
import { useState } from "react";
import { BufferFilterDoneButton } from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/BufferFilterDoneButton";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ReactNode } from "react";

type Props = {
  targets: readonly MapLayer.T[];
  onFilter: (targetLayerId: MapLayer.Id) => void;
  onDone: () => void;
};

/** The point layer picker and the button that filters the picked layer. */
export function BufferFilterTargetPicker({
  targets,
  onFilter,
  onDone,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [targetLayerId, setTargetLayerId] = useState<MapLayer.Id>();
  return (
    <>
      <Select<MapLayer.Id>
        label={t`Filter another layer by this buffer`}
        // Kept inside the popover: an option in a portal counts as a press
        // outside it and would close the popover mid-pick.
        comboboxProps={{ withinPortal: false }}
        // The confirm button that held focus is gone once this step shows.
        autoFocus
        placeholder={t`Pick a point layer`}
        data={targets.map((target) => {
          return { value: target.id, label: target.name };
        })}
        value={targetLayerId ?? null}
        onChange={(value) => {
          setTargetLayerId(value ?? undefined);
        }}
      />
      <Group gap="xs">
        <Button
          size="compact-sm"
          disabled={!targetLayerId}
          onClick={() => {
            if (targetLayerId) {
              onFilter(targetLayerId);
            }
          }}
        >
          {t`Filter and show list`}
        </Button>
        <BufferFilterDoneButton onDone={onDone} />
      </Group>
    </>
  );
}
