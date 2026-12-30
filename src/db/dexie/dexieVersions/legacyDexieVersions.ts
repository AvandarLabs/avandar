import { clearOpfs } from "@avandar/browser-utils";
import { prop } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { deleteObsoleteIndexedDBs } from "@/db/dexie/deleteObsoleteIndexedDBs";
import { Logger } from "@/utils/Logger";
import { AvaDexieVersionManager, avaDexieDb } from "./avaDexieDatabase";

const db = avaDexieDb;

/** Historical Dexie versions v1 through v7, registered in order before v8+. */
export const LEGACY_DEXIE_VERSIONS = [
  AvaDexieVersionManager.defineVersion<1>({
    db,
    version: 1,
    models: { LocalDatasetEntry: { primaryKey: "datasetId" } },
  }),

  AvaDexieVersionManager.defineVersion<2>({
    db,
    version: 2,
    models: {
      LocalDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["userId", "workspaceId"],
      },
    },

    // Going for a full reset of all data. This should not be common,
    // but it's safe right now since we have not launched the platform yet.
    upgrader: async (tx) => {
      // clear the local dataset entry table
      await tx.table("LocalDatasetEntry").clear();
      await clearOpfs();

      // delete all datasets from the backend. We should try to never do backend
      // operations in a local database upgrade (because it is not idempotent.
      // When a user upgardes the database in a different browser, this will run
      // again). But this is safe right now because we have not launched the
      // platform yet.
      const { data: datasets } = await AvaSupabase.db()
        .from("datasets")
        .select("*")
        .throwOnError();
      const datasetIds = datasets.map(prop("id"));
      await AvaSupabase.db().from("datasets").delete().in("id", datasetIds);
    },
  }),

  AvaDexieVersionManager.defineVersion<3>({
    db,
    version: 3,
    models: {
      LocalDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["userId", "workspaceId"],
      },
      LocalPublicDataset: {
        primaryKey: "datasetId",
      },
    },

    upgrader: async () => {},
  }),

  /**
   * Adds a secondary index on `dashboardId` for `LocalPublicDataset` so
   * filters and upserts can target that column without full-table scans.
   */
  AvaDexieVersionManager.defineVersion<4>({
    db,
    version: 4,
    models: {
      LocalDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["userId", "workspaceId"],
      },
      LocalPublicDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["dashboardId"],
      },
    },

    upgrader: async () => {},
  }),

  AvaDexieVersionManager.defineVersion<5>({
    db,
    version: 5,
    models: {
      LocalDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["userId", "workspaceId"],
      },
      LocalPublicDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["dashboardId"],
      },
      ConsentAuditEntry: {
        primaryKey: "id",
        columnsToIndex: [
          "workspaceId",
          "userId",
          "timestamp",
          "context",
          "decision",
        ],
      },
      ClarificationAuditEntry: {
        primaryKey: "id",
        columnsToIndex: ["workspaceId", "timestamp", "outcome", "turnNumber"],
      },
    },

    upgrader: async () => {},
  }),

  /**
   * Removes retired feature tables and deletes their older standalone
   * databases. Planning data is intentionally discarded.
   */
  AvaDexieVersionManager.defineVersion<7>({
    db,
    version: 7,
    models: {
      LocalDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["userId", "workspaceId"],
      },
      LocalPublicDataset: {
        primaryKey: "datasetId",
        columnsToIndex: ["dashboardId"],
      },
      ConsentAuditEntry: {
        primaryKey: "id",
        columnsToIndex: [
          "workspaceId",
          "userId",
          "timestamp",
          "context",
          "decision",
        ],
      },
      ClarificationAuditEntry: {
        primaryKey: "id",
        columnsToIndex: ["workspaceId", "timestamp", "outcome", "turnNumber"],
      },
    },

    upgrader: () => {
      // Deliberately not awaited. `deleteObsoleteIndexedDBs` deletes *other*
      // IndexedDB databases, so awaiting it suspends this upgrader on a task
      // that is outside the version-change transaction. The browser then
      // auto-commits the transaction early and silently drops every schema
      // change belonging to a later version, leaving the database stamped
      // with the newest version number but carrying an older shape.
      void deleteObsoleteIndexedDBs().catch((error: unknown) => {
        // Detached work cannot fail the upgrade, and an unhandled rejection
        // here would surface as a spurious app-level error.
        Logger.error("Failed to delete obsolete IndexedDB databases", error);
      });
    },
  }),
] as const;
