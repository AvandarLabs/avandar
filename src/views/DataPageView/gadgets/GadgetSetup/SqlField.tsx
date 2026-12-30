import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { DuckDbStatementErrors } from "@/clients/DuckDbClient/duckDbRawQuery/DuckDbStatementErrors";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { useSqlDisplayCatalog } from "@/components/sql/sql-helpers/useSqlDisplayCatalog";
import { SqlEditor } from "@/components/sql/SqlEditor/SqlEditor";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { Logger } from "@/utils/Logger";
import { SqlFieldError } from "./SqlFieldError";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type SqlFieldProps = Readonly<{
  sql: string;
  workspaceId: Workspace.Id;
  onChange: (
    query: { sql: string },
    columns?: readonly QueryResult.Column[],
  ) => void;
}>;

function useSqlDraft({ sql, workspaceId, onChange }: SqlFieldProps) {
  const { t } = useLingui();
  const [draft, setDraft] = useState(sql);
  const [failure, setFailure] = useState<string | boolean>(false);
  const [pending, setPending] = useState(false);
  const save = useRef<typeof onChange | undefined>(onChange);
  useLayoutEffect(() => {
    save.current = onChange;
    return () => {
      save.current = undefined;
    };
  }, [onChange]);
  async function run(): Promise<void> {
    if (
      !DuckDbSqlAnalyzer.isSinglePlainQuery(draft) ||
      DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(draft).kind === "mutating"
    ) {
      setFailure(t`Use a single statement that reads data, then try again.`);
      return;
    }
    setPending(true);
    setFailure(false);
    try {
      const result = await WorkspaceQuerySession.runQuery({
        workspaceId,
        rawSql: draft,
        includeStatementDiagnostics: true,
      });
      save.current?.({ sql: draft }, result?.columns);
    } catch (error) {
      Logger.error(error, {
        devMsg: "Running author-written chart SQL failed",
      });
      if (save.current) {
        setFailure(DuckDbStatementErrors.getMessage(error, draft) || true);
      }
    } finally {
      if (save.current) {
        setPending(false);
      }
    }
  }
  return { draft, setDraft, failure, setFailure, pending, run };
}

/** Edits and validates the SQL draft in AdvancedSql. */
export function SqlField({
  sql,
  workspaceId,
  onChange,
}: SqlFieldProps): ReactNode {
  const { t } = useLingui();
  const { catalog } = useSqlDisplayCatalog();
  const { draft, setDraft, failure, setFailure, pending, run } = useSqlDraft({
    sql,
    workspaceId,
    onChange,
  });
  return (
    <Stack gap="xs">
      <Text size="sm">
        <Trans>SQL</Trans>
      </Text>
      <SqlEditor
        value={draft}
        onChange={(draftSql) => {
          setDraft(draftSql);
          setFailure(false);
        }}
        catalog={catalog}
        readOnly={pending}
        onEditorReady={(view) => {
          return view.contentDOM.setAttribute("aria-label", t`SQL`);
        }}
      />
      <SqlFieldError failure={failure} />
      <Button
        variant="default"
        loading={pending}
        disabled={!draft.trim()}
        onClick={run}
      >
        <Trans>Run</Trans>
      </Button>
    </Stack>
  );
}
