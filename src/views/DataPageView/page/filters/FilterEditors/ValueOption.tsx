import {
  CheckIcon,
  Checkbox,
  Combobox,
  Group,
  Radio,
  Text,
} from "@mantine/core";
import type { ReactNode } from "react";

/** One value, marked as one of several choices or as the only one. */
export function ValueOption({
  value,
  isChosen,
  isMulti,
}: Readonly<{
  value: string;
  isChosen: boolean;
  isMulti: boolean;
}>): ReactNode {
  const Indicator = isMulti ? Checkbox.Indicator : Radio.Indicator;
  return (
    <Combobox.Option value={value} active={isChosen} aria-selected={isChosen}>
      <Group gap="xs" wrap="nowrap">
        <Indicator
          size="xs"
          checked={isChosen}
          icon={isMulti ? CheckIcon : undefined}
          aria-hidden
          tabIndex={-1}
        />
        <Text span inherit dir="auto">
          {value}
        </Text>
      </Group>
    </Combobox.Option>
  );
}
