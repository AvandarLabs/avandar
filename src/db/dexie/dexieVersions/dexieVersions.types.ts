import type { LegacyLocalDatasetEntryModel } from "@/models/Legacy_LocalDatasetEntry/Legacy_LocalDatasetEntry.types";
import type { LocalDatasetModel } from "@/models/LocalDataset/LocalDataset.types";
import type { LocalPublicDatasetModel } from "@/models/LocalPublicDataset/LocalPublicDataset.types";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";
import type { ConsentAuditEntry } from "@/models/privacy/ConsentAuditEntry/ConsentAuditEntry";
import type { RelationCacheEntryModel } from "@/models/RelationCacheEntry/RelationCacheEntry.types";
import type { RelationCachePayloadModel } from "@/models/RelationCachePayload/RelationCachePayload.types";

/**
 * Versioned table schemas registered on `AvaDexieVersionManager` in
 * `dexieVersions`.
 */
export type AvaDexieSchemas = {
  v1: { version: 1; models: [LegacyLocalDatasetEntryModel] };
  v2: { version: 2; models: [LocalDatasetModel] };
  v3: { version: 3; models: [LocalDatasetModel, LocalPublicDatasetModel] };
  v4: { version: 4; models: [LocalDatasetModel, LocalPublicDatasetModel] };
  v5: {
    version: 5;
    models: [
      LocalDatasetModel,
      LocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
    ];
  };
  v7: {
    version: 7;
    models: [
      LocalDatasetModel,
      LocalPublicDatasetModel,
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
      LocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
    ];
  };
  v10: {
    version: 10;
    models: [
      LocalDatasetModel,
      LocalPublicDatasetModel,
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
      LocalPublicDatasetModel,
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
      LocalPublicDatasetModel,
      ConsentAuditEntry.Model,
      ClarificationAuditEntry.Model,
      RelationCacheEntryModel,
      RelationCachePayloadModel,
    ];
  };
};
