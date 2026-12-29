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

describe("PostAgentStream request validation", () => {
  it.each([DATASET_ID, DATASET_ID.toUpperCase()])(
    "rejects a repeated dataset UUID (%s)",
    (repeatedId) => {
      const result = PostAgentStream.state.bodySchema.safeParse({
        model: { id: "model" },
        context: {
          messages: [],
          conversationDatasetIds: [DATASET_ID, repeatedId],
        },
      });

      expect(result.error?.issues).toEqual([
        expect.objectContaining({
          path: ["context", "conversationDatasetIds"],
        }),
      ]);
    },
  );
});
