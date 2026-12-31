import { Group, Text } from "@mantine/core";
import { IconFilter } from "@tabler/icons-react";
import { formatValueList } from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import css from "./GadgetFrame.module.css";
import type { ReactNode } from "react";

/** What a number follows, beside its numbers. */
export function FollowedValues({
  values,
}: Readonly<{ values: readonly string[] }>): ReactNode {
  return (
    <Group gap={6} wrap="nowrap" className={css.filterLine}>
      <IconFilter size={14} aria-hidden />
      <Text span inherit dir="auto">
        {formatValueList(values)}
      </Text>
    </Group>
  );
}
