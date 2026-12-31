import { matchLiteral } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge, Group, Text } from "@mantine/core";
import { formatDataPageDate } from "@/views/DataPagesApp/DataPageListView/formatDataPageDate";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageOfflineStatus } from "@/views/DataPagesApp/DataPageListView/DataPageCard/DataPageCard";
import type { ReactNode } from "react";

type Props = {
  dataPage: DataPage.T;
  offlineStatus: DataPageOfflineStatus;
  /** Drives the "Shared with you" badge; there is deliberately no "Yours". */
  isOwnedByCurrentUser: boolean;
};

type BadgeSpec = { color: string; label: string };

function useVisibilityBadgeSpec(
  visibility: DataPage.Visibility,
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
  offlineStatus: DataPageOfflineStatus,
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
 * The card's status line: who else can reach the data page, how much of it
 * works offline, and when it last changed.
 */
export function BadgeRow({
  dataPage,
  offlineStatus,
  isOwnedByCurrentUser,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const visibilityBadge = useVisibilityBadgeSpec(dataPage.visibility);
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
        <Trans>Updated {formatDataPageDate(dataPage.updatedAt, i18n)}</Trans>
      </Text>
    </Group>
  );
}
