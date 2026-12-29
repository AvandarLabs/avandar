import { where } from "@avandar/utils";
import { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { ConceptStatusClient } from "@/clients/ontology/ConceptStatusClient";
import { OfflineChatSchemaCache } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/fetchOfflineChatSchema/OfflineChatSchemaCache";
import { truncateSchemaForOffline } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/fetchOfflineChatSchema/truncateSchemaForOffline/truncateSchemaForOffline";
import { loadColumnCodes } from "@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { OfflineChatSchema } from "$/types/offlineChat.types";

const EMPTY_SCHEMA: OfflineChatSchema = {
  datasets: [],
  columns: [],
  concepts: [],
  conceptAttributes: [],
  conceptStatuses: [],
};

function _mapDatasets(
  options: Readonly<{
    rows: readonly Dataset.WithColumns[];
    codesByColumnId: ReadonlyMap<string, ColumnCodes.T>;
  }>,
): Pick<OfflineChatSchema, "datasets" | "columns"> {
  const { rows, codesByColumnId } = options;
  const datasets = rows.map((row) => {
    return { id: row.id, name: row.name };
  });
  const columns = rows.flatMap((row) => {
    return row.columns.map((column) => {
      const codes = codesByColumnId.get(column.id);
      return {
        dataset_id: row.id,
        name: column.name,
        data_type: column.dataType,
        ...(codes ? { codes: ColumnCodes.toContext(codes) } : {}),
      };
    });
  });
  return { datasets, columns };
}

function _mapConcepts(
  options: Readonly<{
    concepts: readonly Concept.T[];
    attributes: readonly ConceptAttribute.T[];
    statuses: readonly ConceptStatus.T[];
  }>,
): Pick<
  OfflineChatSchema,
  "concepts" | "conceptAttributes" | "conceptStatuses"
> {
  return {
    concepts: options.concepts.map((concept) => {
      return { id: concept.id, name: concept.name };
    }),
    conceptAttributes: options.attributes.map((attribute) => {
      return {
        id: attribute.id,
        concept_id: attribute.conceptId,
        name: attribute.name,
        is_array: attribute.isArray,
        data_type: attribute.dataType,
        ...(attribute.bucketGrain
          ? { bucket_grain: attribute.bucketGrain }
          : {}),
      };
    }),
    conceptStatuses: options.statuses.map((status) => {
      return {
        concept_id: status.conceptId,
        name: status.name,
        position: status.position,
      };
    }),
  };
}

/** Every attribute and status in the workspace, read together. */
async function _fetchConceptDetails(workspaceId: Workspace.Id): Promise<{
  attributes: ConceptAttribute.T[];
  statuses: ConceptStatus.T[];
}> {
  const [attributes, statuses] = await Promise.all([
    ConceptAttributeClient.getAll(where("workspace_id", "eq", workspaceId)),
    ConceptStatusClient.getAll(where("workspace_id", "eq", workspaceId)),
  ]);
  return { attributes, statuses };
}

/**
 * Loads workspace schema for offline prompts. Uses Supabase when online and
 * caches to sessionStorage; when offline uses the cache only.
 */
export async function fetchOfflineChatSchema(
  options: Readonly<{
    workspace: Workspace.T;
    openDatasetId?: string;
    navigatorOnLine: boolean;
  }>,
): Promise<OfflineChatSchema> {
  const cached = OfflineChatSchemaCache.read(options.workspace.id);

  if (options.navigatorOnLine) {
    try {
      const [datasetRows, concepts, codesByColumnId] = await Promise.all([
        DatasetClient.getAllDatasetsWithColumns(
          where("workspace_id", "eq", options.workspace.id),
        ),
        ConceptClient.getAll(where("workspace_id", "eq", options.workspace.id)),
        loadColumnCodes(options.workspace.id),
      ]);
      const conceptDetails =
        concepts.length === 0
          ? { attributes: [], statuses: [] }
          : await _fetchConceptDetails(options.workspace.id);
      const schema: OfflineChatSchema = {
        ..._mapDatasets({ rows: datasetRows, codesByColumnId }),
        ..._mapConcepts({ concepts, ...conceptDetails }),
      };
      OfflineChatSchemaCache.write(options.workspace.id, schema);
      return truncateSchemaForOffline(schema, options.openDatasetId);
    } catch {
      if (cached) {
        return truncateSchemaForOffline(cached, options.openDatasetId);
      }
    }
  }

  if (cached) {
    return truncateSchemaForOffline(cached, options.openDatasetId);
  }

  return EMPTY_SCHEMA;
}
