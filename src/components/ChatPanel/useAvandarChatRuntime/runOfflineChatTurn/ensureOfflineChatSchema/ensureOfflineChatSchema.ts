import { propEq } from "@avandar/utils";
import type { OfflineChatSchema } from "$/types/offlineChat.types";

/**
 * When the session schema cache is empty offline, still allow repair if the
 * user has a dataset open in Data Explorer.
 */
export function ensureOfflineChatSchema(options: {
  schema: OfflineChatSchema;
  openDatasetId?: string;
}): OfflineChatSchema {
  const openDatasetId = options.openDatasetId?.trim();
  if (!openDatasetId) {
    return options.schema;
  }

  const hasOpen = options.schema.datasets.some(propEq("id", openDatasetId));
  if (hasOpen) {
    return options.schema;
  }

  const columns = options.schema.columns.filter(
    propEq("dataset_id", openDatasetId),
  );

  return {
    datasets: [
      ...options.schema.datasets,
      { id: openDatasetId, name: openDatasetId },
    ],
    columns,
    concepts: options.schema.concepts ?? [],
    conceptAttributes: options.schema.conceptAttributes ?? [],
    conceptStatuses: options.schema.conceptStatuses ?? [],
  };
}
