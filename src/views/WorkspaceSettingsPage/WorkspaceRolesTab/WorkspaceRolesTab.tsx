import { Card, LoadingOverlay, Stack } from "@mantine/core";
import { BuiltinRoleGroupsSection } from "./BuiltinRoleGroupsSection";
import { CustomRoleGroupsSection } from "./CustomRoleGroupsSection";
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
        <CustomRoleGroupsSection
          customs={state.customs}
          disabled={state.roleGroupsLoading}
          onCreate={state.openCreate}
          onEdit={state.openEdit}
          onDelete={state.onDeleteGroup}
        />
      </Stack>
      <RoleGroupEditorModal
        editorState={state.editorState}
        isSaving={state.isSaving}
        isRoleGroupsFetching={state.roleGroupsLoading}
        dispatchEditor={state.dispatchEditor}
        onSave={state.onSaveEditor}
      />
    </Card>
  );
}
