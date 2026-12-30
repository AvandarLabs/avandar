import { Select } from "@avandar/ui";
import { Box } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { useId } from "react";
import css from "./GadgetSetup.module.css";
import { SegmentedChoiceRow } from "./SegmentedChoiceRow";
import type { ReactNode } from "react";

type Option<T extends string> = { value: T; label: string };

/** Shows the available choices in a data question field. */
export function ChoiceRow<T extends string>({
  label,
  data,
  value,
  onChange,
}: Readonly<{
  label: string;
  data: Array<Option<T>>;
  value: T;
  onChange: (value: T) => void;
}>): ReactNode {
  const labelId = useId();
  const { ref, width } = useElementSize();
  const { ref: measure, width: naturalWidth } = useElementSize();
  const narrow = width > 0 && naturalWidth > Math.min(width, 308);
  return (
    <Box ref={ref} pos="relative">
      <Box aria-hidden="true" ref={measure} className={css.choiceMeasure}>
        {data.map((option) => {
          return <span key={option.value}>{option.label}</span>;
        })}
      </Box>
      {narrow ? (
        <Select
          label={label}
          value={value}
          data={data}
          allowDeselect={false}
          onChange={(columnName) => {
            if (columnName) {
              onChange(columnName);
            }
          }}
        />
      ) : (
        <SegmentedChoiceRow {...{ label, labelId, value, data, onChange }} />
      )}
    </Box>
  );
}
