import { cssAvaVar, mantineColorVar } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Card, Group, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconLayoutDashboard } from "@tabler/icons-react";
import { useState } from "react";
import { BadgeRow } from "@/views/DashboardApp/DashboardListView/DashboardCard/BadgeRow";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { CSSProperties, ReactNode } from "react";

/** How much of a dashboard is readable with no network. */
export type DashboardOfflineStatus = "full" | "partial" | "none";

type Props = {
  dashboard: Dashboard.T;
  offlineStatus?: DashboardOfflineStatus;
  onClick?: () => void;
  /** Drives the "Shared with you" badge; there is deliberately no "Yours". */
  isOwnedByCurrentUser: boolean;
};

function _buildCardRootStyles({
  isHovered,
  isClickable,
}: {
  isHovered: boolean;
  isClickable: boolean;
}): { root: CSSProperties } {
  return {
    root: {
      cursor: isClickable ? "pointer" : "default",
      transform: isHovered ? "translateY(-2px)" : "translateY(0)",
      borderColor: isHovered
        ? mantineColorVar("primary.3")
        : cssAvaVar("border-default"),
      transition:
        "transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease",
    },
  };
}

function useCardHoverState(): {
  isHovered: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
} {
  const [isHovered, setIsHovered] = useState(false);
  return {
    isHovered,
    onMouseEnter: () => {
      setIsHovered(true);
    },
    onMouseLeave: () => {
      setIsHovered(false);
    },
  };
}

/** One dashboard in the list grid. */
export function DashboardCard(props: Readonly<Props>): ReactNode {
  const { dashboard, offlineStatus = "none", onClick } = props;
  const { isHovered, onMouseEnter, onMouseLeave } = useCardHoverState();

  return (
    <Card
      p="xl"
      radius="md"
      withBorder
      shadow={isHovered ? "lg" : "md"}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
      styles={_buildCardRootStyles({
        isHovered,
        isClickable: Boolean(onClick),
      })}
    >
      <Stack gap="md">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Group gap="sm" align="flex-start" wrap="nowrap">
            <ThemeIcon radius="md" size={40} variant="light">
              <IconLayoutDashboard size={22} stroke={1.5} />
            </ThemeIcon>
            <Stack gap={2} style={{ minWidth: 0 }}>
              <Text fw={650} size="lg" lineClamp={1}>
                {dashboard.name}
              </Text>
              <Text c="dimmed" size="sm" lineClamp={2}>
                {dashboard.description ?? (
                  <Trans>No description has been added yet.</Trans>
                )}
              </Text>
            </Stack>
          </Group>
        </Group>
        <BadgeRow
          dashboard={dashboard}
          offlineStatus={offlineStatus}
          isOwnedByCurrentUser={props.isOwnedByCurrentUser}
        />
      </Stack>
    </Card>
  );
}
