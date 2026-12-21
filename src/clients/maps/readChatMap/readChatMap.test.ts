/** Tests caller-scoped fresh map reads used by chat placement and cards. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";

const { fromMock } = vi.hoisted(() => {
  return { fromMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: fromMock };
      },
    },
  };
});

const WORKSPACE_A = "11111111-1111-4111-8111-111111111111";
const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function _stubMapsQuery(
  result: { data: { id: string; name: string } | null } | { error: Error },
) {
  const eqCalls: Array<[string, string]> = [];
  let selected = "";
  const chain = {
    select: (columns: string) => {
      selected = columns;
      return chain;
    },
    eq: (column: string, value: string) => {
      eqCalls.push([column, value]);
      return chain;
    },
    maybeSingle: () => {
      return chain;
    },
    throwOnError: async () => {
      if ("error" in result) {
        throw result.error;
      }
      return result;
    },
  };
  fromMock.mockReturnValue(chain);
  return {
    getSelected: () => {
      return selected;
    },
    eqCalls,
  };
}

beforeEach(() => {
  fromMock.mockReset();
});

describe("readChatMap", () => {
  it("reads id and name with explicit workspace_id and id filters", async () => {
    const spy = _stubMapsQuery({ data: { id: M1, name: "Origins" } });

    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ id: M1, name: "Origins" });
    expect(fromMock).toHaveBeenCalledWith("maps");
    expect(spy.getSelected()).toBe("id, name");
    expect(spy.eqCalls).toEqual([
      ["workspace_id", WORKSPACE_A],
      ["id", M1],
    ]);
  });

  it("rejects non-UUID map IDs without querying Supabase", async () => {
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: "not-a-uuid" }),
    ).resolves.toBeUndefined();
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("returns undefined when the map is missing, denied, or the query fails", async () => {
    _stubMapsQuery({ data: null });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toBeUndefined();

    _stubMapsQuery({ error: new Error("permission denied") });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toBeUndefined();
  });
});
