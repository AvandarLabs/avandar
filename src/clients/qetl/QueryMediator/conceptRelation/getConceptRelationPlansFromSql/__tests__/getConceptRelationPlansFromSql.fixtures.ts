/** Shared mocks and fixtures for `getConceptRelationPlansFromSql` tests. */

import { vi } from "vitest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

export const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;
export const OTHER_CONCEPT_ID =
  "dddddddd-4444-4444-8444-dddddddddddd" as Concept.Id;
export const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
export const WORKSPACE_ID = "eeeeeeee-5555-4555-8555-eeeeeeeeeeee";
export const ACTIVE_STATUS_ID = "11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const RULED_OUT_STATUS_ID = "22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const {
  conceptAttributeGetAllMock,
  getAllAttributeMappingsMock,
  datasetColumnGetAllMock,
  individualGetAllMock,
  conceptStatusGetAllMock,
} = vi.hoisted(() => {
  return {
    conceptAttributeGetAllMock: vi.fn(),
    getAllAttributeMappingsMock: vi.fn(),
    datasetColumnGetAllMock: vi.fn(),
    individualGetAllMock: vi.fn(),
    conceptStatusGetAllMock: vi.fn(),
  };
});

vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      getAll: conceptAttributeGetAllMock,
      getAllAttributeMappings: getAllAttributeMappingsMock,
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: datasetColumnGetAllMock } };
});

vi.mock("@/clients/ontology/IndividualClient", () => {
  return { IndividualClient: { getAll: individualGetAllMock } };
});

vi.mock("@/clients/ontology/ConceptStatusClient", () => {
  return { ConceptStatusClient: { getAll: conceptStatusGetAllMock } };
});

export const IDENTIFIER_ATTRIBUTE = {
  __type: "ConceptAttribute",
  id: "attr-person-id" as ConceptAttribute.Id,
  conceptId: CONCEPT_ID,
  workspaceId: WORKSPACE_ID,
  name: "person_id",
  description: undefined,
  createdAt: "2026-08-19T00:00:00Z",
  updatedAt: "2026-08-19T00:00:00Z",
  dataType: "varchar",
  mappingType: "dataset_column",
  isLabel: false,
  isIdentifier: true,
  allowManualEdit: false,
  isArray: false,
} as ConceptAttribute.T;

export const IDENTIFIER_MAPPING = {
  id: "map-person-id",
  workspaceId: WORKSPACE_ID,
  type: "dataset_column",
  conceptAttributeId: IDENTIFIER_ATTRIBUTE.id,
  valuePickerRuleType: "first",
  datasetId: DATASET_ID,
  datasetColumnId: "col-person-id",
  createdAt: "2026-08-19T00:00:00Z",
  updatedAt: "2026-08-19T00:00:00Z",
} as DatasetColumnMapping;

export const IDENTIFIER_COLUMN = {
  id: "col-person-id",
  name: "person_id",
  datasetId: DATASET_ID,
} as DatasetColumn.T;

export const TEMPERATURE_ATTRIBUTE = {
  ...IDENTIFIER_ATTRIBUTE,
  id: "attr-temperature" as ConceptAttribute.Id,
  name: "temperature per month",
  dataType: "double",
  isIdentifier: false,
  isArray: true,
  bucketGrain: "month",
} as ConceptAttribute.T;

export const TEMPERATURE_MAPPING = {
  ...IDENTIFIER_MAPPING,
  id: "map-temperature",
  conceptAttributeId: TEMPERATURE_ATTRIBUTE.id,
  valuePickerRuleType: "avg",
  datasetColumnId: "col-temperature",
  bucketColumnId: "col-visit-date",
} as DatasetColumnMapping;

export const TEMPERATURE_COLUMN = {
  id: "col-temperature",
  name: "temperature",
  datasetId: DATASET_ID,
  dataType: "double",
} as DatasetColumn.T;

export const VISIT_DATE_COLUMN = {
  id: "col-visit-date",
  name: "visit_date",
  datasetId: DATASET_ID,
  dataType: "date",
} as DatasetColumn.T;

/** An allowlist that permits the fixture concept and its dataset. */
export function createPermissiveAllowlist(): {
  getAllowedConceptIds: () => Promise<Concept.Id[]>;
  getAllowedDatasetIds: () => Promise<Dataset.Id[]>;
} {
  return {
    getAllowedConceptIds: async () => {
      return [CONCEPT_ID];
    },
    getAllowedDatasetIds: async () => {
      return [DATASET_ID];
    },
  };
}

/** Resets every concept-planner client mock to fixture defaults. */
export function resetConceptPlanMocks(): void {
  vi.clearAllMocks();
  conceptAttributeGetAllMock.mockResolvedValue([IDENTIFIER_ATTRIBUTE]);
  getAllAttributeMappingsMock.mockResolvedValue([IDENTIFIER_MAPPING]);
  datasetColumnGetAllMock.mockResolvedValue([IDENTIFIER_COLUMN]);
  individualGetAllMock.mockResolvedValue([
    { id: "ind-1", externalId: "p1", statusId: ACTIVE_STATUS_ID },
    { id: "ind-2", externalId: "p2", statusId: RULED_OUT_STATUS_ID },
  ]);
  conceptStatusGetAllMock.mockResolvedValue([
    { id: ACTIVE_STATUS_ID, name: "Active" },
    { id: RULED_OUT_STATUS_ID, name: "Ruled out" },
  ]);
}

export {
  conceptAttributeGetAllMock,
  conceptStatusGetAllMock,
  datasetColumnGetAllMock,
  getAllAttributeMappingsMock,
  individualGetAllMock,
};
