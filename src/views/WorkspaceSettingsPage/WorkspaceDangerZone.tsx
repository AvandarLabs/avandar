import { Trans } from "@lingui/react/macro";
import { Box, Button, Card, Divider, Group, Text } from "@mantine/core";
import { useState } from "react";
import { DeleteWorkspaceModal } from "./DeleteWorkspaceModal";
import styles from "./WorkspaceSettingsPage.module.css";
import type { Workspace } from "$/models/Workspace/Workspace";

type Props = {
  workspace: Workspace.WithSubscription;
};

/**
 * The "danger zone" of the workspace settings General tab: an owner-only
 * card that permanently deletes the workspace after a name confirmation.
 * This lives on its own because the delete flow carries its own mutation,
 * modal state, and confirmation input that the workspace-name form does
 * not care about.
 */
export function WorkspaceDangerZone({ workspace }: Props): React.ReactNode {
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  return (
    <Box>
      <Divider />
      <Card withBorder mt="xl" className={styles.dangerCard}>
        <Group justify="space-between" align="center">
          <Box>
            <Text fw={500}>
              <Trans>Delete this workspace</Trans>
            </Text>
            <Text size="sm" c="dimmed">
              <Trans>
                Permanently deletes this workspace and all of its data. This
                action cannot be undone.
              </Trans>
            </Text>
          </Box>
          <Button
            color="red"
            variant="outline"
            onClick={() => {
              setIsDeleteModalOpen(true);
            }}
          >
            <Trans>Delete workspace</Trans>
          </Button>
        </Group>
      </Card>
      <DeleteWorkspaceModal
        workspace={workspace}
        opened={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
        }}
      />
    </Box>
  );
}
