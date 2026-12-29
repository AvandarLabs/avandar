import { matchLiteral } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge, Group, Text } from "@mantine/core";
import { formatDashboardDate } from "@/views/DashboardApp/DashboardListView/formatDashboardDate";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DashboardOfflineStatus } from "@/views/DashboardApp/DashboardListView/DashboardCard/DashboardCard";
import type { ReactNode } from "react";

type Props = {
  dashboard: Dashboard.T;
  offlineStatus: DashboardOfflineStatus;
  /** Drives the "Shared with you" badge; there is deliberately no "Yours". */
  isOwnedByCurrentUser: boolean;
};

type BadgeSpec = { color: string; label: string };

function useVisibilityBadgeSpec(
  visibility: Dashboard.Visibility,
): BadgeSpec | null {
  const { t } = useLingui();
  return matchLiteral(visibility, {
    draft: () => {
      return null;
    },
    workspace: () => {
      return { color: "blue", label: t`Published to workspace` };
    },
    public: () => {
      return { color: "orange", label: t`Public` };
    },
  });
}

function useOfflineStatusBadgeSpec(
  offlineStatus: DashboardOfflineStatus,
): BadgeSpec | null {
  const { t } = useLingui();
  return matchLiteral(offlineStatus, {
    none: () => {
      return null;
    },
    full: () => {
      return { color: "teal", label: t`Offline ready` };
    },
    partial: () => {
      return { color: "yellow", label: t`Partially offline` };
    },
  });
}

/**
 * The card's status line: who else can reach the dashboard, how much of it
 * works offline, and when it last changed.
 */
export function BadgeRow({
  dashboard,
  offlineStatus,
  isOwnedByCurrentUser,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const visibilityBadge = useVisibilityBadgeSpec(dashboard.visibility);
  const offlineBadge = useOfflineStatusBadgeSpec(offlineStatus);

  return (
    <Group gap="xs">
      {!isOwnedByCurrentUser ? (
        <Badge size="xs" color="grape" variant="light">
          <Trans>Shared with you</Trans>
        </Badge>
      ) : null}
      {visibilityBadge ? (
        <Badge size="xs" color={visibilityBadge.color} variant="light">
          {visibilityBadge.label}
        </Badge>
      ) : null}
      {offlineBadge ? (
        <Badge size="xs" color={offlineBadge.color} variant="light">
          {offlineBadge.label}
        </Badge>
      ) : null}
      <Text c="dimmed" size="xs">
        <Trans>Updated {formatDashboardDate(dashboard.updatedAt, i18n)}</Trans>
      </Text>
    </Group>
  );
}
