import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconShare } from "@tabler/icons-react";
import { ShareResourceModal } from "@/components/permissions/ShareResourceModal/ShareResourceModal";
import { useShareButtonState } from "@/components/permissions/useShareButtonState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
};

function _openShareDatasetModal({
  dataset,
  title,
}: {
  dataset: Dataset.T;
  title: string;
}): void {
  modals.open({
    title,
    size: "lg",
    children: (
      <ShareResourceModal
        resourceName={dataset.name}
        resourceType="dataset"
        resourceId={dataset.id}
        onClose={() => {
          modals.closeAll();
        }}
      />
    ),
  });
}

/**
 * Menu entry in `DatasetActionsMenu` that opens the dataset's sharing modal
 * for resource admins and shows an explanatory disabled state for everyone
 * else.
 */
export function ShareDatasetMenuItem({ dataset }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { isDisabled, isLoadingRole, tooltip } = useShareButtonState({
    resourceType: "dataset",
    resourceId: dataset.id,
  });

  return (
    <Tooltip
      label={tooltip}
      disabled={!isDisabled || isLoadingRole}
      position="left"
      multiline
      maw={240}
    >
      <Menu.Item
        leftSection={<IconShare size={16} aria-hidden />}
        data-disabled={isDisabled || undefined}
        aria-disabled={isDisabled || undefined}
        closeMenuOnClick={!isDisabled}
        onClick={(event) => {
          if (isDisabled) {
            event.preventDefault();
            return;
          }

          _openShareDatasetModal({
            dataset,
            title: t`Share “${dataset.name}”`,
          });
        }}
      >
        <Text size="sm">
          <Trans>Share</Trans>
        </Text>
        <Text size="xs" c="dimmed">
          <Trans>Manage who can view or edit</Trans>
        </Text>
      </Menu.Item>
    </Tooltip>
  );
}
