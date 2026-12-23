import { format } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDesktop } from "$/platform/isDesktop.ts";
import { createServerApiClient } from "$/ServerApiClient/createServerApiClient.ts";
import { GeocodeRequestError } from "$/ServerApiClient/index.ts";

const { fakeCallIpc, fakeDbClient } = vi.hoisted(() => {
  return {
    fakeCallIpc: vi.fn(),
    fakeDbClient: {
      rpc: vi.fn(),
      functions: { invoke: vi.fn() },
    },
  };
});

vi.mock("$/platform/ipc/client.ts", () => {
  return { callIpc: fakeCallIpc };
});

vi.mock("$/platform/isDesktop.ts", async () => {
  const actual = await vi.importActual<
    typeof import("$/platform/isDesktop.ts")
  >("$/platform/isDesktop.ts");
  return {
    ...actual,
    isDesktop: vi.fn(() => {
      return false;
    }),
  };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return fakeDbClient;
      },
    },
  };
});

describe("createServerApiClient", () => {
  beforeEach(() => {
    (isDesktop as ReturnType<typeof vi.fn>).mockReturnValue(false);
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("routes web RPC calls through the Supabase adapter", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { ok: true }, error: null });
    fakeDbClient.rpc = rpc;
    const client = createServerApiClient();
    await expect(client.rpc("healthcheck", { verbose: true })).resolves.toEqual(
      { ok: true },
    );
    expect(rpc).toHaveBeenCalledWith("healthcheck", { verbose: true });
    expect(fakeCallIpc).not.toHaveBeenCalled();
  });

  it("routes desktop RPC calls through the IPC adapter", async () => {
    (isDesktop as ReturnType<typeof vi.fn>).mockReturnValue(true);
    fakeCallIpc.mockResolvedValue({ ok: true });
    const client = createServerApiClient();
    await expect(client.rpc("healthcheck", { verbose: true })).resolves.toEqual(
      { ok: true },
    );
    expect(fakeCallIpc).toHaveBeenCalledWith(expect.any(Object), {
      name: "healthcheck",
      args: { verbose: true },
    });
  });
});

const GEOCODE_BODY = { text: "Rue de Rivoli", lang: "fr" };
const SLUG_BODY = { slug: "reading-list", visibility: "public" } as const;
const PRIVATE_SENTINEL = "synthetic-private-address-and-key";
const GEOCODE_REQUEST = {
  route: "geocode/search",
  method: "POST",
  body: JSON.stringify(GEOCODE_BODY),
} as const;

