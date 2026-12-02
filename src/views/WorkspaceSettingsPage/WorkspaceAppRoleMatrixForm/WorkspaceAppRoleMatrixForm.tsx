import { matchLiteral } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { SegmentedControl, Stack } from "@mantine/core";
import { Permissions } from "$/models/Permissions/Permissions";
import { WorkspaceAppRoleMatrixTable } from "./WorkspaceAppRoleMatrixTable";
import type { AppTypeCellValue } from "./WorkspaceAppRoleMatrixRow";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { RESTRICTABLE_APPS } from "$/models/Permissions/PermissionsModule/RolesMatrixModule/preset-role-matrices";

type PresetType =
  | "global_admin"
  | "global_editor"
  | "global_viewer"
  | "custom";

/** Returns a localized display label for a role-matrix cell value. */
function useCellValueLabel(): (cell: AppTypeCellValue) => string {
  const { t } = useLingui();
  return (cell: AppTypeCellValue) => {
    return matchLiteral(cell, {
      none: t`None`,
      viewer: t`Viewer`,
      editor: t`Editor`,
      admin: t`Admin`,
    });
  };
}

/** Returns the localized preset-role segmented control options. */
function usePresetRoleData(): ReadonlyArray<{
  label: string;
  value: PresetType;
}> {
  const { t } = useLingui();
  return [
    { label: t`Global Admin`, value: "global_admin" },
    { label: t`Global Editor`, value: "global_editor" },
    { label: t`Global Viewer`, value: "global_viewer" },
    { label: t`Custom`, value: "custom" },
  ];
}

type Props = {
  rolesMatrix: UserAppRolesMatrix;
  onRolesMatrixChange: (nextRolesMatrix: UserAppRolesMatrix) => void;
  builtinPresetTypes: PresetType;
  onBuiltinPresetTypeChange: (nextPresetType: PresetType) => void;
  disabled?: boolean;
};

/**
 * Renders a per-app role matrix editor with preset selection.
 * Use it, for example, when editing a workspace role group's app access.
 */
export function WorkspaceAppRoleMatrixForm(props: Props): JSX.Element {
  const presetRoleData = usePresetRoleData();
  const appTypeCellValueToLabel = useCellValueLabel();
  const onPresetChange = (value: string): void => {
    const presetType = value as PresetType;
    props.onBuiltinPresetTypeChange(presetType);
    if (presetType !== "custom") {
      props.onRolesMatrixChange(
        Permissions.RolesMatrix.roleMatrixFromPresetType(presetType),
      );
    }
  };
  const onSelectCell = (
    app: (typeof RESTRICTABLE_APPS)[number],
    cell: AppTypeCellValue,
  ): void => {
    props.onBuiltinPresetTypeChange("custom");
    props.onRolesMatrixChange({
      ...props.rolesMatrix,
      [app]: cell === "none" ? undefined : cell,
    });
  };
  return (
    <Stack gap="md">
      <SegmentedControl
        data={[...presetRoleData]}
        value={props.builtinPresetTypes}
        onChange={onPresetChange}
        disabled={props.disabled}
        fullWidth
      />
      <WorkspaceAppRoleMatrixTable
        rolesMatrix={props.rolesMatrix}
        disabled={props.disabled}
        appTypeCellValueToLabel={appTypeCellValueToLabel}
        onSelectCell={onSelectCell}
      />
    </Stack>
  );
}
