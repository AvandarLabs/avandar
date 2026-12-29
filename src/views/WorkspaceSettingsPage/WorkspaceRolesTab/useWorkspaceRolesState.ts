import { propEq } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useReducer, useRef } from "react";
import { match } from "ts-pattern";
import { Permissions } from "$/models/Permissions/Permissions";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { partition } from "@/lib/utils/arrays/partition/partition";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import type {
  BuiltinPresetType,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";
import type { RefObject } from "react";

/** Modal draft state for creating or editing a custom role group. */
export type RoleEditorState = {
  editorOpen: boolean;
  editingGroup: RoleGroupWithMatrix | undefined;
  nameDraft: string;
  matrixDraft: UserAppRolesMatrix;
  builtinPresetType: BuiltinPresetType;
};

/** Reducer actions that update the custom role group editor modal state. */
export type RoleEditorAction =
  | {
      type: "openCreate";
      matrixDraft: UserAppRolesMatrix;
      builtinPresetType: BuiltinPresetType;
    }
  | { type: "openEdit"; group: RoleGroupWithMatrix }
  | { type: "close" }
  | { type: "nameChanged"; nameDraft: string }
  | {
      type: "matrixChanged";
      matrixDraft: UserAppRolesMatrix;
      builtinPresetType: BuiltinPresetType;
    }
  | { type: "builtinPresetTypeChanged"; builtinPresetType: BuiltinPresetType };

const INITIAL_EDITOR_STATE: RoleEditorState = {
  editorOpen: false,
  editingGroup: undefined,
  nameDraft: "",
  matrixDraft: {
    data_sources: undefined,
    data_explorer: undefined,
    dashboards: undefined,
    gis: undefined,
    case_types: undefined,
    case_records: undefined,
    settings: undefined,
  },
  builtinPresetType: "custom",
};

function _editorReducer(
  state: RoleEditorState,
  action: RoleEditorAction,
): RoleEditorState {
  return match(action)
    .with({ type: "openCreate" }, ({ matrixDraft, builtinPresetType }) => {
      return {
        editorOpen: true,
        editingGroup: undefined,
        nameDraft: "",
        matrixDraft,
        builtinPresetType,
      };
    })
    .with({ type: "openEdit" }, ({ group }) => {
      return {
        editorOpen: true,
        editingGroup: group,
        nameDraft: group.name,
        matrixDraft: group.roleMatrix,
        builtinPresetType:
          Permissions.RolesMatrix.roleGroupPresetTypeFromRoleMatrix(
            group.roleMatrix,
          ),
      };
    })
    .with({ type: "close" }, () => {
      return { ...state, editorOpen: false };
    })
    .with({ type: "nameChanged" }, ({ nameDraft }) => {
      return { ...state, nameDraft };
    })
    .with({ type: "matrixChanged" }, ({ matrixDraft, builtinPresetType }) => {
      return { ...state, matrixDraft, builtinPresetType };
    })
    .with({ type: "builtinPresetTypeChanged" }, ({ builtinPresetType }) => {
      return { ...state, builtinPresetType };
    })
    .exhaustive();
}

type RoleGroupMutations = {
  createGroup: ReturnType<typeof PermissionsClient.useCreateCustomRoleGroup>[0];
  updateGroup: ReturnType<typeof PermissionsClient.useUpdateCustomRoleGroup>[0];
  deleteGroup: ReturnType<typeof PermissionsClient.useDeleteCustomRoleGroup>[0];
  isSaving: boolean;
};

function useRoleGroupMutations(
  workspaceId: Workspace.Id,
  onSaved: () => void,
): RoleGroupMutations {
  const { t } = useLingui();
  const invalidate = [
    PermissionsClient.QueryKeys.getRoleGroupsWithMatrices({ workspaceId }),
  ];
  const [createGroup, isCreating] = PermissionsClient.useCreateCustomRoleGroup({
    onSuccess: () => {
      notifySuccess({ title: t`Role group created` });
      onSaved();
    },
    onError: (error: Error) => {
      notifyError({ title: t`Create failed`, message: error.message });
    },
    queriesToInvalidate: invalidate,
  });
  const [updateGroup, isUpdating] = PermissionsClient.useUpdateCustomRoleGroup({
    onSuccess: () => {
      notifySuccess({ title: t`Role group updated` });
      onSaved();
    },
    onError: (error: Error) => {
      notifyError({ title: t`Update failed`, message: error.message });
    },
    queriesToInvalidate: invalidate,
  });
  const [deleteGroup] = PermissionsClient.useDeleteCustomRoleGroup({
    onSuccess: () => {
      notifySuccess({ title: t`Role group deleted` });
    },
    onError: (error: Error) => {
      notifyError({ title: t`Delete failed`, message: error.message });
    },
    queriesToInvalidate: invalidate,
  });
  return {
    createGroup,
    updateGroup,
    deleteGroup,
    isSaving: isCreating || isUpdating,
  };
}

/** Role groups, loading flag, and editor handlers for WorkspaceRolesTab. */
export type WorkspaceRolesState = {
  builtins: readonly RoleGroupWithMatrix[];
  customs: readonly RoleGroupWithMatrix[];
  roleGroupsLoading: boolean;
  editorState: RoleEditorState;
  dispatchEditor: React.Dispatch<RoleEditorAction>;
  isSaving: boolean;
  openCreate: () => void;
  openEdit: (group: RoleGroupWithMatrix) => void;
  onSaveEditor: () => void;
  onDeleteGroup: (roleGroupId: string) => void;
};

type SubmitRoleGroupEditorOptions = {
  workspaceId: Workspace.Id;
  editorState: RoleEditorState;
  createGroup: ReturnType<typeof useRoleGroupMutations>["createGroup"];
  updateGroup: ReturnType<typeof useRoleGroupMutations>["updateGroup"];
  nameRequiredTitle: string;
};

function _submitRoleGroupEditor({
  workspaceId,
  editorState,
  createGroup,
  updateGroup,
  nameRequiredTitle,
}: SubmitRoleGroupEditorOptions): void {
  const trimmedName = editorState.nameDraft.trim();
  if (!trimmedName) {
    notifyError({ title: nameRequiredTitle });
    return;
  }
  if (editorState.editingGroup) {
    updateGroup({
      workspaceId,
      roleGroupId: editorState.editingGroup.id,
      name: trimmedName,
      roleMatrix: editorState.matrixDraft,
    });
    return;
  }
  createGroup({
    workspaceId,
    name: trimmedName,
    roleMatrix: editorState.matrixDraft,
  });
}

function _openCreateRoleGroup(
  dispatchEditor: React.Dispatch<RoleEditorAction>,
): void {
  dispatchEditor({
    type: "openCreate",
    matrixDraft:
      Permissions.RolesMatrix.roleMatrixFromPresetType("global_viewer"),
    builtinPresetType: "global_viewer",
  });
}

type WorkspaceRolesHandlers = Pick<
  WorkspaceRolesState,
  "openCreate" | "openEdit" | "onSaveEditor" | "onDeleteGroup"
>;

type BuildWorkspaceRolesHandlersOptions = {
  workspaceId: Workspace.Id;
  isRoleGroupsFetchingRef: RefObject<boolean>;
  isSaving: boolean;
  editorState: RoleEditorState;
  dispatchEditor: React.Dispatch<RoleEditorAction>;
  createGroup: RoleGroupMutations["createGroup"];
  updateGroup: RoleGroupMutations["updateGroup"];
  deleteGroup: RoleGroupMutations["deleteGroup"];
  nameRequiredTitle: string;
};

function _buildWorkspaceRolesHandlers(
  params: BuildWorkspaceRolesHandlersOptions,
): WorkspaceRolesHandlers {
  const { isRoleGroupsFetchingRef, isSaving, dispatchEditor } = params;
  return {
    openCreate: () => {
      if (!isRoleGroupsFetchingRef.current) {
        _openCreateRoleGroup(dispatchEditor);
      }
    },
    openEdit: (group: RoleGroupWithMatrix) => {
      if (!isRoleGroupsFetchingRef.current) {
        dispatchEditor({ type: "openEdit", group });
      }
    },
    onSaveEditor: () => {
      if (!isRoleGroupsFetchingRef.current && !isSaving) {
        _submitRoleGroupEditor({
          workspaceId: params.workspaceId,
          editorState: params.editorState,
          createGroup: params.createGroup,
          updateGroup: params.updateGroup,
          nameRequiredTitle: params.nameRequiredTitle,
        });
      }
    },
    onDeleteGroup: (roleGroupId: string) => {
      if (!isRoleGroupsFetchingRef.current) {
        params.deleteGroup({ workspaceId: params.workspaceId, roleGroupId });
      }
    },
  };
}

/** Loads role groups and manages custom role group CRUD state. */
export function useWorkspaceRolesState(): WorkspaceRolesState {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const [editorState, dispatchEditor] = useReducer(
    _editorReducer,
    INITIAL_EDITOR_STATE,
  );
  const [roleGroups = [], roleGroupsLoading, roleGroupsQuery] =
    PermissionsClient.useGetRoleGroupsWithMatrices({
      workspaceId: workspace.id,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  // Gate on `isFetching` as well so persisted cache does not appear ready
  // while the mount refetch is still in flight.
  const isRoleGroupsFetching = roleGroupsLoading || roleGroupsQuery.isFetching;
  const isRoleGroupsFetchingRef = useRef(isRoleGroupsFetching);
  isRoleGroupsFetchingRef.current = isRoleGroupsFetching;
  const { createGroup, updateGroup, deleteGroup, isSaving } =
    useRoleGroupMutations(workspace.id, () => {
      dispatchEditor({ type: "close" });
    });
  const [builtins, customs] = partition(roleGroups, propEq("isBuiltin", true));
  const handlers = _buildWorkspaceRolesHandlers({
    workspaceId: workspace.id,
    isRoleGroupsFetchingRef,
    isSaving,
    editorState,
    dispatchEditor,
    createGroup,
    updateGroup,
    deleteGroup,
    nameRequiredTitle: t`Name required`,
  });

  return {
    builtins,
    customs,
    roleGroupsLoading: isRoleGroupsFetching,
    editorState,
    dispatchEditor,
    isSaving,
    ...handlers,
  };
}
