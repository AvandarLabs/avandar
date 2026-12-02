import { Trans } from "@lingui/react/macro";
import {
  Button,
  Card,
  Group,
  LoadingOverlay,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { BuiltinRoleGroupsSection } from "./BuiltinRoleGroupsSection";
import { CustomRoleGroupRow } from "./CustomRoleGroupRow";
import { RoleGroupEditorModal } from "./RoleGroupEditorModal";
import { useWorkspaceRolesState } from "./useWorkspaceRolesState";

/**
 * Renders built-in role presets and controls for custom role groups.
 * Use it, for example, to manage role groups in workspace settings.
 */
export function WorkspaceRolesTab(): JSX.Element {
  const state = useWorkspaceRolesState();

  return (
    <Card withBorder p="lg" w="100%" maw="1000px">
      <LoadingOverlay visible={state.roleGroupsLoading} />
      <Stack gap="lg">
        <BuiltinRoleGroupsSection builtins={state.builtins} />
        <Group justify="space-between">
          <Title order={4}>
            <Trans>Custom role groups</Trans>
          </Title>
          <Button
            size="xs"
            disabled={state.roleGroupsLoading}
            onClick={state.openCreate}
          >
            <Trans>New role group</Trans>
          </Button>
        </Group>
        {state.customs.length === 0 ? (
          <Text size="sm" c="dimmed">
            <Trans>No custom groups yet.</Trans>
          </Text>
        ) : null}
        {state.customs.map((roleGroup) => {
          return (
            <CustomRoleGroupRow
              key={roleGroup.id}
              roleGroup={roleGroup}
              onEdit={state.openEdit}
              onDelete={state.onDeleteGroup}
            />
          );
        })}
      </Stack>
      <RoleGroupEditorModal
        editorState={state.editorState}
        isSaving={state.isSaving}
        dispatchEditor={state.dispatchEditor}
        onSave={state.onSaveEditor}
      />
    </Card>
  );
}
