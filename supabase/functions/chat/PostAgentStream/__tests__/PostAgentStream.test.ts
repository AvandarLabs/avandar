import { UNAUTHORIZED } from "@sbfn/_shared/httpCodes.ts";
import { responseError } from "@sbfn/_shared/MiniServer/responseError.ts";
import { parseBodyParams } from "@sbfn/_shared/MiniServer/RouteMethodHelpers.ts";
import { describe, expect, it, vi } from "vitest";

vi.mock("npm:zod@4", async () => {
  return await import("zod");
});

vi.mock("@sbfn/_shared/MiniServer/MiniServer.ts", async () => {
  return await import("@sbfn/_shared/MiniServer/RouteMethodHelpers.ts");
});

vi.stubGlobal("Deno", {
  env: {
    get: (name: string) => {
      return name === "SUPABASE_URL" ? "https://example.test" : "test-key";
    },
  },
});

const { PostAgentStream } =
  await import("@sbfn/chat/PostAgentStream/PostAgentStream.ts").finally(() => {
    vi.unstubAllGlobals();
  });

const DATASET_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const OTHER_DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function _createRequest(conversationDatasetIds?: readonly string[]): Request {
  return new Request("https://example.test/chat/stream", {
    method: "POST",
    body: JSON.stringify({
      model: { id: "model" },
      context: { messages: [], conversationDatasetIds },
    }),
  });
}

describe("PostAgentStream request validation", () => {
  it.each([DATASET_ID, DATASET_ID.toUpperCase()])(
    "returns a private 400 response for a repeated dataset UUID (%s)",
    async (repeatedId) => {
      const parseRequest = parseBodyParams(
        _createRequest([DATASET_ID, repeatedId]),
        PostAgentStream.state.bodySchema,
      );
      const response = await parseRequest.then(
        () => {
          return new Response(null, { status: 204 });
        },
        (error: unknown) => {
          // The middleware uses this fallback for untyped handler errors.
          return responseError(error, UNAUTHORIZED);
        },
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "Invalid request body.",
      });
    },
  );

  it.each([
    { description: "two distinct IDs", ids: [DATASET_ID, OTHER_DATASET_ID] },
    { description: "an empty snapshot", ids: [] },
    { description: "an omitted snapshot", ids: undefined },
  ])("accepts $description", async ({ ids }) => {
    const body = await parseBodyParams(
      _createRequest(ids),
      PostAgentStream.state.bodySchema,
    );

    expect(body.context.conversationDatasetIds).toEqual(ids);
  });
});
