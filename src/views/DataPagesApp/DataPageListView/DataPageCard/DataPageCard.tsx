import { cssAvaVar, mantineColorVar } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Card, Group, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconLayoutDashboard } from "@tabler/icons-react";
import { useState } from "react";
import { BadgeRow } from "@/views/DataPagesApp/DataPageListView/DataPageCard/BadgeRow";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { CSSProperties, ReactNode } from "react";

/** How much of a data page is readable with no network. */
export type DataPageOfflineStatus = "full" | "partial" | "none";

type Props = {
  dataPage: DataPage.T;
  offlineStatus?: DataPageOfflineStatus;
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

/** One data page in the list grid. */
export function DataPageCard(props: Readonly<Props>): ReactNode {
  const { dataPage, offlineStatus = "none", onClick } = props;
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
                {dataPage.name}
              </Text>
              <Text c="dimmed" size="sm" lineClamp={2}>
                {dataPage.description ?? (
                  <Trans>No description has been added yet.</Trans>
                )}
              </Text>
            </Stack>
          </Group>
        </Group>
        <BadgeRow
          dataPage={dataPage}
          offlineStatus={offlineStatus}
          isOwnedByCurrentUser={props.isOwnedByCurrentUser}
        />
      </Stack>
    </Card>
  );
}
