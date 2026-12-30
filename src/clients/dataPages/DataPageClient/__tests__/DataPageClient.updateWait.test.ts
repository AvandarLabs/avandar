import { describe, expect, it, vi } from "vitest";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

const { report, fail } = vi.hoisted(() => {
  return { report: vi.fn(), fail: vi.fn() };
});
vi.mock("@/lib/offline/AppUpdateWait/AppUpdateWait", () => {
  return {
    AppUpdateWait: { reportError: report },
  };
});
vi.mock("$/platform/waitForPlatform/waitForPlatform.ts", () => {
  return {
    waitForPlatform: async () => {
      return "web";
    },
  };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  const query = {
    select: () => {
      return query;
    },
    eq: () => {
      return query;
    },
    maybeSingle: () => {
      return query;
    },
    throwOnError: fail,
  };
  return {
    AvaSupabase: {
      db: () => {
        return {
          from: () => {
            return query;
          },
        };
      },
    },
  };
});
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { updateDataPageRowIfUnchanged } from "@/clients/dataPages/updateDataPageRowIfUnchanged";
import { createAgentGadgetContextLoader } from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader";

const error = Object.assign(
  new Error("Could not find the table 'public.data_pages' in the schema cache"),
  { code: "PGRST205" },
);
describe("dashboard update errors", () => {
  it("reports an imperative dashboard read failure before rethrowing", async () => {
    report.mockClear();
    fail.mockRejectedValue(error);
    await expect(
      DataPageClient.getById({ id: "data_page" as DataPage.Id }),
    ).rejects.toBe(error);
    expect(report).toHaveBeenCalledWith(error);
  });
  it("reports the read failure even when the agent loader catches it", async () => {
    report.mockClear();
    fail.mockRejectedValue(error);
    const ref = {
      gadgetType: "data_page" as const,
      gadgetId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      subId: null,
    };
    const contexts = await createAgentGadgetContextLoader(
      "workspace" as Workspace.Id,
    ).load([ref]);
    expect(contexts.get(ChatMentionToken.buildRefKey(ref))).toEqual({
      kind: "unavailable",
      ref,
    });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(error);
  });
  it("reports an optimistic row update failure before rethrowing", async () => {
    report.mockClear();
    const query = {
      update: () => {
        return query;
      },
      eq: () => {
        return query;
      },
      is: () => {
        return query;
      },
      select: () => {
        return query;
      },
      throwOnError: () => {
        return Promise.reject(error);
      },
    };
    const dbClient: AvaSupabaseDBClient = {
      from: () => {
        return query;
      },
    } as never;
    await expect(
      updateDataPageRowIfUnchanged({
        dbClient,
        dataPage: {
          id: "data_page" as DataPage.Id,
          updatedAt: "now",
          snapshotRevision: undefined,
          snapshotTransitionKind: undefined,
          snapshotTransitionRevision: undefined,
        },
        dbUpdate: {},
      }),
    ).rejects.toBe(error);
    expect(report).toHaveBeenCalledWith(error);
  });
});
