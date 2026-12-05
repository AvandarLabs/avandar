import { useLingui } from "@lingui/react/macro";
import { Button, Select, Stack, Switch } from "@mantine/core";
import { BufferDistanceFields } from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/BufferDistanceFields";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { BufferLabelColumnOption } from "@/views/GisApp/shell/MapToolCluster/BufferMapTool/BufferMapTool.types";
import type { ReactNode } from "react";

type Props = {
  distance: number;
  distanceUnit: MapLayer.BufferDistanceUnit;
  dissolve: boolean;
  labelColumn: QueryColumn.Id | undefined;
  labelColumnOptions: readonly BufferLabelColumnOption[];
  onDistanceChange: (distance: number) => void;
  onDistanceUnitChange: (distanceUnit: MapLayer.BufferDistanceUnit) => void;
  onDissolveChange: (dissolve: boolean) => void;
  onLabelColumnChange: (labelColumn: QueryColumn.Id | undefined) => void;
  onConfirm: () => void;
};

/**
 * Distance, unit, dissolve, ring label, and confirm controls for inserting a
 * buffer layer. Rendered by `BufferMapToolPopover`.
 */
export function BufferMapToolForm({
  dissolve,
  labelColumn,
  labelColumnOptions,
  onDissolveChange,
  onLabelColumnChange,
  onConfirm,
  ...distanceFieldsProps
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Stack gap="xs">
      <BufferDistanceFields {...distanceFieldsProps} />
      <Switch
        label={t`Dissolve`}
        checked={dissolve}
        onChange={(event) => {
          onDissolveChange(event.currentTarget.checked);
        }}
      />
      {labelColumnOptions.length > 0 ? (
        <Select<QueryColumn.Id>
          label={t`Label each ring with`}
          // Kept inside the popover: an option in a portal counts as a press
          // outside it and would close the popover mid-pick.
          comboboxProps={{ withinPortal: false }}
          placeholder={t`No label`}
          clearable
          disabled={dissolve}
          data={[...labelColumnOptions]}
          value={labelColumn ?? null}
          onChange={(value) => {
            onLabelColumnChange(value ?? undefined);
          }}
        />
      ) : null}
      <Button size="compact-sm" onClick={onConfirm}>
        {t`Confirm`}
      </Button>
    </Stack>
  );
}