describe("geocode/search through the IPC adapter", () => {
  beforeEach(() => {
    vi.mocked(isDesktop).mockReturnValue(true);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sends APIClient's encoded POST without serializing its signal", async () => {
    fakeCallIpc.mockResolvedValueOnce({
      data: { candidates: [] },
      status: 200,
    });
    vi.resetModules();
    const { APIClient } = await import("@/clients/APIClient.ts");
    const signal = new AbortController().signal;
    await expect(
      APIClient.post({
        route: "geocode/search",
        body: GEOCODE_BODY,
        signal,
      }),
    ).resolves.toEqual({ candidates: [] });
    expect(fakeCallIpc).toHaveBeenCalledWith(
      expect.any(Object),
      {
        ...GEOCODE_REQUEST,
        pathParams: undefined,
        queryParams: undefined,
      },
      signal,
    );
    const request = fakeCallIpc.mock.calls[0]?.[1];
    expect(request).not.toHaveProperty("signal");
    expect(JSON.parse(request.body)).toEqual(GEOCODE_BODY);
  });

  it.each([0, 400, 401, 403, 502, 503, 504])(
    "turns an IPC %i reply into a typed geocode error",
    async (status) => {
      fakeCallIpc.mockResolvedValueOnce({ data: PRIVATE_SENTINEL, status });
      const pending = createServerApiClient().invokeFunction(GEOCODE_REQUEST);
      await expect(pending).rejects.toBeInstanceOf(GeocodeRequestError);
      await expect(pending).rejects.toMatchObject({ status });
      await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
    },
  );

  it.each([
    { retryAfterSeconds: 15, expected: 15 },
    { retryAfterSeconds: 0, expected: 0 },
    { retryAfterSeconds: -1, expected: undefined },
    { retryAfterSeconds: 1.5, expected: undefined },
    { retryAfterSeconds: PRIVATE_SENTINEL, expected: undefined },
  ])(
    "uses only a validated IPC retry delay ($retryAfterSeconds)",
    async ({ retryAfterSeconds, expected }) => {
      fakeCallIpc.mockResolvedValueOnce({
        status: 429,
        data: { retryAfterSeconds, message: PRIVATE_SENTINEL },
      });
      const pending = createServerApiClient().invokeFunction(GEOCODE_REQUEST);
      await expect(pending).rejects.toMatchObject({
        status: 429,
        retryAfterSeconds: expected,
      });
      await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
    },
  );

  it("redacts transport failures from IPC", async () => {
    fakeCallIpc.mockRejectedValueOnce(new Error(PRIVATE_SENTINEL));
    const pending = createServerApiClient().invokeFunction(GEOCODE_REQUEST);
    await expect(pending).rejects.toMatchObject({ status: 0 });
    await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
  });

  it("redacts a malformed success reply", async () => {
    fakeCallIpc.mockResolvedValueOnce({ data: PRIVATE_SENTINEL, status: 200 });
    const pending = createServerApiClient().invokeFunction(GEOCODE_REQUEST);
    await expect(pending).rejects.toMatchObject({ status: 502 });
    await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
  });

  it.each([null, { data: { candidates: [] } }, { data: null, status: "504" }])(
    "rejects an invalid IPC envelope safely",
    async (reply) => {
      fakeCallIpc.mockResolvedValueOnce(reply);
      const pending = createServerApiClient().invokeFunction(GEOCODE_REQUEST);
      await expect(pending).rejects.toMatchObject({ status: 0 });
    },
  );

  it("preserves the ordinary IPC response contract on another route", async () => {
    fakeCallIpc.mockResolvedValueOnce({
      data: { message: "existing result" },
      status: 400,
    });
    const controller = new AbortController();
    controller.abort();
    await expect(
      createServerApiClient().invokeFunction({
        route: "other/search",
        method: "POST",
        body: "{}",
        signal: controller.signal,
      }),
    ).resolves.toEqual({ message: "existing result" });
    expect(fakeCallIpc.mock.calls[0]).toHaveLength(2);
  });
});

async function _importThenMarkDesktop() {
  vi.resetModules();
  vi.mocked(isDesktop).mockReturnValue(false);
  const { APIClient } = await import("@/clients/APIClient.ts");
  vi.mocked(isDesktop).mockReturnValue(true);
  return APIClient;
}

describe("APIClient imported before the desktop marker is set", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sends an address search once over IPC with a once-encoded body", async () => {
    fakeCallIpc.mockResolvedValueOnce({
      data: { candidates: [] },
      status: 200,
    });
    const APIClient = await _importThenMarkDesktop();
    const { signal } = new AbortController();
    await expect(
      APIClient.post({ route: "geocode/search", body: GEOCODE_BODY, signal }),
    ).resolves.toEqual({ candidates: [] });
    expect(fakeCallIpc).toHaveBeenCalledTimes(1);
    const [, payload, ipcSignal] = fakeCallIpc.mock.calls[0]!;
    expect(payload).toMatchObject({ route: "geocode/search", method: "POST" });
    expect(JSON.parse(payload.body)).toEqual(GEOCODE_BODY);
    expect(payload).not.toHaveProperty("signal");
    expect(ipcSignal).toBe(signal);
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
  });

  it("reports a desktop provider timeout as a typed 504", async () => {
    fakeCallIpc.mockResolvedValueOnce({ data: null, status: 504 });
    const APIClient = await _importThenMarkDesktop();
    await expect(
      APIClient.post({ route: "geocode/search", body: GEOCODE_BODY }),
    ).rejects.toMatchObject({ name: "GeocodeRequestError", status: 504 });
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
  });

  it("reports an aborted desktop search as status 0", async () => {
    fakeCallIpc.mockImplementationOnce(
      (_contract, _payload, signal?: AbortSignal) => {
        return new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(new Error(PRIVATE_SENTINEL));
          });
        });
      },
    );
    const APIClient = await _importThenMarkDesktop();
    const controller = new AbortController();
    const pending = APIClient.post({
      route: "geocode/search",
      body: GEOCODE_BODY,
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({
      name: "GeocodeRequestError",
      status: 0,
    });
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
  });

  it("keeps the import-time web adapter for other routes", async () => {
    fakeDbClient.functions.invoke.mockResolvedValueOnce({
      data: { isValid: true },
      error: null,
    });
    const APIClient = await _importThenMarkDesktop();
    await expect(
      APIClient.post({
        route: "dashboards/validate-slug",
        body: SLUG_BODY,
      }),
    ).resolves.toEqual({ isValid: true });
    expect(fakeDbClient.functions.invoke).toHaveBeenCalledWith(
      "dashboards/validate-slug",
      expect.objectContaining({ body: JSON.stringify(SLUG_BODY) }),
    );
    expect(fakeCallIpc).not.toHaveBeenCalled();
  });
});

