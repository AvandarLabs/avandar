import { Trans } from "@lingui/react/macro";
import { Anchor, Button, Group } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import type { ReactNode } from "react";

type Props = {
  isCreating: boolean;
  isSubmitDisabled: boolean;
  onBack: (() => void) | undefined;
  onCancel: () => void;
  onCreate: () => void;
};

/** Footer actions for the create-dashboard mode of SaveToDashboardModal. */
export function SaveToDashboardCreateFooter({
  isCreating,
  isSubmitDisabled,
  onBack,
  onCancel,
  onCreate,
}: Props): ReactNode {
  return (
    <Group justify="space-between" mt="xs">
      {onBack ? (
        <Anchor component="button" type="button" size="sm" onClick={onBack}>
          <Group gap={4} wrap="nowrap">
            <IconArrowLeft size={14} />
            <span>
              <Trans>Back to dashboards</Trans>
            </span>
          </Group>
        </Anchor>
      ) : (
        <span />
      )}
      <Group gap="sm">
        <Button variant="subtle" color="neutral" onClick={onCancel}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          onClick={onCreate}
          disabled={isSubmitDisabled}
          loading={isCreating}
          {...NuxAnchors.props(NuxAnchors.ids.explorerCreateDashboardButton)}
        >
          <Trans>Create dashboard &amp; save</Trans>
        </Button>
      </Group>
    </Group>
  );
}
