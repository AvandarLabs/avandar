import { format } from "node:util";
import { responseError } from "@sbfn/_shared/MiniServer/responseError.ts";
import { parseBodyParams } from "@sbfn/_shared/MiniServer/RouteMethodHelpers.ts";
import { createGeocodeRoutes } from "@sbfn/geocode/GeocodeRoutes/GeocodeRoutes.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { GeocoderProvider } from "@sbfn/geocode/GeocoderProvider.types.ts";

// Node tests use the installed Zod in place of Deno's npm specifier.
vi.mock("npm:zod@4", async () => {
  return await import("zod");
});
// The parser and route registration are real. The authenticated session and
// privileged client are unavailable outside the edge runtime.
vi.mock("@sbfn/_shared/authMiddleware.ts", () => {
  return { authMiddleware: vi.fn() };
});
vi.mock("@sbfn/_shared/supabase.ts", () => {
  return { SupabaseAdmin: undefined };
});

const PRIVATE_SENTINEL = "synthetic-private-address";

function _createRequest(body: string): Request {
  return new Request("https://example.test/geocode/search", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}

async function _postSearch({
  request,
  provider,
}: {
  request: Request;
  provider: GeocoderProvider;
}): Promise<Response> {
  const { state } = createGeocodeRoutes({
    getGeocoder: () => {
      return provider;
    },
  }).geocode["/search"].POST;
  try {
    const body = await parseBodyParams(request, state.bodySchema);
    const result = await state.action({ body } as never);
    return Response.json(result);
  } catch (error) {
    // Authentication uses this fallback for exceptions from the callback.
    return responseError(error, 401);
  }
}

describe("geocode validation at the MiniServer parsing boundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { name: "malformed JSON", body: PRIVATE_SENTINEL },
    {
      name: "overlong text",
      body: JSON.stringify({ text: PRIVATE_SENTINEL.repeat(10) }),
    },
    {
      name: "unsupported language",
      body: JSON.stringify({ text: PRIVATE_SENTINEL, lang: PRIVATE_SENTINEL }),
    },
    {
      name: "out-of-range coordinates",
      body: JSON.stringify({
        text: PRIVATE_SENTINEL,
        biasBox: { west: -181, south: 0, east: 10, north: 1 },
      }),
    },
    { name: "empty text", body: JSON.stringify({ text: "   " }) },
    {
      name: "wrong body shape",
      body: JSON.stringify(PRIVATE_SENTINEL),
    },
  ])("rejects $name with a private 400 response", async ({ body }) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const search = vi.fn(async () => {
      return [];
    });
    const response = await _postSearch({
      request: _createRequest(body),
      provider: { search },
    });
    const responseText = await response.text();
    const loggedAndReturnedText = [
      ...log.mock.calls.map((call) => {
        return format(...call);
      }),
      responseText,
    ].join("\n");

    expect(response.status).toBe(400);
    expect(search).not.toHaveBeenCalled();
    expect(JSON.parse(responseText)).toEqual({
      error: "Invalid request body.",
    });
    expect(loggedAndReturnedText).not.toContain(PRIVATE_SENTINEL);
  });

  it("passes valid search input through the registered schema", async () => {
    const search = vi.fn(async () => {
      return [];
    });
    const response = await _postSearch({
      request: _createRequest(
        JSON.stringify({ text: "  Lima, Perú  ", lang: "es" }),
      ),
      provider: { search },
    });
    expect(response.status).toBe(200);
    expect(search).toHaveBeenCalledWith({ text: "Lima, Perú", lang: "es" });
  });

  it.each([
    { name: "invalid fields", body: JSON.stringify({ quantity: "many" }) },
    { name: "invalid JSON", body: "malformed" },
  ])(
    "preserves the parser's diagnostic error and fallback for unmarked $name",
    async ({ body }) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const error = await parseBodyParams(
        _createRequest(body),
        z.object({ quantity: z.number() }),
      ).catch((caught: unknown) => {
        return caught;
      });
      const response = responseError(error, 401);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: expect.stringContaining("Error parsing body params"),
      });
    },
  );
});