function _mockSdkFetch(fetchImpl: typeof fetch): void {
  const supabase = createClient("https://api.example.test", "test-key", {
    global: { fetch: fetchImpl },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const functions = supabase.functions;
  fakeDbClient.functions.invoke.mockImplementation(
    functions.invoke.bind(functions),
  );
}

describe("geocode/search through APIClient on web", () => {
  beforeEach(() => {
    vi.mocked(isDesktop).mockReturnValue(false);
    vi.resetModules();
  });
  afterEach(() => {
    vi.clearAllMocks();
  });
  it("sends a single JSON object through the actual Functions SDK", async () => {
    const result = {
      candidates: [
        {
          label: "Rue de Rivoli",
          latitude: 48.86,
          longitude: 2.35,
          confidence: 0.9,
        },
      ],
    };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(result));
    _mockSdkFetch(fetchImpl);
    const { APIClient } = await import("@/clients/APIClient.ts");
    await expect(
      APIClient.post({ route: "geocode/search", body: GEOCODE_BODY }),
    ).resolves.toEqual(result);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://api.example.test/functions/v1/geocode/search");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(GEOCODE_BODY);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fakeCallIpc).not.toHaveBeenCalled();
  });

  it("does not leak an HTML gateway body to errors or diagnostics", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    try {
      _mockSdkFetch(
        vi
          .fn()
          .mockResolvedValue(new Response(PRIVATE_SENTINEL, { status: 504 })),
      );
      const { APIClient } = await import("@/clients/APIClient.ts");
      const pending = APIClient.post({
        route: "geocode/search",
        body: GEOCODE_BODY,
      });
      await expect(pending).rejects.toMatchObject({ status: 504 });
      await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
      await expect(pending).rejects.not.toHaveProperty("context");
      const logs = spies.flatMap((spy) => {
        return spy.mock.calls.map((call) => {
          return format(...call);
        });
      });
      expect(logs.join("\n")).not.toContain(PRIVATE_SENTINEL);
    } finally {
      spies.forEach((spy) => {
        spy.mockRestore();
      });
    }
  });

  it("carries APIClient's signal into a cancelled fetch", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new Error(PRIVATE_SENTINEL));
        });
        // Settle an unwired signal too so the test does not hang.
        if (init?.signal !== controller.signal) {
          reject(new Error(PRIVATE_SENTINEL));
        }
      });
    });
    _mockSdkFetch(fetchImpl);
    const { APIClient } = await import("@/clients/APIClient.ts");
    const pending = APIClient.post({
      route: "geocode/search",
      body: GEOCODE_BODY,
      signal: controller.signal,
    });
    const captured = pending.catch((error: unknown) => {
      return error;
    });
    // The SDK awaits session resolution before invoking fetch.
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalled();
    });
    controller.abort();
    const failure = await captured;
    expect(failure).toMatchObject({ status: 0 });
    expect(String(failure)).not.toContain(PRIVATE_SENTINEL);
    expect(fetchImpl.mock.calls[0]?.[1]?.signal).toBe(controller.signal);
  });
});
