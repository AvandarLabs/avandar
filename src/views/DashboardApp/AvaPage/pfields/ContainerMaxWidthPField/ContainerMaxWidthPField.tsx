import { SegmentedControl } from "@avandar/ui";
import { isPlainObject } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Group, NumberInput, Stack } from "@mantine/core";
import { FieldLabel } from "@puckeditor/core";
import css from "./ContainerMaxWidthPField.module.css";
import type { AvaPageFieldProps } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

/** Public type for container max width unit. */
export type ContainerMaxWidthUnit = "%" | "px";

/** Public type for container max width value. */
export type ContainerMaxWidthValue = {
  unit: ContainerMaxWidthUnit;
  value: number;
};

type Props = AvaPageFieldProps<ContainerMaxWidthValue>;

const DEFAULT_PERCENT_VALUE = 100;
const DEFAULT_PX_VALUE = 860;

function _normalizeContainerMaxWidth(value: unknown): ContainerMaxWidthValue {
  if (isPlainObject(value)) {
    const unit: unknown = value.unit;
    const rawValue: unknown = value.value;

    const normalizedUnit: ContainerMaxWidthUnit =
      unit === "px" || unit === "%" ? unit : "%";

    const defaultValue: number =
      normalizedUnit === "px" ? DEFAULT_PX_VALUE : DEFAULT_PERCENT_VALUE;

    const normalizedValue: number =
      typeof rawValue === "number" && Number.isFinite(rawValue)
        ? Math.round(rawValue)
        : defaultValue;

    return { unit: normalizedUnit, value: normalizedValue };
  }

  return { unit: "%", value: DEFAULT_PERCENT_VALUE };
}

function _clampValue(options: {
  unit: ContainerMaxWidthUnit;
  value: number;
}): number {
  // Keep the previous behavior for % (20..100). Pixels are unconstrained
  // aside from being non-negative and integer.
  if (options.unit === "%") {
    if (options.value < 20) {
      return 20;
    }
    if (options.value > 100) {
      return 100;
    }
  }

  if (options.value < 0) {
    return 0;
  }

  return Math.round(options.value);
}

type WidthChangeHandlers = {
  onUnitChange: (nextUnit: ContainerMaxWidthUnit) => void;
  onValueChange: (nextValue: string | number) => void;
};

function _buildWidthChangeHandlers({
  normalizedUnit,
  readOnly,
  onChange,
}: {
  normalizedUnit: ContainerMaxWidthUnit;
  readOnly: boolean | undefined;
  onChange: (value: ContainerMaxWidthValue) => void;
}): WidthChangeHandlers {
  return {
    onUnitChange: (nextUnit: ContainerMaxWidthUnit): void => {
      if (readOnly === true) {
        return;
      }
      onChange({
        unit: nextUnit,
        value: nextUnit === "px" ? DEFAULT_PX_VALUE : DEFAULT_PERCENT_VALUE,
      });
    },
    onValueChange: (nextValue: string | number): void => {
      if (
        readOnly === true ||
        typeof nextValue !== "number" ||
        !Number.isFinite(nextValue)
      ) {
        return;
      }
      onChange({
        unit: normalizedUnit,
        value: _clampValue({ unit: normalizedUnit, value: nextValue }),
      });
    },
  };
}

/**
 * A custom field that allows the user to set the maximum width of a container.
 * It provides an editable text input and a toggle button to switch between
 * percentage and pixel units.
 */
export function ContainerMaxWidthPField({
  value,
  onChange,
  readOnly,
}: Props): ReactElement {
  const { t } = useLingui();
  const normalized = _normalizeContainerMaxWidth(value);
  const { onUnitChange, onValueChange } = _buildWidthChangeHandlers({
    normalizedUnit: normalized.unit,
    readOnly,
    onChange,
  });

  return (
    <Stack gap={0}>
      <FieldLabel label={t`Container max width`} />
      <Group gap={6} wrap="nowrap">
        <NumberInput
          value={normalized.value}
          onChange={onValueChange}
          step={1}
          size="xs"
          disabled={readOnly === true}
          classNames={{ input: css.containerMaxWidthInput }}
        />
        <SegmentedControl<ContainerMaxWidthUnit>
          size="xs"
          value={normalized.unit}
          onChange={onUnitChange}
          data={[
            { value: "%", label: "%" },
            { value: "px", label: "px" },
          ]}
          disabled={readOnly === true}
        />
      </Group>
    </Stack>
  );
}
