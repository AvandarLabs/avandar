import { useLingui } from "@lingui/react/macro";
import { SegmentedControl, Stack, Text } from "@mantine/core";
import { DataVizFilters } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import { DashboardFilterStateManager } from "@/views/DashboardApp/DashboardFilterStateManager/DashboardFilterStateManager";
import { GlobalFilterSelectionList } from "./GlobalFilterSelectionList";
import type { AvaPageFieldProps } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type {
  GlobalFilterSubscription,
  GlobalFilterSubscriptionMode,
} from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { ReactElement } from "react";

type Props = AvaPageFieldProps<GlobalFilterSubscription>;

function useModeDescriptions(): Record<GlobalFilterSubscriptionMode, string> {
  const { t } = useLingui();
  return {
    all: t`Apply every global filter on the dashboard.`,
    selected: t`Pick which global filters apply to this visualization.`,
    none: t`Ignore all global filters: this visualization is unfiltered.`,
  };
}

function _toggleSubscribedFilterId({
  currentIds,
  filterId,
  checked,
}: {
  currentIds: readonly string[];
  filterId: string;
  checked: boolean;
}): string[] {
  const nextFilterIds = new Set(currentIds);
  if (checked) {
    nextFilterIds.add(filterId);
  } else {
    nextFilterIds.delete(filterId);
  }
  return Array.from(nextFilterIds);
}

function _buildModeChange({
  subscription,
  nextMode,
}: {
  subscription: GlobalFilterSubscription;
  nextMode: string;
}): GlobalFilterSubscription {
  const mode = nextMode as GlobalFilterSubscriptionMode;
  return {
    mode,
    // Reset the explicit subscription list when leaving "selected" so
    // future toggles start clean.
    subscribedFilterIds:
      mode === "selected" ? subscription.subscribedFilterIds : [],
  };
}

/**
 * Puck side-panel field that controls how a DataViz block reacts to
 * dashboard-wide FilterPBlocks.
 *
 * Reads the live list of registered FilterPBlocks from the dashboard's
 * filter state manager so the "selected" mode renders an explicit
 * checkbox list rather than asking the editor to type filter ids.
 */
export function GlobalFilterSubscriptionPField({
  value,
  onChange,
}: Props): ReactElement {
  const { t } = useLingui();
  const modeDescriptions = useModeDescriptions();
  const { filtersById } = DashboardFilterStateManager.useState();
  const subscription = value ?? DataVizFilters.defaultGlobalFilterSubscription;

  return (
    <Stack gap={6}>
      <SegmentedControl
        size="xs"
        value={subscription.mode}
        onChange={(nextMode) => {
          onChange(_buildModeChange({ subscription, nextMode }));
        }}
        data={[
          { value: "all", label: t`All` },
          { value: "selected", label: t`Some` },
          { value: "none", label: t`None` },
        ]}
        fullWidth
      />
      <Text size="xs" c="dimmed">
        {modeDescriptions[subscription.mode]}
      </Text>
      {subscription.mode === "selected" ? (
        <GlobalFilterSelectionList
          registeredFilters={Object.values(filtersById)}
          subscribedFilterIds={new Set(subscription.subscribedFilterIds)}
          onToggleFilter={(filterId, checked) => {
            onChange({
              mode: "selected",
              subscribedFilterIds: _toggleSubscribedFilterId({
                currentIds: subscription.subscribedFilterIds,
                filterId,
                checked,
              }),
            });
          }}
        />
      ) : null}
    </Stack>
  );
}
