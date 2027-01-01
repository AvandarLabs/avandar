import { prop, propEq } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import catalogJson from "$/sync/catalog.gen.json";
import type { KeptVersion } from "$/models/KeptVersion/KeptVersion";
import type { Catalog } from "@avandar/sync";

const { fromMock, rpcMock } = vi.hoisted(() => {
  return { fromMock: vi.fn(), rpcMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: fromMock, rpc: rpcMock };
      },
    },
  };
});

const { KeptVersionClient } = await import("./KeptVersionClient");

const STORED: KeptVersion.T<"DBRead"> = {
  id: "11111111-1111-4111-8111-111111111111",
  workspace_id: "22222222-2222-4222-8222-222222222222",
  table_id: "dashboards",
  row_id: "33333333-3333-4333-8333-333333333333",
  field_name: "config",
  value: { "Region 1": { x_axis_key: null } },
  previous_user_id: "44444444-4444-4444-8444-444444444444",
  replacing_user_id: "55555555-5555-4555-8555-555555555555",
  operation_id: "66666666-6666-4666-8666-666666666666",
  created_at: "2027-01-01T10:00:00+00:00",
  reviewed_at: null,
  deletion_id: null,
};

describe("KeptVersionClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromMock.mockReturnValue({
      select: () => {
        return {
          eq: () => {
            return {
              maybeSingle: () => {
                return {
                  throwOnError: async () => {
                    return { data: STORED };
                  },
                };
              },
            };
          },
        };
      },
    });
  });

  it("says that a version was reviewed and sends nothing else of it", async () => {
    const reviewedAt = "2027-01-02T10:00:00+00:00";
    rpcMock.mockReturnValue({
      throwOnError: async () => {
        return {
          data: {
            status: "accepted",
            rows: {
              sync_replaced_versions: [{ ...STORED, reviewed_at: reviewedAt }],
            },
          },
        };
      },
    });
    const version = await KeptVersionClient.getById({
      id: STORED.id as KeptVersion.Id,
    });
    expect(version).toMatchObject({
      fieldName: "config",
      value: { "Region 1": { x_axis_key: null } },
    });

    const reviewed = await KeptVersionClient.update({
      from: version!,
      data: { reviewedAt },
    });

    expect(reviewed.reviewedAt).toBe(reviewedAt);
    expect(rpcMock).toHaveBeenCalledExactlyOnceWith("sync_apply", {
      p_request: expect.objectContaining({
        workspaceId: STORED.workspace_id,
        changes: [
          {
            table: "sync_replaced_versions",
            key: STORED.id,
            kind: "update",
            data: { reviewed_at: reviewedAt },
            from: { reviewed_at: null },
          },
        ],
      }),
    });
  });

  it("is copied to the computer, where nobody can add or delete a version", () => {
    const table = (catalogJson as Catalog).tables.find(
      propEq("name", "sync_replaced_versions"),
    );
    expect(table).toMatchObject({
      scope: { column: "workspace_id" },
      deletable: false,
    });
    const writable = table!.columns.filter((column) => {
      return column.writePolicy !== "read_only";
    });
    expect(writable.map(prop("name"))).toEqual(["reviewed_at"]);
    expect(writable.map(prop("writePolicy"))).toEqual(["update_only"]);
  });
});
