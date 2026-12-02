import { Radio, Table, Text } from "@mantine/core";
import { appLabel } from "$/copy/appLabel";
import type {
  RoleLevel,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions";
import type { RESTRICTABLE_APPS } from "$/models/Permissions/PermissionsModule/RolesMatrixModule/preset-role-matrices";
import type { ReactNode } from "react";

/** Role level assignable to a single app in the role matrix, or `"none"`. */
export type AppTypeCellValue = RoleLevel | "none";

/** Ordered radio options rendered for each app row in the role matrix. */
export const CELL_OPTIONS: readonly AppTypeCellValue[] = [
  "none",
  "viewer",
  "editor",
  "admin",
] as const;

type RestrictableApp = (typeof RESTRICTABLE_APPS)[number];

type Props = {
  app: RestrictableApp;
  rolesMatrix: UserAppRolesMatrix;
  disabled?: boolean;
  appTypeCellValueToLabel: (cell: AppTypeCellValue) => string;
  onSelectCell: (app: RestrictableApp, cell: AppTypeCellValue) => void;
};

/** Renders a single app row with role radio buttons in the role matrix. */
export function WorkspaceAppRoleMatrixRow({
  app,
  rolesMatrix,
  disabled,
  appTypeCellValueToLabel,
  onSelectCell,
}: Props): ReactNode {
  const appTypeRole = rolesMatrix[app] ?? "none";
  return (
    <Table.Tr>
      <Table.Td>
        <Text size="sm" fw={500}>
          {appLabel(app)}
        </Text>
      </Table.Td>
      {CELL_OPTIONS.map((cell) => {
        return (
          <Table.Td key={cell} ta="center">
            <Radio
              checked={appTypeRole === cell}
              onChange={() => {
                onSelectCell(app, cell);
              }}
              disabled={disabled}
              aria-label={`${appLabel(app)} ${appTypeCellValueToLabel(cell)}`}
            />
          </Table.Td>
        );
      })}
    </Table.Tr>
  );
}
