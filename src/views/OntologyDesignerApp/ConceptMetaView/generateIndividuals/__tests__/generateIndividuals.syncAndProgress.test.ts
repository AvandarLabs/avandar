/**
 * Tests for diffing, upserting, staleness flagging, progress reporting, and
 * label-rule validation in `generateIndividuals`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import {
  CONCEPT_ID,
  EXTERNAL_ID_COLUMN_ID,
  makeConcept,
  makeDatasetColumn,
  NAME_COLUMN_ID,
  WORKSPACE_ID,
} from "@/views/OntologyDesignerApp/ConceptMetaView/generateIndividuals/__tests__/generateIndividuals.fixtures";
import { generateIndividuals } from "@/views/OntologyDesignerApp/ConceptMetaView/generateIndividuals/generateIndividuals";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { IndividualId } from "$/models/ontology/Individual/Individual.types";

const {
  runQueryMock,
  forEachQueryPageMock,
  getAllDatasetColumnsMock,
  bulkInsertMock,
  getAllIndividualsMock,
} = vi.hoisted(() => {
  return {
    runQueryMock: vi.fn(),
    forEachQueryPageMock: vi.fn(),
    getAllDatasetColumnsMock: vi.fn(),
    bulkInsertMock: vi.fn(),
    getAllIndividualsMock: vi.fn(),
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { forEachQueryPage: forEachQueryPageMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getAllDatasetColumnsMock } };
});
vi.mock("@/clients/ontology/IndividualClient", () => {
  return {
    IndividualClient: {
      getAll: getAllIndividualsMock,
      crudFunctions: { bulkInsert: bulkInsertMock },
    },
  };
});

function _mockSinglePage(
  data: Array<{ external_id: string; name: string }>,
): void {
  forEachQueryPageMock.mockImplementation(
    async (options: {
      callback: (page: {
        data: Array<{ external_id: string; name: string }>;
        numRows: number;
        totalRows: number;
        totalPages: number;
        pageNum: number;
        nextPage: number | undefined;
        prevPage: number | undefined;
      }) => Promise<void>;
    }) => {
      await options.callback({
        data,
        numRows: data.length,
        totalRows: data.length,
        totalPages: 1,
        pageNum: 0,
        nextPage: undefined,
        prevPage: undefined,
      });
      return { numPages: 1, numRows: data.length };
    },
  );
}

describe("generateIndividuals sync and progress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAllDatasetColumnsMock.mockResolvedValue([
      makeDatasetColumn(EXTERNAL_ID_COLUMN_ID, "person_id"),
      makeDatasetColumn(NAME_COLUMN_ID, "full_name"),
    ]);
    forEachQueryPageMock.mockResolvedValue({ numPages: 0, numRows: 0 });
    runQueryMock.mockResolvedValue({ data: [], fields: [], numRows: 0 });
    getAllIndividualsMock.mockResolvedValue([]);
  });

  afterEach(() => {
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  it("never includes id, status_id, assigned_to, created_at, or updated_at in an upsert payload", async () => {
    _mockSinglePage([{ external_id: "ext-1", name: "Jane Doe" }]);

    await generateIndividuals(makeConcept());

    expect(bulkInsertMock).toHaveBeenCalledTimes(1);
    const [{ data }] = bulkInsertMock.mock.calls[0]!;
    (data as Array<Record<string, unknown>>).forEach((row) => {
      expect(row).not.toHaveProperty("id");
      expect(row).not.toHaveProperty("status_id");
      expect(row).not.toHaveProperty("assigned_to");
      expect(row).not.toHaveProperty("created_at");
      expect(row).not.toHaveProperty("updated_at");
    });
  });

  it("skips the upsert entirely when every staged row is unchanged", async () => {
    getAllIndividualsMock.mockResolvedValue([
      {
        id: uuid<IndividualId>(),
        workspaceId: WORKSPACE_ID,
        conceptId: CONCEPT_ID,
        externalId: "ext-1",
        name: "Jane Doe",
        statusId: uuid<ConceptStatus.Id>(),
        assignedTo: undefined,
        missingFromSourceAt: undefined,
        createdAt: "2026-08-19T00:00:00.000Z",
        updatedAt: "2026-08-19T00:00:00.000Z",
      },
    ]);
    _mockSinglePage([{ external_id: "ext-1", name: "Jane Doe" }]);

    await generateIndividuals(makeConcept());

    expect(bulkInsertMock).not.toHaveBeenCalled();
  });

  it("flags an individual absent from every staged page as missing from source", async () => {
    getAllIndividualsMock.mockResolvedValue([
      {
        id: uuid<IndividualId>(),
        workspaceId: WORKSPACE_ID,
        conceptId: CONCEPT_ID,
        externalId: "ext-gone",
        name: "Ghost Record",
        statusId: uuid<ConceptStatus.Id>(),
        assignedTo: undefined,
        missingFromSourceAt: undefined,
        createdAt: "2026-08-19T00:00:00.000Z",
        updatedAt: "2026-08-19T00:00:00.000Z",
      },
    ]);
    forEachQueryPageMock.mockResolvedValue({ numPages: 0, numRows: 0 });

    await generateIndividuals(makeConcept());

    expect(bulkInsertMock).toHaveBeenCalledTimes(1);
    const [{ data }] = bulkInsertMock.mock.calls[0]!;
    expect(data).toEqual([
      expect.objectContaining({
        external_id: "ext-gone",
        missing_from_source_at: expect.any(String),
      }),
    ]);
  });

  it("finishes its progress job after a successful sync", async () => {
    forEachQueryPageMock.mockResolvedValue({ numPages: 0, numRows: 0 });

    await generateIndividuals(makeConcept());

    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });

  it("fails its progress job, keeping the error message, when the sync throws", async () => {
    forEachQueryPageMock.mockRejectedValue(new Error("upsert exploded"));

    await expect(generateIndividuals(makeConcept())).rejects.toThrow(
      "upsert exploded",
    );

    const jobs = JobProgressStore.getAllJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.entry).toMatchObject({
      status: "error",
      message: "upsert exploded",
    });
  });

  it("reports determinate progress using the staged page's position and total", async () => {
    let observedEntry: unknown;
    forEachQueryPageMock.mockImplementation(
      async (options: {
        callback: (page: {
          data: Array<{ external_id: string; name: string }>;
          numRows: number;
          totalRows: number;
          totalPages: number;
          pageNum: number;
          nextPage: number | undefined;
          prevPage: number | undefined;
        }) => Promise<void>;
      }) => {
        await options.callback({
          data: [{ external_id: "ext-1", name: "Jane Doe" }],
          numRows: 1,
          totalRows: 1,
          totalPages: 3,
          pageNum: 1,
          nextPage: 2,
          prevPage: 0,
        });
        const [job] = JobProgressStore.getAllJobs();
        observedEntry = job?.entry;
        return { numPages: 1, numRows: 1 };
      },
    );

    await generateIndividuals(makeConcept());

    expect(observedEntry).toMatchObject({
      status: "determinate",
      current: 2,
      total: 3,
    });
  });

  // The label names each record with one value. A label whose mapping names
  // no rule cannot pick one, so the sync fails rather than guessing.
  it("refuses to sync a case type whose label names no value rule", async () => {
    const concept = makeConcept();
    const attributes = concept.attributes.map((attribute) => {
      return attribute.isLabel && attribute.mapping.type === "dataset_column"
        ? {
            ...attribute,
            mapping: { ...attribute.mapping, valuePickerRuleType: undefined },
          }
        : attribute;
    });

    await expect(
      generateIndividuals({ ...concept, attributes }),
    ).rejects.toThrow(/label attribute .full_name.*names no value rule/i);
  });
});
