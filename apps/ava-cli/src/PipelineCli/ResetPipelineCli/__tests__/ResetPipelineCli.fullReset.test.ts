/** Full-pipeline reset behavior tests for `resetPipelineCommand`. */

import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { resetPipelineCommand } from "@ava-cli/PipelineCli/ResetPipelineCli/ResetPipelineCli";
import {
  promptForInUseListingsChoice,
  promptToConfirmReset,
} from "@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  getCombinedLogs,
  getDeletes,
  IN_USE_ROW,
  mockPostgrest,
} from "./ResetPipelineCli.fixtures";

vi.mock("@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts", () => {
  return {
    promptToConfirmReset: vi.fn(async () => {
      return true;
    }),
    promptForInUseListingsChoice: vi.fn(async () => {
      return "keep";
    }),
  };
});

describe("resetPipelineCommand (full reset)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VITE_SUPABASE_API_URL = API_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test";
    vi.spyOn(Acclimate, "log").mockImplementation(() => {});
    vi.spyOn(AvaEnv, "getLoadedEnvName").mockReturnValue("development");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("deletes every socrata listing once the reset is confirmed", async () => {
    const requests = mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    expect(
      getDeletes(requests).map((request) => {
        return [request.table, request.params.toString()];
      }),
    ).toEqual([
      ["pipeline_scope_checkpoints", "pipeline_name=eq.socrata"],
      ["data_catalog_listings", "pipeline_name=eq.socrata"],
    ]);
  });

  it("deletes nothing when the reset is declined", async () => {
    vi.mocked(promptToConfirmReset).mockResolvedValueOnce(false);
    const requests = mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    expect(getDeletes(requests)).toEqual([]);
  });

  it("skips the confirmation when the pipeline has no listings", async () => {
    const requests = mockPostgrest({ listingCount: 0 });

    await resetPipelineCommand({ name: "socrata" });

    expect([
      vi.mocked(promptToConfirmReset).mock.calls.length,
      getDeletes(requests).length,
    ]).toEqual([0, 0]);
  });

  it("warns that the production database is affected on --env production", async () => {
    vi.mocked(AvaEnv.getLoadedEnvName).mockReturnValue("production");
    mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    expect(getCombinedLogs()).toContain("PRODUCTION database");
  });

  it("gives no production warning on the local database", async () => {
    mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    expect(getCombinedLogs()).not.toContain("PRODUCTION");
  });

  it("names the env it deletes from and gives no production warning on --env demo", async () => {
    vi.mocked(AvaEnv.getLoadedEnvName).mockReturnValue("demo");
    mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    expect([
      getCombinedLogs().includes(`Database: demo (${API_URL})`),
      getCombinedLogs().includes("PRODUCTION"),
    ]).toEqual([true, false]);
  });

  it("asks nothing about workspaces when no listing is in use", async () => {
    mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    expect(vi.mocked(promptForInUseListingsChoice)).not.toHaveBeenCalled();
  });

  it("looks for workspace datasets among this pipeline's listings", async () => {
    const requests = mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    const lookup = requests.find((request) => {
      return request.table === "datasets__open_data";
    });
    expect(lookup?.params.get("data_catalog_listings.pipeline_name")).toBe(
      "eq.socrata",
    );
  });

  it("leaves listings used by a workspace when asked to keep them", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("keep");
    const requests = mockPostgrest({
      listingCount: 3,
      inUseRows: [IN_USE_ROW, { ...IN_USE_ROW, dataset_id: "dataset-2" }],
    });

    await resetPipelineCommand({ name: "socrata" });

    expect(
      getDeletes(requests).map((request) => {
        return [request.table, request.params.get("id")];
      }),
    ).toEqual([
      ["pipeline_scope_checkpoints", null],
      ["data_catalog_listings", "not.in.(listing-1)"],
    ]);
  });

  it("deletes the workspace datasets first when asked to delete all", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("delete");
    const requests = mockPostgrest({
      listingCount: 3,
      inUseRows: [IN_USE_ROW, { ...IN_USE_ROW, dataset_id: "dataset-2" }],
    });

    await resetPipelineCommand({ name: "socrata" });

    expect(
      getDeletes(requests).map((request) => {
        return [request.table, request.params.toString()];
      }),
    ).toEqual([
      ["pipeline_scope_checkpoints", "pipeline_name=eq.socrata"],
      [
        "datasets",
        new URLSearchParams({ id: "in.(dataset-1,dataset-2)" }).toString(),
      ],
      ["data_catalog_listings", "pipeline_name=eq.socrata"],
    ]);
  });

  it("selects any other pipeline's listings by pipeline_name", async () => {
    const requests = mockPostgrest({ listingCount: 1 });

    await resetPipelineCommand({ name: "world-bank__wdi" });

    const listingsDelete = getDeletes(requests).find((request) => {
      return request.table === "data_catalog_listings";
    });
    expect(listingsDelete?.params.toString()).toBe(
      "pipeline_name=eq.world-bank__wdi",
    );
  });

  it("throws naming the env file when the service role key is missing", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    mockPostgrest({ listingCount: 1 });

    await expect(resetPipelineCommand({ name: "socrata" })).rejects.toThrow(
      "SUPABASE_SERVICE_ROLE_KEY is not set in .env.development",
    );
  });

  it("deletes checkpoints even when the pipeline has no listings", async () => {
    const requests = mockPostgrest({ listingCount: 0, checkpointCount: 2 });

    await resetPipelineCommand({ name: "socrata" });

    expect(
      getDeletes(requests).map((request) => {
        return request.table;
      }),
    ).toEqual(["pipeline_scope_checkpoints", "data_catalog_listings"]);
  });

  it("deletes nothing else when deleting checkpoints fails", async () => {
    const recorded: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init?: { method?: string }) => {
        const table = new URL(input).pathname.replace("/rest/v1/", "");
        recorded.push(`${init?.method ?? "GET"} ${table}`);
        if (init?.method === "DELETE") {
          return new Response("boom", { status: 500 });
        }
        if (init?.method === "HEAD") {
          return new Response(null, {
            status: 200,
            headers: { "content-range": "*/3" },
          });
        }
        return new Response("[]");
      }),
    );

    await expect(resetPipelineCommand({ name: "socrata" })).rejects.toThrow(
      "500",
    );
    expect(
      recorded.filter((request) => {
        return request.startsWith("DELETE");
      }),
    ).toEqual(["DELETE pipeline_scope_checkpoints"]);
  });

  it("refuses to delete when the in-use list may be truncated", async () => {
    const requests = mockPostgrest({
      listingCount: 3,
      inUseRows: Array.from({ length: 1000 }, (_, index) => {
        return { ...IN_USE_ROW, dataset_id: `dataset-${index}` };
      }),
    });

    await expect(resetPipelineCommand({ name: "socrata" })).rejects.toThrow(
      "may be truncated",
    );
    expect(getDeletes(requests)).toEqual([]);
  });
});
