import { describe, expect, it } from "vitest";
import { KeptVersionParsers } from "$/models/KeptVersion/KeptVersion.ts";
import type { KeptVersion } from "$/models/KeptVersion/KeptVersion.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const ROW_ID = "33333333-3333-4333-8333-333333333333";
const ANA_ID = "44444444-4444-4444-8444-444444444444";
const BEN_ID = "55555555-5555-4555-8555-555555555555";
const OPERATION_ID = "66666666-6666-4666-8666-666666666666";

function _dbRow(
  overrides: Partial<KeptVersion.T<"DBRead">> = {},
): KeptVersion.T<"DBRead"> {
  return {
    id: ID,
    workspace_id: WORKSPACE_ID,
    table_id: "dashboards",
    row_id: ROW_ID,
    field_name: "config",
    value: { "Region 1": { x_axis_key: "Region 1", raw_sql: null } },
    previous_user_id: ANA_ID,
    replacing_user_id: BEN_ID,
    operation_id: OPERATION_ID,
    created_at: "2027-01-01T10:00:00+00:00",
    reviewed_at: null,
    deletion_id: null,
    ...overrides,
  };
}

describe("KeptVersionParsers", () => {
  it("keeps the names inside the replaced value as they were stored", () => {
    const version = KeptVersionParsers.fromDBReadToModelRead(_dbRow());
    expect(version).toEqual({
      __type: "KeptVersion",
      id: ID,
      workspaceId: WORKSPACE_ID,
      tableId: "dashboards",
      rowId: ROW_ID,
      fieldName: "config",
      value: { "Region 1": { x_axis_key: "Region 1", raw_sql: null } },
      previousUserId: ANA_ID,
      replacingUserId: BEN_ID,
      operationId: OPERATION_ID,
      createdAt: "2027-01-01T10:00:00+00:00",
      reviewedAt: undefined,
      deletionId: undefined,
    });
  });

  it.each([null, "", 0, false])(
    "keeps the replaced value %j unchanged",
    (value) => {
      expect(
        KeptVersionParsers.fromDBReadToModelRead(_dbRow({ value })).value,
      ).toBe(value);
    },
  );

  it("leaves the author and workspace undefined when a version has none", () => {
    const version = KeptVersionParsers.fromDBReadToModelRead(
      _dbRow({ previous_user_id: null, workspace_id: null }),
    );
    expect(version.previousUserId).toBeUndefined();
    expect(version.workspaceId).toBeUndefined();
  });

  it("writes the review time of an update as `reviewed_at`", () => {
    expect(
      KeptVersionParsers.fromModelUpdateToDBUpdate({
        reviewedAt: "2027-01-02T10:00:00+00:00",
      }),
    ).toEqual({ reviewed_at: "2027-01-02T10:00:00+00:00" });
  });

  it.each([null, { raw_sql: null, "Region 1": undefined }])(
    "turns a whole version that the person saw back into the stored one",
    (value) => {
      const stored = _dbRow({ value: JSON.parse(JSON.stringify(value)) });
      const seen: object = KeptVersionParsers.fromDBReadToModelRead(stored);
      expect(KeptVersionParsers.fromModelUpdateToDBUpdate(seen)).toEqual(
        stored,
      );
    },
  );
});
