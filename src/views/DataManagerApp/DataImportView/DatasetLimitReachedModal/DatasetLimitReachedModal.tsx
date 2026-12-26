import { useLingui } from "@lingui/react/macro";
import { Modal, Stack } from "@mantine/core";
import { DatasetLimitReachedMessage } from "@/views/DataManagerApp/DataImportView/DatasetLimitReachedModal/DatasetLimitReachedMessage";
import { WorkspaceBillingView } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/WorkspaceBillingView";
import type { Subscription } from "$/models/Subscription/Subscription";

type Props = {
  subscription: Subscription.T | undefined;
  isOpened: boolean;
  onClose: () => void;
};

/**
 * Renders the "dataset limit reached" modal that appears when a workspace
 * cannot add another dataset under its current plan. The modal always shows
 * the plan selection UI so the user can upgrade, but it can be dismissed -
 * the workspace remains usable, only new dataset uploads are blocked.
 */
export function DatasetLimitReachedModal({
  subscription,
  isOpened,
  onClose,
}: Props): JSX.Element {
  const { t } = useLingui();

  return (
    <Modal
      title={t`Dataset limit reached`}
      opened={isOpened}
      onClose={onClose}
      size="100%"
    >
      <Stack>
        <DatasetLimitReachedMessage subscription={subscription} />
        <WorkspaceBillingView hideTitle hideIntroText />
      </Stack>
    </Modal>
  );
}
