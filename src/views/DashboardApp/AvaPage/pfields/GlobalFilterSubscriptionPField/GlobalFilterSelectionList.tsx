import { Trans } from "@lingui/react/macro";
import { Alert, Checkbox, ScrollArea, Stack, Text } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import type { DashboardFilterRecord } from "@/views/DashboardApp/DashboardFilterStateManager/DashboardFilterStateManager";
import type { ReactNode } from "react";

type Props = {
  registeredFilters: readonly DashboardFilterRecord[];
  subscribedFilterIds: ReadonlySet<string>;
  onToggleFilter: (filterId: string, checked: boolean) => void;
};

/** Renders the selectable list of registered dashboard global filters. */
export function GlobalFilterSelectionList(props: Props): ReactNode {
  if (props.registeredFilters.length === 0) {
    return (
      <Alert color="blue" variant="light" icon={<IconInfoCircle size={14} />}>
        <Text size="xs">
          <Trans>
            Add a Filter block to the dashboard to enable global filtering for
            this visualization.
          </Trans>
        </Text>
      </Alert>
    );
  }
  return (
    <ScrollArea.Autosize mah={200}>
      <Stack gap={4}>
        {props.registeredFilters.map((filterRecord) => {
          return (
            <Checkbox
              key={filterRecord.filterId}
              size="xs"
              label={
                <Text size="xs">
                  {filterRecord.label}{" "}
                  <Text component="span" c="dimmed">
                    ({filterRecord.columnName})
                  </Text>
                </Text>
              }
              checked={props.subscribedFilterIds.has(filterRecord.filterId)}
              onChange={(event) => {
                props.onToggleFilter(
                  filterRecord.filterId,
                  event.currentTarget.checked,
                );
              }}
            />
          );
        })}
      </Stack>
    </ScrollArea.Autosize>
  );
}
