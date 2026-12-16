import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { ManualQueryForm } from "@/views/DataExplorerApp/QueryForm/ManualQueryForm/ManualQueryForm";
import type { DashboardManualQueryState } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/useDashboardManualQueryState/useDashboardManualQueryState";
import type { ReactNode } from "react";

type Props = {
  manualState: DashboardManualQueryState;
};

/** Renders the Manual query tab panel inside NLQueryPField. */
export function ManualQueryTabPanel({ manualState }: Props): ReactNode {
  if (!manualState.isParserReady) {
    return (
      <Text size="sm" c="dimmed" px="sm">
        <Trans>Loading datasets…</Trans>
      </Text>
    );
  }
  return (
    <ManualQueryForm
      query={manualState.query}
      isStructuredQueryInSync={manualState.isStructuredQueryInSync}
      handlers={manualState.handlers}
      withinPortal
    />
  );
}
