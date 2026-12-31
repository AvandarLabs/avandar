import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { describeAppliedValues } from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import { describeNothingForChoice } from "@/views/DataPageView/page/filters/describeNothingForChoice";
import { focusBlock } from "./focusBlock";
import css from "./NothingForChoice.module.css";
import type {
  AppliedFilter,
  FilterTest,
} from "$/models/DataPage/filters/AppliedFilter.types";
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
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="sm" c="dimmed">
        {describeNothingForChoice({ choices: filters, i18n })}
      </Text>
      {onChoose ? (
        <Group gap="xs">
          {filters.map(({ filterId, label }) => {
            return (
              <Button
                key={filterId}
                variant="default"
                size="compact-sm"
                className={css.nothingForChoiceButton}
                onClick={(event) => {
                  onChoose(filterId, undefined);
                  // After the choice: redrawing the page moves the block,
                  // which takes focus from it.
                  focusBlock(event.currentTarget);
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
