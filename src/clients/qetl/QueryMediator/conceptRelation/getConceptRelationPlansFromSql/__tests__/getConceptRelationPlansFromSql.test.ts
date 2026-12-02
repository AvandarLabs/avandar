/** Tests for the concept relation allowlist and expansion. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_STATUS_ID,
  CONCEPT_ID,
  conceptAttributeGetAllMock,
  conceptStatusGetAllMock,
  createPermissiveAllowlist,
  DATASET_ID,
  datasetColumnGetAllMock,
  getAllAttributeMappingsMock,
  IDENTIFIER_ATTRIBUTE,
  IDENTIFIER_COLUMN,
  IDENTIFIER_MAPPING,
  individualGetAllMock,
  OTHER_CONCEPT_ID,
  resetConceptPlanMocks,
  TEMPERATURE_ATTRIBUTE,
  TEMPERATURE_COLUMN,
  TEMPERATURE_MAPPING,
  VISIT_DATE_COLUMN,
} from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/__tests__/getConceptRelationPlansFromSql.fixtures";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";

beforeEach(() => {
  resetConceptPlanMocks();
});

describe("getConceptRelationPlansFromSql", () => {
  it("reads nothing at all for a statement that names no concept", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");
    const allowlist = createPermissiveAllowlist();
    const getAllowedConceptIds = vi.fn(allowlist.getAllowedConceptIds);

    const plans = await getConceptRelationPlansFromSql({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      allowlist: { ...allowlist, getAllowedConceptIds },
    });

    expect(plans).toEqual([]);
    expect(getAllowedConceptIds).not.toHaveBeenCalled();
    expect(conceptAttributeGetAllMock).not.toHaveBeenCalled();
    expect(individualGetAllMock).not.toHaveBeenCalled();
    expect(conceptStatusGetAllMock).not.toHaveBeenCalled();
  });

  it("fetches the date column a per-month field groups its rows by", async () => {
    conceptAttributeGetAllMock.mockResolvedValue([
      IDENTIFIER_ATTRIBUTE,
      TEMPERATURE_ATTRIBUTE,
    ]);
    getAllAttributeMappingsMock.mockResolvedValue([
      IDENTIFIER_MAPPING,
      TEMPERATURE_MAPPING,
    ]);
    datasetColumnGetAllMock.mockImplementation(
      async (filter: { where: { id: { in: readonly string[] } } }) => {
        return [
          IDENTIFIER_COLUMN,
          TEMPERATURE_COLUMN,
          VISIT_DATE_COLUMN,
        ].filter((column) => {
          return filter.where.id.in.includes(column.id);
        });
      },
    );
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    const plans = await getConceptRelationPlansFromSql({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      allowlist: createPermissiveAllowlist(),
    });

    expect(
      plans[0]?.attributeColumns.find((column) => {
        return column.attributeName === "temperature per month";
      }),
    ).toMatchObject({
      kind: "dataset_column",
      valueShape: "bucketed_list",
      bucketGrain: "month",
      bucketColumnName: "visit_date",
    });
  });

  it("plans a concept the caller is allowed to read", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    const plans = await getConceptRelationPlansFromSql({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      allowlist: createPermissiveAllowlist(),
    });

    expect(plans).toHaveLength(1);
    expect(plans[0]?.ref).toEqual({ kind: "concept", id: CONCEPT_ID });
    expect(plans[0]?.contributingDatasetIds).toEqual([DATASET_ID]);
    expect(
      plans[0]?.spineRows.map((row) => {
        return row.externalId;
      }),
    ).toEqual(["p1", "p2"]);
  });

  it("refuses a concept that does not belong to the caller's workspace", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${OTHER_CONCEPT_ID}"`,
        allowlist: createPermissiveAllowlist(),
      }),
    ).rejects.toThrow(/does not belong to this workspace/);
    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${OTHER_CONCEPT_ID}"`,
        allowlist: createPermissiveAllowlist(),
      }),
    ).rejects.toBeInstanceOf(ConceptRelationDeniedError);
    expect(conceptAttributeGetAllMock).not.toHaveBeenCalled();
  });

  it("refuses a concept whose contributing dataset is out of reach", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        allowlist: {
          getAllowedConceptIds: async () => {
            return [CONCEPT_ID];
          },
          getAllowedDatasetIds: async () => {
            return [];
          },
        },
      }),
    ).rejects.toThrow(/not reachable from this workspace/);
    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        allowlist: {
          getAllowedConceptIds: async () => {
            return [CONCEPT_ID];
          },
          getAllowedDatasetIds: async () => {
            return [];
          },
        },
      }),
    ).rejects.toBeInstanceOf(ConceptRelationDeniedError);
    expect(individualGetAllMock).not.toHaveBeenCalled();
    expect(conceptStatusGetAllMock).not.toHaveBeenCalled();
  });

  it("refuses a statement whose relations cannot be determined", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM mystery_table`,
        allowlist: createPermissiveAllowlist(),
      }),
    ).rejects.toThrow(/Cannot determine the concepts this query reads/);
  });

  it("plans nothing for CREATE TABLE AS SELECT from a dataset", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");
    const allowlist = createPermissiveAllowlist();
    const getAllowedConceptIds = vi.fn(allowlist.getAllowedConceptIds);

    const plans = await getConceptRelationPlansFromSql({
      rawSql:
        `DROP TABLE IF EXISTS "ava_staging_individuals_${CONCEPT_ID}";\n` +
        `CREATE TABLE "ava_staging_individuals_${CONCEPT_ID}" AS ` +
        `SELECT * FROM "${DATASET_ID}"`,
      allowlist: { ...allowlist, getAllowedConceptIds },
    });

    expect(plans).toEqual([]);
    expect(getAllowedConceptIds).not.toHaveBeenCalled();
    expect(conceptAttributeGetAllMock).not.toHaveBeenCalled();
  });

  it("plans a concept named twice in one statement only once", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    const plans = await getConceptRelationPlansFromSql({
      rawSql:
        `SELECT * FROM "concept_${CONCEPT_ID}" a ` +
        `JOIN "concept_${CONCEPT_ID}" b ON a.external_id = b.external_id`,
      allowlist: createPermissiveAllowlist(),
    });

    expect(plans).toHaveLength(1);
  });

  it("names each record's status in its spine row", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    const plans = await getConceptRelationPlansFromSql({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      allowlist: createPermissiveAllowlist(),
    });

    expect(plans[0]?.spineRows).toEqual([
      { externalId: "p1", statusName: "Active" },
      { externalId: "p2", statusName: "Ruled out" },
    ]);
    expect(conceptStatusGetAllMock).toHaveBeenCalledTimes(1);
  });

  it("refuses a record whose status is not one of the concept's statuses", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");
    conceptStatusGetAllMock.mockResolvedValue([
      { id: ACTIVE_STATUS_ID, name: "Active" },
    ]);

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        allowlist: createPermissiveAllowlist(),
      }),
    ).rejects.toThrow(/is not one of the concept's statuses/);
  });
});
