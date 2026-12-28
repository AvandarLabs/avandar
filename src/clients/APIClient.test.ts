import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  return {
    invoke: vi.fn(),
    callIpc: vi.fn(),
    isDesktop: vi.fn(),
  };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { functions: { invoke: mocks.invoke } };
      },
    },
  };
});

vi.mock("$/platform/ipc/client.ts", () => {
  return { callIpc: mocks.callIpc };
});

vi.mock("$/platform/isDesktop.ts", () => {
  return { isDesktop: mocks.isDesktop };
});

describe("APIClient jobs/wake", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it("returns null for HTTP 204 in the browser", async () => {
    mocks.isDesktop.mockReturnValue(false);
    mocks.invoke.mockResolvedValueOnce({
      data: "",
      error: null,
      response: new Response(null, { status: 204 }),
    });
    const { APIClient } = await import("@/clients/APIClient");

    const result = await APIClient.post({ route: "jobs/wake" });

    expectTypeOf(result).toEqualTypeOf<null>();
    expect(result).toBeNull();
  });

  it("returns null for HTTP 204 on desktop", async () => {
    mocks.isDesktop.mockReturnValue(true);
    mocks.callIpc.mockResolvedValueOnce({ data: null, status: 204 });
    const { APIClient } = await import("@/clients/APIClient");

    const result = await APIClient.post({ route: "jobs/wake" });

    expect(result).toBeNull();
  });
});
