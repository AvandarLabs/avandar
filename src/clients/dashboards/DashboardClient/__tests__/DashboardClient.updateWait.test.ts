import { describe, expect, it, vi } from "vitest";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

const { report, fail } = vi.hoisted(() => ({ report: vi.fn(), fail: vi.fn() }));
vi.mock("@/lib/offline/AppUpdateWait/AppUpdateWait", () => ({ AppUpdateWait: { reportError: report } }));
vi.mock("$/platform/waitForPlatform/waitForPlatform.ts", () => ({ waitForPlatform: async () => "web" }));
vi.mock("$/db/supabase/AvaSupabase", () => {
  const query = { select: () => query, eq: () => query, maybeSingle: () => query, throwOnError: fail };
  return { AvaSupabase: { db: () => ({ from: () => query }) } };
});
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createAgentGadgetContextLoader } from "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { updateDashboardRowIfUnchanged } from "@/clients/dashboards/updateDashboardRowIfUnchanged";

const error = Object.assign(new Error("Could not find the table 'public.dashboards' in the schema cache"), { code: "PGRST205" });
describe("dashboard update errors", () => {
  it("reports an imperative dashboard read failure before rethrowing", async () => {
    report.mockClear();
    fail.mockRejectedValue(error);
    await expect(DashboardClient.getById({ id: "dashboard" as Dashboard.Id })).rejects.toBe(error);
    expect(report).toHaveBeenCalledWith(error);
  });
  it("reports the read failure even when the agent loader catches it", async () => {
    report.mockClear();
    fail.mockRejectedValue(error);
    const ref = { gadgetType: "dashboard" as const, gadgetId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", subId: null };
    const contexts = await createAgentGadgetContextLoader("workspace" as Workspace.Id).load([ref]);
    expect(contexts.get(ChatMentionToken.buildRefKey(ref))).toEqual({ kind: "unavailable", ref });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(error);
  });
  it("reports an optimistic row update failure before rethrowing", async () => {
    report.mockClear();
    const query = { update: () => query, eq: () => query, is: () => query, select: () => query, throwOnError: () => Promise.reject(error) };
    const dbClient = { from: () => query } as unknown as AvaSupabaseDBClient;
    await expect(updateDashboardRowIfUnchanged({ dbClient, dashboard: { id: "dashboard" as Dashboard.Id, updatedAt: "now", snapshotRevision: undefined, snapshotTransitionKind: undefined, snapshotTransitionRevision: undefined }, dbUpdate: {} })).rejects.toBe(error);
    expect(report).toHaveBeenCalledWith(error);
  });
});
