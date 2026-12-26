import { useLingui } from "@lingui/react/macro";
import { NumberInput } from "@mantine/core";
import { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { ReactNode } from "react";

type Props = {
  length: number;
  onChange: (convert: CrosswalkMapping.Convert | undefined) => void;
};

/** Number input configuring the target digit length for zero-padding text. */
export function PadLengthInput(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <NumberInput
      size="xs"
      label={t`Length`}
      description={t`Values made only of digits get leading zeros up to this length. Longer values stay as they are.`}
      min={1}
      max={CrosswalkMapping.MAX_PAD_TEXT_LENGTH}
      clampBehavior="strict"
      allowDecimal={false}
      allowNegative={false}
      value={props.length}
      onChange={(value) => {
        if (
          typeof value === "number" &&
          Number.isInteger(value) &&
          value >= 1 &&
          value <= CrosswalkMapping.MAX_PAD_TEXT_LENGTH
        ) {
          props.onChange({ kind: "pad_text", length: value });
        }
      }}
    />
  );
}
