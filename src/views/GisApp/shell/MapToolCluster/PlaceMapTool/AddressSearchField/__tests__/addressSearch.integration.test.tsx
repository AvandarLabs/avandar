import { createClient } from "@supabase/supabase-js";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@/test-utils";
import type { GeocodeBiasBox } from "@sbfn/geocode/GeocoderProvider.types";

const mocks = vi.hoisted(() => {
  return {
    isDesktop: false,
    fetch: vi.fn<typeof fetch>(),
    callIpc: vi.fn(),
  };
});

vi.mock("$/platform/isDesktop.ts", () => {
  return {
    isDesktop: () => {
      return mocks.isDesktop;
    },
  };
});

vi.mock("$/platform/ipc/client.ts", () => {
  return { callIpc: mocks.callIpc };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  const supabase = createClient("https://api.example.test", "test-key", {
    global: { fetch: mocks.fetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    AvaSupabase: {
      db: () => {
        return supabase;
      },
    },
  };
});

const FIRST_BOX = { west: 1, south: 2, east: 3, north: 4 };
const PANNED_BOX = { west: 5, south: 6, east: 7, north: 8 };
const CANDIDATE = {
  label: "A public place",
  latitude: 3,
  longitude: 2,
  confidence: 0.9,
};

async function _renderField(
  getBiasBox: () => GeocodeBiasBox = () => {
    return FIRST_BOX;
  },
): Promise<void> {
  const { AddressSearchField } = await import("../AddressSearchField");
  const { AddressSearchCooldownProvider } =
    await import("../AddressSearchCooldownProvider");
  const { AvaQueryClient } = await import("@/config/AvaQueryClient");
  render(
    <QueryClientProvider client={AvaQueryClient}>
      <AddressSearchCooldownProvider scopeKey="adapter-integration">
        <AddressSearchField
          getBiasBox={getBiasBox}
          previewAddress={() => {
            return { inView: false, show: vi.fn(), clear: vi.fn() };
          }}
          onPick={vi.fn()}
        />
      </AddressSearchCooldownProvider>
    </QueryClientProvider>,
  );
}

function _search(text: string): void {
  const input = screen.getByRole("textbox", { name: "Search an address" });
  fireEvent.change(input, { target: { value: text } });
  fireEvent.keyDown(input, { key: "Enter" });
}

async function _advance(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

function _body(index: number): unknown {
  return JSON.parse(String(mocks.fetch.mock.calls[index]?.[1]?.body));
}

describe("address search through the browser and desktop adapters", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.isDesktop = false;
    mocks.fetch.mockReset();
    mocks.callIpc.mockReset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("presents translated timeout guidance and match precision in Spanish", async () => {
    const { activateLocale } = await import("@/i18n/i18n");
    await activateLocale("es");
    try {
      mocks.fetch
        .mockResolvedValueOnce(new Response("Timeout", { status: 504 }))
        .mockResolvedValueOnce(
          Response.json({
            candidates: [{ ...CANDIDATE, precision: "street" }],
          }),
        );
      await _renderField();
      const input = screen.getByRole("textbox", {
        name: "Buscar una dirección",
      });
      fireEvent.change(input, { target: { value: "Calle pública" } });
      fireEvent.keyDown(input, { key: "Enter" });
      await _advance(0);
      expect(screen.getByRole("status")).toHaveTextContent(
        "La búsqueda tardó demasiado.",
      );
      fireEvent.click(screen.getByRole("button", { name: "Intenta de nuevo" }));
      await _advance(0);
      expect(
        screen.getByRole("button", { name: CANDIDATE.label }),
      ).toHaveTextContent("Ubicación aproximada de la calle");
      expect(
        screen.getByRole("button", { name: "Mostrar en el mapa, resultado 1" }),
      ).toBeVisible();
      expect(_body(1)).toMatchObject({ lang: "es" });
    } finally {
      cleanup();
      await activateLocale("en");
    }
  });

  it("Try again reuses the failed snapshot after panning", async () => {
    let box = FIRST_BOX;
    mocks.fetch
      .mockResolvedValueOnce(new Response("Gateway timeout", { status: 504 }))
      .mockResolvedValueOnce(Response.json({ candidates: [CANDIDATE] }))
      .mockResolvedValueOnce(Response.json({ candidates: [] }));
    await _renderField(() => {
      return box;
    });
    _search("  São Paulo  ");
    await _advance(2000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Search took too long",
    );
    const retry = screen.getByRole("button", { name: "Try again" });
    box = PANNED_BOX;
    fireEvent.click(retry);
    await _advance(0);
    const firstBody = _body(0);
    expect(firstBody).toEqual({
      text: "São Paulo",
      lang: "en",
      biasBox: FIRST_BOX,
    });
    expect(_body(1)).toEqual(firstBody);
    expect(screen.getByRole("button", { name: CANDIDATE.label })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await _advance(0);
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    expect(_body(2)).toEqual({
      text: "São Paulo",
      lang: "en",
      biasBox: PANNED_BOX,
    });
  });

  it("an older A cannot settle a later A", async () => {
    mocks.isDesktop = true;
    const replies: Array<(response: unknown) => void> = [];
    mocks.callIpc.mockImplementation(() => {
      return new Promise((resolve) => {
        replies.push(resolve);
      });
    });
    await _renderField();
    _search("AAA");
    await _advance(1000);
    _search("BBB");
    await _advance(1000);
    _search("AAA");
    expect(mocks.callIpc).toHaveBeenCalledTimes(3);
    await act(async () => {
      replies[0]!({
        status: 200,
        data: { candidates: [{ ...CANDIDATE, label: "First A" }] },
      });
      replies[1]!({ status: 504, data: null });
    });
    expect(screen.queryByText("First A")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Searching");
    await _advance(4999);
    expect(screen.getByRole("status")).not.toHaveTextContent("longer");
    await _advance(1);
    expect(screen.getByRole("status")).toHaveTextContent("longer");
    await act(async () => {
      replies[2]!({
        status: 200,
        data: { candidates: [{ ...CANDIDATE, label: "Latest A" }] },
      });
    });
    expect(screen.getByText("Latest A")).toBeVisible();
  });

  it.each([
    { status: 200, data: { candidates: [CANDIDATE] } },
    { status: 429, data: { retryAfterSeconds: 15 } },
  ])(
    "rejects a late desktop reply ($status) before the throttled deadline timer runs",
    async (reply) => {
      mocks.isDesktop = true;
      let resolveReply!: (response: unknown) => void;
      mocks.callIpc.mockImplementation(() => {
        return new Promise((resolve) => {
          resolveReply = resolve;
        });
      });
      const now = vi.spyOn(performance, "now").mockReturnValue(0);
      try {
        await _renderField();
        _search("São Paulo");
        now.mockReturnValue(30000);
        // A throttled tab can process a transport completion before a timer.
        await act(async () => {
          resolveReply(reply);
        });
        expect(screen.queryByText(CANDIDATE.label)).toBeNull();
        expect(screen.getByRole("status")).toHaveTextContent(
          "Search took too long",
        );
        expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
        expect(mocks.callIpc).toHaveBeenCalledTimes(1);
        expect(mocks.callIpc.mock.calls[0]?.[2].aborted).toBe(true);
      } finally {
        now.mockRestore();
      }
    },
  );

  it("times out a stalled desktop request even if IPC never settles", async () => {
    mocks.isDesktop = true;
    mocks.callIpc.mockReturnValue(new Promise(() => {}));
    await _renderField();
    _search("São Paulo");
    await _advance(4999);
    expect(screen.getByRole("status")).not.toHaveTextContent("longer");
    await _advance(1);
    expect(screen.getByRole("status")).toHaveTextContent("longer");
    await _advance(25000);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Search took too long",
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(mocks.callIpc).toHaveBeenCalledTimes(1);
  });
});
