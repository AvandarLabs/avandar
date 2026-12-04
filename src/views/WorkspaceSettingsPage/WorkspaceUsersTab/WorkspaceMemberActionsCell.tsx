import { Trans, useLingui } from "@lingui/react/macro";
import { ActionIcon, Button, Group, Stack, Table, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconEdit, IconLock, IconTrash } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { ReactNode } from "react";

type Props = {
  user: WorkspaceMemberProfile;
  isEditDisabled: boolean;
  isOwner: boolean;
  workspaceSlug: string;
  privateResourceTotal: number;
  onEdit: (user: WorkspaceMemberProfile) => void;
  onConfirmRemove: (userId: WorkspaceMemberProfile["userId"]) => void;
};

function useOpenPrivateResourcesBlockerModal(
  workspaceSlug: string,
): (privateTotal: number) => void {
  const { t } = useLingui();
  const navigate = useNavigate();

  return (privateTotal: number): void => {
    modals.open({
      title: t`Reassign private resources first`,
      children: (
        <Stack gap="sm">
          <Text size="sm">
            <Trans>
              This member owns {privateTotal} private resources. They cannot be
              removed until someone else owns them. Private content is not
              visible to workspace admins, so reassign ownership from the
              Privacy log.
            </Trans>
          </Text>
          <Button
            leftSection={<IconLock size={16} />}
            onClick={() => {
              modals.closeAll();
              void navigate({
                to: "/$workspaceSlug/settings/$tabName",
                params: { workspaceSlug, tabName: "privacy" },
              });
            }}
          >
            <Trans>Go to Privacy log</Trans>
          </Button>
        </Stack>
      ),
    });
  };
}

function useOnRemoveMemberAction(props: Props): () => void {
  const { t } = useLingui();
  const openPrivateBlocker = useOpenPrivateResourcesBlockerModal(
    props.workspaceSlug,
  );
  return (): void => {
    // A member who still owns resources cannot be removed: owner_id is
    // ON DELETE NO ACTION. Admins cannot see private ones, so explain it
    // and point at the fix rather than surfacing a foreign-key error.
    if (props.privateResourceTotal > 0) {
      openPrivateBlocker(props.privateResourceTotal);
      return;
    }
    modals.openConfirmModal({
      title: t`Remove User`,
      children: t`Are you sure you want to remove this user from the workspace?`,
      labels: { confirm: t`Remove`, cancel: t`Cancel` },
      confirmProps: { color: "red" },
      onConfirm: () => {
        props.onConfirmRemove(props.user.userId);
      },
    });
  };
}

/** Renders the admin edit/remove action cell for a workspace member row. */
export function WorkspaceMemberActionsCell(props: Props): ReactNode {
  const { t } = useLingui();
  const onRemoveClick = useOnRemoveMemberAction(props);

  return (
    <Table.Td>
      <Group gap="xs">
        {!props.isOwner ? (
          <>
            <ActionIcon
              variant="subtle"
              color="neutral"
              size="sm"
              disabled={props.isEditDisabled}
              aria-label={t`Edit permissions`}
              onClick={() => {
                if (!props.isEditDisabled) {
                  props.onEdit(props.user);
                }
              }}
            >
              <IconEdit size={18} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              color="neutral"
              size="sm"
              aria-label={t`Remove member`}
              onClick={onRemoveClick}
            >
              <IconTrash size={18} />
            </ActionIcon>
          </>
        ) : (
          <Text size="xs" c="dimmed">
            <Trans>Owner</Trans>
          </Text>
        )}
      </Group>
    </Table.Td>
  );
}
