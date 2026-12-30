import { Trans } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { useState } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { SqlField } from "./SqlField";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

/**
 * Opens a SQL editor that validates the author's statement before saving it.
 */
export function AdvancedSql({
  sql,
  baseQueryKey,
  onChange,
}: Readonly<{
  sql: string;
  /**
   * Identifies the full saved question when its metadata can change
   * independently of the SQL.
   */
  baseQueryKey?: string;
  onChange: (
    query: { sql: string },
    columns?: readonly QueryResult.Column[],
  ) => void;
}>): ReactNode {
  const { id: workspaceId } = useCurrentWorkspace();
  const [open, setOpen] = useState(false);
  return (
    <Stack gap="xs">
      <Button
        variant="subtle"
        color="gray"
        aria-expanded={open}
        onClick={() => {
          return setOpen(!open);
        }}
      >
        <Trans>Advanced</Trans>
      </Button>
      {open ? (
        <SqlField
          key={JSON.stringify([workspaceId, sql, baseQueryKey])}
          workspaceId={workspaceId}
          sql={sql}
          onChange={onChange}
        />
      ) : null}
    </Stack>
  );
}
