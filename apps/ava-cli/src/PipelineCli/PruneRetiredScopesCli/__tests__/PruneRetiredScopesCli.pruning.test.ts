/** Pruning behavior and guard tests for `pruneRetiredScopesCommand`. */

import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { fetchLivePipelineScopes } from "@ava-cli/PipelineCli/fetchLivePipelineScopes/fetchLivePipelineScopes";
import { pruneRetiredScopesCommand } from "@ava-cli/PipelineCli/PruneRetiredScopesCli/PruneRetiredScopesCli";
import { promptToConfirmReset } from "@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  getCombinedLogs,
  getPruneCalls,
  IN_USE_ONLY_COUNTS,
  LIVE,
  mockScopeRpcs,
  OTHER_RETIRED,
  RETIRED,
} from "./PruneRetiredScopesCli.fixtures";

vi.mock("@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts", () => {
  return {
    promptToConfirmReset: vi.fn(async () => {
      return true;
    }),
    promptForInUseListingsChoice: vi.fn(),
  };
});

vi.mock(
  "@ava-cli/PipelineCli/fetchLivePipelineScopes/fetchLivePipelineScopes",
  () => {
    return {
      fetchLivePipelineScopes: vi.fn(async () => {
        return [
          { driveKey: "https://data.humdata.org", scopeKeys: ["format:csv"] },
        ];
      }),
    };
  },
);

describe("pruneRetiredScopesCommand (pruning)", () => {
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

  it("dry-runs each retired scope, prints it, and changes nothing with --dry-run", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: true,
      local: false,
    });

    expect([
      getPruneCalls(posts),
      vi.mocked(promptToConfirmReset).mock.calls.length,
      getCombinedLogs(),
    ]).toEqual([
      [
        {
          p_pipeline_name: "hdx",
          p_scope_key: "format:parquet",
          p_drive_key: "https://data.humdata.org",
          p_is_dry_run: true,
        },
      ],
      0,
      expect.stringContaining(
        "https://data.humdata.org [format:parquet]: delete 2 listing(s)",
      ),
    ]);
  });

  it("prunes each retired scope for real once confirmed", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    expect(
      getPruneCalls(posts).map((body) => {
        return (body as { p_is_dry_run: boolean }).p_is_dry_run;
      }),
    ).toEqual([true, false]);
  });

  it("changes nothing when the prune is declined", async () => {
    vi.mocked(promptToConfirmReset).mockResolvedValueOnce(false);
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    expect(getPruneCalls(posts)).toHaveLength(1);
  });

  it("reports that nothing is retired and prunes nothing", async () => {
    const posts = mockScopeRpcs([LIVE]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    expect([getPruneCalls(posts), getCombinedLogs()]).toEqual([
      [],
      expect.stringContaining("no retired scopes"),
    ]);
  });

  it.each(["production", "demo"])(
    "refuses --local against --env %s before reading anything",
    async (envName) => {
      vi.mocked(AvaEnv.getLoadedEnvName).mockReturnValue(envName);
      const posts = mockScopeRpcs([RETIRED]);

      await expect(
        pruneRetiredScopesCommand({ name: "hdx", isDryRun: true, local: true }),
      ).rejects.toThrow("--local");
      expect([posts, vi.mocked(fetchLivePipelineScopes).mock.calls]).toEqual([
        [],
        [],
      ]);
    },
  );

  it("prunes nothing and rethrows when the live scopes cannot be read", async () => {
    vi.mocked(fetchLivePipelineScopes).mockRejectedValueOnce(
      new Error("server down"),
    );
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await expect(
      pruneRetiredScopesCommand({ name: "hdx", isDryRun: false, local: false }),
    ).rejects.toThrow("server down");
    expect(getPruneCalls(posts)).toEqual([]);
  });

  it("dry-runs only the scope named by --scope", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED, OTHER_RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      scope: "all",
      isDryRun: true,
      local: false,
    });

    expect(getPruneCalls(posts)).toEqual([
      {
        p_pipeline_name: "hdx",
        p_scope_key: "all",
        p_drive_key: "https://retired.invalid",
        p_is_dry_run: true,
      },
    ]);
  });

  it("rejects an invalid --scope before any request", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await expect(
      pruneRetiredScopesCommand({
        name: "hdx",
        scope: "Format CSV",
        isDryRun: true,
        local: false,
      }),
    ).rejects.toThrow("Invalid scope key: Format CSV");
    expect([posts, vi.mocked(fetchLivePipelineScopes).mock.calls]).toEqual([
      [],
      [],
    ]);
  });

  it("skips a retired scope whose listings workspaces all still use", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED, OTHER_RETIRED], {
      "format:parquet": IN_USE_ONLY_COUNTS,
    });

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    expect([
      getPruneCalls(posts).map((body) => {
        const { p_scope_key, p_is_dry_run } = body as {
          p_scope_key: string;
          p_is_dry_run: boolean;
        };
        return `${p_scope_key} ${p_is_dry_run}`;
      }),
      vi.mocked(promptToConfirmReset).mock.calls,
      getCombinedLogs(),
    ]).toEqual([
      ["format:parquet true", "all true", "all false"],
      [["Prune 1 retired scope(s) of hdx?"]],
      expect.stringContaining(
        "https://data.humdata.org [format:parquet]: kept 4 listing(s) a workspace uses; nothing to prune",
      ),
    ]);
  });

  it("finishes without asking when every retired scope is only in use", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED], {
      "format:parquet": IN_USE_ONLY_COUNTS,
    });

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    expect([
      getPruneCalls(posts).length,
      vi.mocked(promptToConfirmReset).mock.calls.length,
    ]).toEqual([1, 0]);
  });
});
