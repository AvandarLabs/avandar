import { describe, expect, it, vi } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { AvaMap } from "$/models/AvaMap/AvaMap";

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

const { AvaMapClient } = await import("./AvaMapClient");
const { MapSaveConflictError } = await import("./MapSaveConflictError");
const { MapSavePermissionError } = await import("./MapSavePermissionError");
const { MapSaveValidationError } = await import("./MapSaveValidationError");

type CreateQueryMockResult = {
  update: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  neq: ReturnType<typeof vi.fn>;
  select: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
  throwOnError: ReturnType<typeof vi.fn>;
};

function _createQuery(
  options: Readonly<{ result: unknown; error?: unknown }>,
): CreateQueryMockResult {
  const { result, error } = options;
  const query = {
    update: vi.fn(() => {
      return query;
    }),
    eq: vi.fn(() => {
      return query;
    }),
    neq: vi.fn(() => {
      return query;
    }),
    select: vi.fn(() => {
      return query;
    }),
    single: vi.fn(() => {
      return query;
    }),
    maybeSingle: vi.fn(() => {
      return query;
    }),
    throwOnError: vi.fn(() => {
      return error ? Promise.reject(error) : Promise.resolve({ data: result });
    }),
  };
  return query;
}

function _createMapRow(updatedAt: string): AvaMap.T<"DBRead"> {
  return {
    config: AvaMapConfigSchema.toJson(AvaMapConfig.makeEmpty()),
    created_at: "2026-08-14T00:00:00.000Z",
    description: null,
    id: "00000000-0000-4000-8000-000000000001",
    is_public: false,
    is_restricted: false,
    name: "Updated map",
    owner_id: "00000000-0000-4000-8000-000000000002",
    owner_profile_id: "00000000-0000-4000-8000-000000000003",
    slug: null,
    updated_at: updatedAt,
    workspace_id: "00000000-0000-4000-8000-000000000004",
  };
}

const MAP_ID = "00000000-0000-4000-8000-000000000001" as AvaMap.Id;
const EXPECTED_UPDATED_AT = "2026-08-14T00:00:00.000Z";

/**
 * Mocks an update that matches no row, followed by the re-read of the map's
 * revision that tells a conflict apart from an update the caller may not make.
 */
function _mockNoRowsUpdate(
  hasDifferentRevision: boolean,
): CreateQueryMockResult {
  const revisionQuery = _createQuery({
    result: hasDifferentRevision ? { id: MAP_ID } : null,
  });
  fromMock
    .mockReturnValueOnce(
      _createQuery({ result: undefined, error: { code: "PGRST116" } }),
    )
    .mockReturnValueOnce(revisionQuery);
  return revisionQuery;
}

function _saveEmptyMap(): Promise<AvaMap.T> {
  return AvaMapClient.saveMapConfig({
    mapId: MAP_ID,
    name: "Updated map",
    mapConfig: AvaMapConfig.makeEmpty(),
    expectedUpdatedAt: EXPECTED_UPDATED_AT,
  });
}

/** A config whose legend entry breaks the persisted schema. */
function _makeConfigWithInvalidLegend(): AvaMapConfig.T {
  const layer = MapLayer.makeEmpty("Districts");
  const invalidEntry: MapLayer.LegendEntry = {
    type: "value",
    color: "#d7301f",
    label: "",
    count: -1,
  };
  return {
    ...AvaMapConfig.makeEmpty(),
    layers: [
      { ...layer, legend: { ...layer.legend, entries: [invalidEntry] } },
    ],
  };
}

describe("AvaMapClient.saveMapConfig", () => {
  it("rejects a config the schema refuses before sending a request", async () => {
    fromMock.mockClear();

    await expect(
      AvaMapClient.saveMapConfig({
        mapId: MAP_ID,
        name: "Updated map",
        mapConfig: _makeConfigWithInvalidLegend(),
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
      }),
    ).rejects.toBeInstanceOf(MapSaveValidationError);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("reports a save the map has moved past as a conflict", async () => {
    _mockNoRowsUpdate(true);

    await expect(_saveEmptyMap()).rejects.toBeInstanceOf(MapSaveConflictError);
  });

  it("asks the database to compare revisions at full timestamp precision", async () => {
    const revisionQuery = _mockNoRowsUpdate(true);

    await expect(_saveEmptyMap()).rejects.toBeInstanceOf(MapSaveConflictError);
    expect(revisionQuery.neq).toHaveBeenCalledWith(
      "updated_at",
      EXPECTED_UPDATED_AT,
    );
  });

  it("reports a save the caller may not make when the revision is unchanged", async () => {
    _mockNoRowsUpdate(false);

    await expect(_saveEmptyMap()).rejects.toBeInstanceOf(
      MapSavePermissionError,
    );
  });

  it("reports a save to a map the caller can no longer read as not permitted", async () => {
    _mockNoRowsUpdate(false);

    await expect(_saveEmptyMap()).rejects.toBeInstanceOf(
      MapSavePermissionError,
    );
  });

  it("updates only the map revision that the editor read", async () => {
    const query = _createQuery({
      result: _createMapRow("2026-08-14T00:01:00.000Z"),
    });
    fromMock.mockReturnValue(query);

    await AvaMapClient.saveMapConfig({
      mapId: "00000000-0000-4000-8000-000000000001" as AvaMap.Id,
      name: "Updated map",
      mapConfig: AvaMapConfig.makeEmpty(),
      expectedUpdatedAt: "2026-08-14T00:00:00.000Z",
    });

    expect(query.eq).toHaveBeenNthCalledWith(
      1,
      "id",
      "00000000-0000-4000-8000-000000000001",
    );
    expect(query.eq).toHaveBeenNthCalledWith(
      2,
      "updated_at",
      "2026-08-14T00:00:00.000Z",
    );
  });

  it("rejects a competing save that still targets the older revision", async () => {
    fromMock.mockReturnValueOnce(
      _createQuery({ result: _createMapRow("2026-08-14T00:01:00.000Z") }),
    );
    _mockNoRowsUpdate(true);

    const saveParams = {
      mapId: "00000000-0000-4000-8000-000000000001" as AvaMap.Id,
      name: "Competing map",
      mapConfig: AvaMapConfig.makeEmpty(),
      expectedUpdatedAt: "2026-08-14T00:00:00.000Z",
    };

    await AvaMapClient.saveMapConfig(saveParams);
    await expect(AvaMapClient.saveMapConfig(saveParams)).rejects.toBeInstanceOf(
      MapSaveConflictError,
    );
  });
});

describe("AvaMapClient.getJitterSalt", () => {
  function _mockRpcResult(data: string | null): void {
    rpcMock.mockReturnValue({
      throwOnError: () => {
        return Promise.resolve({ data });
      },
    });
  }

  it("reads the map's salt through the editor-only rpc", async () => {
    _mockRpcResult("00000000-0000-4000-8000-0000000000aa");

    const salt = await AvaMapClient.getJitterSalt({ mapId: MAP_ID });

    expect(rpcMock).toHaveBeenCalledWith(
      "rpc_maps__get_or_create_jitter_salt",
      { p_map_id: MAP_ID },
    );
    expect(salt).toBe("00000000-0000-4000-8000-0000000000aa");
  });

  it("returns undefined when the caller cannot edit the map", async () => {
    _mockRpcResult(null);

    await expect(
      AvaMapClient.getJitterSalt({ mapId: MAP_ID }),
    ).resolves.toBeUndefined();
  });
});
