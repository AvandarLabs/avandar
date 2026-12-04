import { isNumber } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Group, NumberInput, Select } from "@mantine/core";
import { BUFFER_DISTANCE_UNITS } from "$/models/AvaMap/MapLayer/MapLayer";
import { getBufferDistanceLimitsFromUnit } from "@/views/GisApp/layers/bufferDistanceLimits/bufferDistanceLimits";
import { BUFFER_DISTANCE_UNIT_LABELS } from "@/views/GisApp/layers/BufferDistanceUnit.constants";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

type Props = {
  distance: number;
  distanceUnit: MapLayer.BufferDistanceUnit;
  onDistanceChange: (distance: number) => void;
  onDistanceUnitChange: (distanceUnit: MapLayer.BufferDistanceUnit) => void;
};

function _getUnitOptions(
  i18n: I18n,
): Array<{ value: MapLayer.BufferDistanceUnit; label: string }> {
  return BUFFER_DISTANCE_UNITS.map((unit) => {
    return { value: unit, label: i18n._(BUFFER_DISTANCE_UNIT_LABELS[unit]) };
  });
}

/**
 * The distance number and its unit, side by side. The number is held within
 * the buffer limits restated in the chosen unit.
 */
export function BufferDistanceFields(props: Readonly<Props>): ReactNode {
  const { distance, distanceUnit, onDistanceChange, onDistanceUnitChange } =
    props;
  const { i18n, t } = useLingui();
  const { minDistance, maxDistance } =
    getBufferDistanceLimitsFromUnit(distanceUnit);
  const unitLabel = i18n._(BUFFER_DISTANCE_UNIT_LABELS[distanceUnit]);
  return (
    <Group gap="xs" wrap="nowrap" align="flex-start">
      <NumberInput
        label={t`Distance`}
        description={t`At least ${minDistance} ${unitLabel}`}
        value={distance}
        min={minDistance}
        max={maxDistance}
        clampBehavior="blur"
        allowNegative={false}
        decimalScale={2}
        onChange={(value) => {
          if (isNumber(value)) {
            onDistanceChange(value);
          }
        }}
      />
      <Select<MapLayer.BufferDistanceUnit>
        label={t`Unit`}
        // Kept inside the popover: an option in a portal counts as a press
        // outside it and would close the popover mid-pick.
        comboboxProps={{ withinPortal: false }}
        w={88}
        allowDeselect={false}
        value={distanceUnit}
        data={_getUnitOptions(i18n)}
        onChange={(unit) => {
          if (unit) {
            onDistanceUnitChange(unit);
          }
        }}
      />
    </Group>
  );
}
