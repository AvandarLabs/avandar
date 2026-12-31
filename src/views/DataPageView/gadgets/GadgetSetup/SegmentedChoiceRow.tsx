import { Input, SegmentedControl, Stack } from "@mantine/core";
import type { ReactNode } from "react";

type Option<T extends string> = { value: T; label: string };

function _selectOption<T extends string>({
  data,
  candidate,
  onChange,
}: {
  data: Array<Option<T>>;
  candidate: string;
  onChange: (value: T) => void;
}): void {
  const option = data.find((item) => {
    return item.value === candidate;
  });
  if (option) {
    onChange(option.value);
  }
}

type Props<T extends string> = {
  label: string;
  labelId: string;
  value: T;
  data: Array<Option<T>>;
  onChange: (value: T) => void;
};

/** Shows a segmented alternative to a compact data question menu. */
export function SegmentedChoiceRow<T extends string>({
  label,
  labelId,
  value,
  data,
  onChange,
}: Props<T>): ReactNode {
  return (
    <Stack gap={2}>
      <Input.Label id={labelId}>{label}</Input.Label>
      <SegmentedControl
        aria-labelledby={labelId}
        size="xs"
        value={value}
        data={data}
        onChange={(selectedInterval) => {
          _selectOption({ data, candidate: selectedInterval, onChange });
        }}
      />
    </Stack>
  );
}
