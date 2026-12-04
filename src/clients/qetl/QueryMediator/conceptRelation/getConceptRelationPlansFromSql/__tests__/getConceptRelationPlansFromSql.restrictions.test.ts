/** Tests for concept spine restrictions in `getConceptRelationPlansFromSql`. */
import { beforeEach, describe, expect, it } from "vitest";
import {
  CONCEPT_ID,
  conceptAttributeGetAllMock,
  createPermissiveAllowlist,
  DATASET_ID,
  individualGetAllMock,
  OTHER_CONCEPT_ID,
  resetConceptPlanMocks,
  RULED_OUT_STATUS_ID,
} from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/__tests__/getConceptRelationPlansFromSql.fixtures";

beforeEach(() => {
  resetConceptPlanMocks();
});

describe("getConceptRelationPlansFromSql spine restrictions", () => {
  it("loads only the restricted records into the spine", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");
    individualGetAllMock.mockResolvedValue([
      { id: "ind-2", externalId: "p2", statusId: RULED_OUT_STATUS_ID },
    ]);

    const plans = await getConceptRelationPlansFromSql({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      allowlist: createPermissiveAllowlist(),
      conceptSpineRestrictions: [
        { conceptId: CONCEPT_ID, externalIds: ["p2"] },
      ],
    });

    expect(individualGetAllMock).toHaveBeenCalledWith({
      where: { concept_id: { eq: CONCEPT_ID }, external_id: { in: ["p2"] } },
    });
    expect(plans[0]?.spineRows).toEqual([
      { externalId: "p2", statusName: "Ruled out" },
    ]);
  });

  it("refuses a restriction on a concept the statement does not read", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        allowlist: createPermissiveAllowlist(),
        conceptSpineRestrictions: [
          { conceptId: OTHER_CONCEPT_ID, externalIds: ["p1"] },
        ],
      }),
    ).rejects.toThrow(/which this query does not read/);
    expect(conceptAttributeGetAllMock).not.toHaveBeenCalled();
  });

  it("refuses two restrictions on one concept", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        allowlist: createPermissiveAllowlist(),
        conceptSpineRestrictions: [
          { conceptId: CONCEPT_ID, externalIds: ["p1"] },
          { conceptId: CONCEPT_ID, externalIds: ["p2"] },
        ],
      }),
    ).rejects.toThrow(/more than one spine restriction/);
    expect(conceptAttributeGetAllMock).not.toHaveBeenCalled();
  });

  it("refuses a restriction naming more records than one query may read", async () => {
    const { getConceptRelationPlansFromSql, MAX_RESTRICTED_EXTERNAL_IDS } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");
    const externalIds = Array.from(
      { length: MAX_RESTRICTED_EXTERNAL_IDS + 1 },
      (_, index) => {
        return `p${index}`;
      },
    );

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        allowlist: createPermissiveAllowlist(),
        conceptSpineRestrictions: [{ conceptId: CONCEPT_ID, externalIds }],
      }),
    ).rejects.toThrow(/at most 500 may be named/);
    expect(conceptAttributeGetAllMock).not.toHaveBeenCalled();
    expect(individualGetAllMock).not.toHaveBeenCalled();
  });

  it("counts each key once against the restriction cap", async () => {
    const { getConceptRelationPlansFromSql, MAX_RESTRICTED_EXTERNAL_IDS } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");
    individualGetAllMock.mockResolvedValue([
      { id: "ind-2", externalId: "p2", statusId: RULED_OUT_STATUS_ID },
    ]);
    const externalIds = Array.from(
      { length: MAX_RESTRICTED_EXTERNAL_IDS + 1 },
      () => {
        return "p2";
      },
    );

    const plans = await getConceptRelationPlansFromSql({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      allowlist: createPermissiveAllowlist(),
      conceptSpineRestrictions: [{ conceptId: CONCEPT_ID, externalIds }],
    });

    expect(plans[0]?.spineRows).toEqual([
      { externalId: "p2", statusName: "Ruled out" },
    ]);
  });

  it("loads no records for a restriction that names none", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    const plans = await getConceptRelationPlansFromSql({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      allowlist: createPermissiveAllowlist(),
      conceptSpineRestrictions: [{ conceptId: CONCEPT_ID, externalIds: [] }],
    });

    expect(plans[0]?.spineRows).toEqual([]);
    expect(individualGetAllMock).not.toHaveBeenCalled();
  });

  it("refuses a restriction on a statement that reads no concept", async () => {
    const { getConceptRelationPlansFromSql } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql");

    await expect(
      getConceptRelationPlansFromSql({
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
        allowlist: createPermissiveAllowlist(),
        conceptSpineRestrictions: [
          { conceptId: CONCEPT_ID, externalIds: ["p1"] },
        ],
      }),
    ).rejects.toThrow(/which this query does not read/);
    expect(conceptAttributeGetAllMock).not.toHaveBeenCalled();
  });
});
