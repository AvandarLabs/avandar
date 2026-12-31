import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import {
  describeAppliedValues,
  formatValueList,
} from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import { focusBlock } from "./focusBlock";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { ReactNode } from "react";

/** Says that the choice leaves no rows, and offers to clear it. */
export function NothingForChoice({
  applied,
  onChoose,
}: Readonly<{
  applied: readonly AppliedFilter[];
  /** Absent where nothing can be chosen. */
  onChoose?: (filterId: string, test: FilterTest | undefined) => void;
}>): ReactNode {
  const { i18n } = useLingui();
  const filters = describeAppliedValues({ applied, i18n });
  const values = formatValueList({
    values: filters.map(({ value }) => {
      return value;
    }),
    locale: i18n.locale,
  });
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="sm" c="dimmed">
        <Trans>Nothing for {values}.</Trans>
      </Text>
      {onChoose ? (
        <Group gap="xs">
          {filters.map(({ filterId, label }) => {
            return (
              <Button
                key={filterId}
                variant="default"
                size="compact-sm"
                onClick={(event) => {
                  focusBlock(event.currentTarget);
                  onChoose(filterId, undefined);
                }}
              >
                <Trans>Clear {label}</Trans>
              </Button>
            );
          })}
        </Group>
      ) : null}
    </Stack>
  );
}
