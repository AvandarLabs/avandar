import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { DuckDbStatementErrors } from "@/clients/DuckDbClient/duckDbRawQuery/DuckDbStatementErrors";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { SqlEditor } from "@/components/sql/SqlEditor/SqlEditor";
import { useSqlDisplayCatalog } from "@/components/sql/sql-helpers/useSqlDisplayCatalog";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

function SqlField({ sql, workspaceId, onChange }: Readonly<{ sql: string; workspaceId: Workspace.Id; onChange: (query: { sql: string }) => void }>): ReactNode {
  const { t } = useLingui();
  const { catalog } = useSqlDisplayCatalog();
  const [draft, setDraft] = useState(sql);
  const [failure, setFailure] = useState<string | boolean>(false);
  const [pending, setPending] = useState(false);
  const save = useRef<typeof onChange | undefined>(onChange);
  useLayoutEffect(() => {
    save.current = onChange;
    return () => { save.current = undefined; };
  }, [onChange]);
  async function run(): Promise<void> {
    if (!DuckDbSqlAnalyzer.isSinglePlainQuery(draft) || DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(draft).kind === "mutating") {
      setFailure(t`Use a single statement that reads data, then try again.`);
      return;
    }
    setPending(true);
    setFailure(false);
    try {
      await WorkspaceQuerySession.runQuery({ workspaceId, rawSql: draft, includeStatementDiagnostics: true });
      save.current?.({ sql: draft });
    } catch (error) {
      Logger.error(error, { devMsg: "Running author-written chart SQL failed" });
      if (save.current) setFailure(DuckDbStatementErrors.getMessage(error, draft) || true);
    } finally {
      if (save.current) setPending(false);
    }
  }
  return <Stack gap="xs">
    <Text size="sm"><Trans>SQL</Trans></Text>
    <SqlEditor value={draft} onChange={next => { setDraft(next); setFailure(false); }} catalog={catalog} readOnly={pending} onEditorReady={view => view.contentDOM.setAttribute("aria-label", t`SQL`)} />
    {failure ? <Text role="alert" size="sm">{typeof failure === "string" ? failure : <Trans>This couldn't run. Check your SQL and try again.</Trans>}</Text> : null}
    <Button variant="default" loading={pending} disabled={!draft.trim()} onClick={run}><Trans>Run</Trans></Button>
  </Stack>;
}

/** Opens a SQL editor that validates the author's statement before saving it. */
export function AdvancedSql({ sql, baseQueryKey, onChange }: Readonly<{
  sql: string;
  /** Identifies the full saved question when its metadata can change independently of the SQL. */
  baseQueryKey?: string;
  onChange: (query: { sql: string }) => void;
}>): ReactNode {
  const { id: workspaceId } = useCurrentWorkspace();
  const [open, setOpen] = useState(false);
  return <Stack gap="xs">
    <Button variant="subtle" color="gray" aria-expanded={open} onClick={() => setOpen(!open)}><Trans>Advanced</Trans></Button>
    {open ? <SqlField key={JSON.stringify([workspaceId, sql, baseQueryKey])} workspaceId={workspaceId} sql={sql} onChange={onChange} /> : null}
  </Stack>;
}
