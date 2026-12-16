import { useLingui } from "@lingui/react/macro";
import { MultiSelect, Stack } from "@mantine/core";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Permissions } from "$/models/Permissions/Permissions";
import { WorkspaceAppRoleMatrixForm } from "@/views/WorkspaceSettingsPage/WorkspaceAppRoleMatrixForm/WorkspaceAppRoleMatrixForm";
import { InviteEmailField } from "./InviteEmailField";
import type {
  BuiltinPresetType,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions.types";
import type { AvaFormRef } from "@/components/forms/AvaForm/AvaForm.types";
import type { Dispatch, ForwardedRef, RefObject, SetStateAction } from "react";

/** Public type for workspace invite modal fields ref. */
export type WorkspaceInviteModalFieldsRef = {
  getState: () => {
    email: string;
    rolesMatrix: UserAppRolesMatrix;
    tagIds: string[];
  };
  validate: () => boolean;
  notifyModalOpened: () => void;
};

type Props = {
  featurePlanType: string | undefined;
  userGroups: ReadonlyArray<{ id: string; name: string }>;
  userGroupsLoading: boolean;
  onPressEnter: () => void;
};

type InviteModalFieldsState = {
  innerFormRef: RefObject<AvaFormRef<{ email: string }> | null>;
  rolesMatrix: UserAppRolesMatrix;
  builtinPresetType: BuiltinPresetType;
  tagIds: string[];
  segmentedControlKey: number;
  setTagIds: Dispatch<SetStateAction<string[]>>;
  setBuiltinPresetType: Dispatch<SetStateAction<BuiltinPresetType>>;
  onRolesMatrixChange: (nextRolesMatrix: UserAppRolesMatrix) => void;
};

type UseInviteModalImperativeHandleOptions = {
  ref: ForwardedRef<WorkspaceInviteModalFieldsRef>;
  innerFormRef: RefObject<AvaFormRef<{ email: string }> | null>;
  rolesMatrix: UserAppRolesMatrix;
  tagIds: string[];
  onIncrementKey: () => void;
};

function useInviteModalImperativeHandle({
  ref,
  innerFormRef,
  rolesMatrix,
  tagIds,
  onIncrementKey,
}: UseInviteModalImperativeHandleOptions): void {
  useImperativeHandle(ref, (): WorkspaceInviteModalFieldsRef => {
    return {
      getState: () => {
        const email = innerFormRef.current?.getFormValues().email ?? "";
        return { email, rolesMatrix, tagIds };
      },
      validate: () => {
        if (!innerFormRef.current) {
          return false;
        }
        // The invite form has only synchronous rules, so `validate` never
        // returns a promise here.
        const validation = innerFormRef.current.getForm().validate();
        return !(validation instanceof Promise) && !validation.hasErrors;
      },
      notifyModalOpened: onIncrementKey,
    };
  });
}

function useInviteModalFieldsState(
  ref: ForwardedRef<WorkspaceInviteModalFieldsRef>,
): InviteModalFieldsState {
  const innerFormRef = useRef<AvaFormRef<{ email: string }>>(null);
  const [rolesMatrix, setRolesMatrix] = useState<UserAppRolesMatrix>(
    Permissions.RolesMatrix.roleMatrixFromPresetType("global_viewer"),
  );
  const [builtinPresetType, setBuiltinPresetType] =
    useState<BuiltinPresetType>("global_viewer");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [segmentedControlKey, setSegmentedControlKey] = useState(0);

  useInviteModalImperativeHandle({
    ref,
    innerFormRef,
    rolesMatrix,
    tagIds,
    onIncrementKey: () => {
      setSegmentedControlKey((count) => {
        return count + 1;
      });
    },
  });

  return {
    innerFormRef,
    rolesMatrix,
    builtinPresetType,
    tagIds,
    segmentedControlKey,
    setTagIds,
    setBuiltinPresetType,
    onRolesMatrixChange: (nextRolesMatrix: UserAppRolesMatrix) => {
      setRolesMatrix(nextRolesMatrix);
      setBuiltinPresetType(
        Permissions.RolesMatrix.roleGroupPresetTypeFromRoleMatrix(
          nextRolesMatrix,
        ),
      );
    },
  };
}

/** Invite modal fields: email, role matrix, and optional tags. */
export const WorkspaceInviteModalFields = forwardRef<
  WorkspaceInviteModalFieldsRef,
  Props
>(function WorkspaceInviteModalFields(
  { featurePlanType, userGroups, userGroupsLoading, onPressEnter }: Props,
  ref: ForwardedRef<WorkspaceInviteModalFieldsRef>,
): JSX.Element {
  const { t } = useLingui();
  const state = useInviteModalFieldsState(ref);

  return (
    <Stack>
      <InviteEmailField
        innerFormRef={state.innerFormRef}
        featurePlanType={featurePlanType}
        onPressEnter={onPressEnter}
      />
      <WorkspaceAppRoleMatrixForm
        key={state.segmentedControlKey}
        rolesMatrix={state.rolesMatrix}
        onRolesMatrixChange={state.onRolesMatrixChange}
        builtinPresetTypes={state.builtinPresetType}
        onBuiltinPresetTypeChange={state.setBuiltinPresetType}
      />
      <MultiSelect
        label={t`User groups for invitee`}
        placeholder={t`Optional`}
        data={userGroups.map((group) => {
          return { value: group.id, label: group.name };
        })}
        value={state.tagIds}
        onChange={state.setTagIds}
        disabled={userGroupsLoading}
      />
    </Stack>
  );
});
