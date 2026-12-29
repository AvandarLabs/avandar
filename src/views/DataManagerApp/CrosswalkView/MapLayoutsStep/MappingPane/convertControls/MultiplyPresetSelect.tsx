import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import {
  getMultiplyPreset,
  MULTIPLY_PRESETS,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertDefaults/convertDefaults";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { MultiplyPresetKey } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertDefaults/convertDefaults";
import type { ReactNode } from "react";
import { propEq } from "@avandar/utils";

const OWN_VALUE = "own";

type Props = {
  factor: number;
  isOwnFactor: boolean;
  onChooseOwn: (isOwnFactor: boolean) => void;
  onChange: (convert: CrosswalkMapping.Convert | undefined) => void;
};

/** Select for choosing a preset multiplication factor or a custom number. */
export function MultiplyPresetSelect(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const preset = getMultiplyPreset(props.factor);
  const labels: Record<MultiplyPresetKey, string> = {
    months_to_years: t`Months to years`,
    years_to_months: t`Years to months`,
    days_to_years: t`Days to years`,
  };
  return (
    <Select
      size="xs"
      label={t`Factor`}
      allowDeselect={false}
      value={props.isOwnFactor ? OWN_VALUE : (preset ?? OWN_VALUE)}
      data={[
        ...MULTIPLY_PRESETS.map((item) => {
          return { value: item.key, label: labels[item.key] };
        }),
        { value: OWN_VALUE, label: t`Another number` },
      ]}
      onChange={(value) => {
        const chosen = MULTIPLY_PRESETS.find(propEq("key", value));
        props.onChooseOwn(chosen === undefined);
        if (chosen) {
          props.onChange({ kind: "multiply", factor: chosen.factor });
        }
      }}
    />
  );
}
