import { msg } from "@lingui/core/macro";
import { APIClient } from "@/clients/APIClient";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { I18n } from "@lingui/core";
import type { ConnectorRelation } from "@sbfn/connectors/Connector";

function _buildTestAndSaveBody({
  workspaceId,
  values,
}: {
  workspaceId: string;
  values: PostgresConnectionFormValues;
}): { workspaceId: string } & PostgresConnectionFormValues {
  return {
    workspaceId,
    name: values.name,
    host: values.host,
    port: values.port,
    databaseName: values.databaseName,
    username: values.username,
    password: values.password,
    sslMode: values.sslMode,
  };
}

/**
 * Tests the submitted credentials by opening a live connection, and saves
 * them if that succeeds - there is no separate "test" step, the connection
 * succeeding is the proof.
 */
export async function testAndSavePostgresConnection(
  params: Readonly<{
    workspaceId: string;
    values: PostgresConnectionFormValues;
    i18n: I18n;
  }>,
): Promise<{ connectionId: string; relations: ConnectorRelation[] }> {
  const { workspaceId, values, i18n } = params;
  const jobId = JobProgressStore.startJob(i18n._(msg`Connecting to database`));
  try {
    JobProgressStore.updateJob(jobId, {
      status: "indeterminate",
      label: i18n._(msg`Connecting to database`),
      detail: i18n._(msg`Listing tables...`),
    });
    const result = await APIClient.post({
      route: "connectors/:connectorType/connections/test-and-save",
      pathParams: { connectorType: "postgres" },
      body: _buildTestAndSaveBody({ workspaceId, values }),
    });
    if ("error" in result) {
      JobProgressStore.failJob(jobId, result.error.message);
      throw Object.assign(new Error(result.error.message), {
        code: result.error.code,
      });
    }
    JobProgressStore.finishJob(jobId);
    return result;
  } catch (error) {
    if (!(error instanceof Error && "code" in error)) {
      JobProgressStore.failJob(
        jobId,
        error instanceof Error ? error.message : String(error),
      );
    }
    throw error;
  }
}
