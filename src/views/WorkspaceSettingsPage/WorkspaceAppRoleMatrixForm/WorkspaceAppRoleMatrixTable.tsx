import { useLingui } from "@lingui/react/macro";
import { Table, Text } from "@mantine/core";
import { RESTRICTABLE_APPS } from "$/models/Permissions/PermissionsModule/RolesMatrixModule/preset-role-matrices";
import {
  CELL_OPTIONS,
  WorkspaceAppRoleMatrixRow,
} from "./WorkspaceAppRoleMatrixRow";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { AppTypeCellValue } from "./WorkspaceAppRoleMatrixRow";
import type { ReactNode } from "react";

type Props = {
  rolesMatrix: UserAppRolesMatrix;
  disabled?: boolean;
  appTypeCellValueToLabel: (cell: AppTypeCellValue) => string;
  onSelectCell: (
    app: (typeof RESTRICTABLE_APPS)[number],
    cell: AppTypeCellValue,
  ) => void;
};

/** Renders the per-app role radio matrix table. */
export function WorkspaceAppRoleMatrixTable({
  rolesMatrix,
  disabled,
  appTypeCellValueToLabel,
  onSelectCell,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Table withTableBorder withColumnBorders>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{t`App`}</Table.Th>
          {CELL_OPTIONS.map((cell) => {
            return (
              <Table.Th key={cell} ta="center">
                <Text size="sm">{appTypeCellValueToLabel(cell)}</Text>
              </Table.Th>
            );
          })}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {RESTRICTABLE_APPS.map((app) => {
          return (
            <WorkspaceAppRoleMatrixRow
              key={app}
              app={app}
              rolesMatrix={rolesMatrix}
              disabled={disabled}
              appTypeCellValueToLabel={appTypeCellValueToLabel}
              onSelectCell={onSelectCell}
            />
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
