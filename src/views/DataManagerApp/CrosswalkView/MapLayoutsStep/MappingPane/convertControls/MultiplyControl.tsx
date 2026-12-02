import { useLingui } from "@lingui/react/macro";
import { NumberInput } from "@mantine/core";
import { useState } from "react";
import { MultiplyPresetSelect } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertControls/MultiplyPresetSelect";
import { getMultiplyPreset } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/convertDefaults/convertDefaults";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { ReactNode } from "react";

type Props = {
  factor: number;
  onChange: (convert: CrosswalkMapping.Convert | undefined) => void;
};

/** Preset factor selector paired with an optional custom multiplier input. */
export function MultiplyControl(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [isOwnFactor, setIsOwnFactor] = useState(
    getMultiplyPreset(props.factor) === undefined,
  );
  return (
    <>
      <MultiplyPresetSelect
        factor={props.factor}
        isOwnFactor={isOwnFactor}
        onChooseOwn={setIsOwnFactor}
        onChange={props.onChange}
      />
      {isOwnFactor ? (
        <NumberInput
          size="xs"
          label={t`Multiply by`}
          decimalScale={10}
          defaultValue={props.factor}
          onChange={(value) => {
            if (
              typeof value === "number" &&
              Number.isFinite(value) &&
              value !== 0
            ) {
              props.onChange({ kind: "multiply", factor: value });
            }
          }}
        />
      ) : null}
    </>
  );
}
