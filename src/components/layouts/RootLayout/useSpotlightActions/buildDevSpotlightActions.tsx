import { clearOpfs } from "@avandar/browser-utils";
import { t } from "@lingui/core/macro";
import { modals } from "@mantine/modals";
import { IconDatabase, IconTrash } from "@tabler/icons-react";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { Logger } from "@/utils/Logger";
import { notifySuccess } from "@/utils/notifications/notify";
import type { SpotlightActionGroupData } from "@mantine/spotlight";

async function _deleteLocalData(): Promise<void> {
  await AvaDexie.deleteDatabase();
  await clearOpfs();
  notifySuccess({
    title: t`Local data deleted`,
    message: t`All local Avandar data has been deleted. Please refresh the page.`,
  });
}

async function _listDuckDbTables(): Promise<void> {
  const relationNames = await DuckDbClient.getTableOrViewNames();
  Logger.log("Relation names", relationNames.join("; "));
  notifySuccess({
    title: t`Check the console`,
    message: t`DuckDB tables and views have been printed to the console.`,
  });
}

async function _listOpfsFiles(): Promise<void> {
  const root = await navigator.storage.getDirectory();
  const fileNames: string[] = [];
  for await (const entry of root.values()) {
    fileNames.push(entry.name);
  }
  Logger.log("OPFS files", fileNames.join("; "));
  notifySuccess({
    title: t`Check the console`,
    message: t`DuckDB tables have been printed to the console.`,
  });
}

async function _showDuckDbSchemaModal(): Promise<void> {
  const { DevDuckDbTableSchemaView } =
    await import("@/components/spotlight-modals/DevDuckDbTableSchemaView/DevDuckDbTableSchemaView");
  modals.open({
    title: "Dev: Show DuckDB schemas",
    children: <DevDuckDbTableSchemaView />,
    size: "80%",
  });
}

/** Builds dev-only spotlight commands for local storage inspection. */
export function buildDevSpotlightActions(): SpotlightActionGroupData[] {
  if (!import.meta.env.DEV) {
    return [];
  }
  return [
    {
      group: "Dev Actions",
      actions: [
        {
          id: "delete-local-data",
          label: "Delete local data",
          description:
            "Delete all local Avandar data from the browser (IndexedDB and DuckDB)",
          leftSection: <IconTrash size={24} stroke={1.5} />,
          onClick: _deleteLocalData,
        },
        {
          id: "list-duckdb-tables",
          label: "List DuckDB tables and views",
          description: "List all DuckDB tables",
          leftSection: <IconTrash size={24} stroke={1.5} />,
          onClick: _listDuckDbTables,
        },
        {
          id: "list-opfs-files",
          label: "List OPFS files",
          description: "List all OPFS files",
          leftSection: <IconTrash size={24} stroke={1.5} />,
          onClick: _listOpfsFiles,
        },
        {
          id: "show-duckdb-schema",
          label: "Show DuckDB schemas",
          description: "Show the schema of the DuckDB database",
          leftSection: <IconDatabase size={24} stroke={1.5} />,
          onClick: _showDuckDbSchemaModal,
        },
      ],
    },
  ];
}
