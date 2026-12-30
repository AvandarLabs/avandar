import { Trans } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { IconArrowLeft, IconEye } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { DataPagePreviewVisibilitySummary } from "@/views/DataPagesApp/DataPageViewerView/DataPagePreviewBanner/DataPagePreviewVisibilitySummary";
import classes from "./DataPagePreviewBanner.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  dataPage: DataPage.T;
  workspaceSlug: string;
  canEdit: boolean;
};

/** Identifies authenticated data page preview mode and links to the editor. */
export function DataPagePreviewBanner({
  dataPage,
  workspaceSlug,
  canEdit,
}: Readonly<Props>): ReactNode {
  const navigate = useNavigate();
  return (
    <Group
      className={classes.dataPagePreviewBannerRoot}
      gap="xs"
      justify="space-between"
      px="md"
      py="xs"
    >
      <Group gap="xs">
        <IconEye size={16} color="var(--mantine-color-blue-7)" />
        <Text size="sm" c="blue.9" fw={500}>
          <Trans>Previewing this dashboard</Trans>
        </Text>
        <DataPagePreviewVisibilitySummary visibility={dataPage.visibility} />
      </Group>
      {canEdit ? (
        <Button
          size="compact-sm"
          variant="outline"
          color="neutral"
          leftSection={<IconArrowLeft size={14} />}
          onClick={() => {
            navigate({
              to: "/$workspaceSlug/dashboards/edit/$dataPageId",
              params: { workspaceSlug, dataPageId: dataPage.id },
            });
          }}
        >
          <Trans>Back to editor</Trans>
        </Button>
      ) : null}
    </Group>
  );
}
