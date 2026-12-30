import type { DexieCrudModelSpec } from "@/clients/dexie/DexieCrudClient/DexieCrudClient.types";
import type { LegacyLocalDatasetEntryModel } from "@/models/Legacy_LocalDatasetEntry/Legacy_LocalDatasetEntry.types";
import type { LocalDatasetModel } from "@/models/LocalDataset/LocalDataset.types";
import type {
  LocalPublicDataset,
  LocalPublicDatasetModel,
} from "@/models/LocalPublicDataset/LocalPublicDataset.types";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { RelationCacheEntryModel } from "@/models/RelationCacheEntry/RelationCacheEntry.types";
import type { RelationCachePayloadModel } from "@/models/RelationCachePayload/RelationCachePayload.types";

type LegacyLocalPublicDatasetRow = Omit<LocalPublicDataset, "dataPageId"> & {
  dashboardId: LocalPublicDataset["dataPageId"];
};

/**
 * The public snapshot cache as every version up to v11 has it, with the key
 * `dashboardId`. Remove it together with v11.
 */
type LegacyLocalPublicDatasetModel = DexieCrudModelSpec<{
  modelName: "LocalPublicDataset";
  primaryKey: ["dashboardId", "datasetId"];
  primaryKeyType: [
    LegacyLocalPublicDatasetRow["dashboardId"],
    LegacyLocalPublicDatasetRow["datasetId"],
  ];
  dbTypes: {
    DBRead: LegacyLocalPublicDatasetRow;
    DBUpdate: Partial<LegacyLocalPublicDatasetRow>;
  };
  modelTypes: {
    Read: LegacyLocalPublicDatasetRow;
    Update: Partial<LegacyLocalPublicDatasetRow>;
  };
}>;

/**
 * Versioned table schemas registered on `AvaDexieVersionManager` in
 * `dexieVersions`.
 */
export type AvaDexieSchemas = {
  v1: { version: 1; models: [LegacyLocalDatasetEntryModel] };
  v2: { version: 2; models: [LocalDatasetModel] };
  v3: {
    version: 3;
    models: [LocalDatasetModel, LegacyLocalPublicDatasetModel];
  };
  v4: {
    version: 4;
    models: [LocalDatasetModel, LegacyLocalPublicDatasetModel];
  };
  v5: {
    version: 5;
    models: [
      LocalDatasetModel,
      LegacyLocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
    ];
  };
  v7: {
    version: 7;
    models: [
      LocalDatasetModel,
      LegacyLocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
    ];
  };
  v8: {
    version: 8;
    models: [
      LocalDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
    ];
  };
  v9: {
    version: 9;
    models: [
      LocalDatasetModel,
      LegacyLocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
    ];
  };
  v10: {
    version: 10;
    models: [
      LocalDatasetModel,
      LegacyLocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
      RelationCacheEntryModel,
      RelationCachePayloadModel,
    ];
  };
  v11: {
    version: 11;
    models: [
      LocalDatasetModel,
      LegacyLocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
      RelationCacheEntryModel,
      RelationCachePayloadModel,
    ];
  };
  v12: {
    version: 12;
    models: [
      LocalDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
      RelationCacheEntryModel,
      RelationCachePayloadModel,
    ];
  };
  v13: {
    version: 13;
    models: [
      LocalDatasetModel,
      LocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
      RelationCacheEntryModel,
      RelationCachePayloadModel,
    ];
  };
};
