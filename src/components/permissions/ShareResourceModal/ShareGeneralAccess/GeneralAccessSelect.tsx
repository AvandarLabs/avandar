import { Tooltip } from "@avandar/ui";
import { Select } from "@mantine/core";
import { IconBuilding } from "@tabler/icons-react";
import css from "./GeneralAccessSelect.module.css";
import { GeneralAccessModule } from "../GeneralAccessModule/GeneralAccessModule";
import type { GeneralAccessValue } from "../GeneralAccessModule/GeneralAccessModule";
import type { ComboboxData } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  value: GeneralAccessValue;
  isBusy: boolean;
  generalOptions: ComboboxData;
  tooltip: string;
  ariaLabel: string;
  describedById: string | undefined;
  showFocusRing: boolean;
  onChange: (nextValue: GeneralAccessValue) => void;
};

/** The General access dropdown itself, wrapped in its explanatory tooltip. */
export function GeneralAccessSelect({
  value,
  isBusy,
  generalOptions,
  tooltip,
  ariaLabel,
  describedById,
  showFocusRing,
  onChange,
}: Readonly<Props>): ReactNode {
  return (
    <Tooltip label={tooltip} multiline w={320}>
      <Select
        classNames={showFocusRing ? { input: css.input } : undefined}
        flex={1}
        disabled={isBusy}
        leftSection={<IconBuilding size={16} aria-hidden />}
        data={generalOptions}
        value={value}
        allowDeselect={false}
        onChange={(nextValue) => {
          if (nextValue && GeneralAccessModule.isValidAccessValue(nextValue)) {
            onChange(nextValue);
          }
        }}
        aria-label={ariaLabel}
        aria-describedby={describedById}
      />
    </Tooltip>
  );
}
