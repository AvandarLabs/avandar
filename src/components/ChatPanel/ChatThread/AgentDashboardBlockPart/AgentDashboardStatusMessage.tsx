import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { AgentDashboardFailedMessage } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardFailedMessage";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

function _confirmedCopy(options: {
  status: Extract<AgentDashboardCardStatus, { status: "confirmed" }>;
  i18n: I18n;
}): string {
  const { status, i18n } = options;
  if (status.operation === "rename") {
    if (status.unchanged) {
      return status.isUnsaved
        ? i18n._(
            msg`Confirmed the title matched the open editor draft while the editor had unsaved changes. Save the dashboard to keep unsaved changes.`,
          )
        : i18n._(msg`Dashboard already had that title.`);
    }
    return status.isUnsaved
      ? i18n._(msg`Renamed in the open editor. Save the dashboard to keep it.`)
      : i18n._(msg`Dashboard renamed.`);
  }
  if (status.unchanged) {
    return status.isUnsaved
      ? i18n._(
          msg`Confirmed the item matched the open editor draft while the editor had unsaved changes. Save the dashboard to keep unsaved changes.`,
        )
      : i18n._(msg`Already on the dashboard.`);
  }
  if (status.fallback) {
    return status.isUnsaved
      ? i18n._(
          msg`Could not find that position, so it was added at the bottom of the open editor. Save the dashboard to keep it.`,
        )
      : i18n._(
          msg`Could not find that position, so it was added at the bottom of the dashboard.`,
        );
  }
  return status.isUnsaved
    ? i18n._(msg`It is in the open editor. Save the dashboard to keep it.`)
    : i18n._(msg`Added to the dashboard.`);
}

/** The message a card shows once the user has acted on it. */
export function AgentDashboardStatusMessage({
  status,
}: {
  status: AgentDashboardCardStatus;
}): ReactNode {
  const { t, i18n } = useLingui();
  switch (status.status) {
    case "cancelled":
      return (
        <Text size="sm">
          {status.operation === "rename"
            ? t`The dashboard was not renamed.`
            : t`Nothing was added.`}
        </Text>
      );
    case "confirmed":
      return <Text size="sm">{_confirmedCopy({ status, i18n })}</Text>;
    case "failed":
      return <AgentDashboardFailedMessage reason={status.reason} />;
  }
}
