import "./chatTurnOwnership.setup";
// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { runDataAgentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn";
import { runOfflineDataAgentTurn } from "@/components/ChatPanel/useAvandarChatRuntime/runOfflineDataAgentTurn/runOfflineDataAgentTurn";
import {
  deferredOwnership,
  makeOwnershipTurn,
} from "../dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.ownership.fixtures";
import {
  makeOuterEntryHarness,
  outerEntry,
} from "./chatTurnOwnership.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AgentPageInputs } from "../dataAgentTurnHelpers/buildAgentTurnInputs/buildAgentTurnInputs";

describe("validated ownership at the actual outer adapter entry", () => {
  it.each([
    [false, "gadget"],
    [true, "gadget"],
    [false, "consent"],
    [true, "consent"],
  ] as const)(
    "keeps the newer ask when older setup finishes last, offline=%s phase=%s",
    async (offline, phase) => {
      outerEntry.offline = offline;
      const harness = makeOuterEntryHarness();
      const gate = deferredOwnership<unknown>();
      if (phase === "gadget") {
        harness.contextTrayRef.current = [
          {
            gadgetType: "dashboard",
            gadgetId: "context-dashboard",
            subId: null,
          },
        ];
        outerEntry.loadGadgets.mockReturnValueOnce(gate.promise);
      } else {
        outerEntry.consent.mockReturnValueOnce(gate.promise);
      }
      const older = harness.run("Older question");
      await vi.waitFor(() => {
        expect(
          phase === "gadget" ? outerEntry.loadGadgets : outerEntry.consent,
        ).toHaveBeenCalledTimes(1);
      });
      const newer = await harness.run("Newest question");
      gate.resolve(phase === "gadget" ? new Map() : { approved: true });
      const old = await older;
      expect
        .soft(newer.content)
        .toEqual([{ type: "text", text: "Newest answer" }]);
      expect.soft(old.content).toEqual([]);
      expect(
        harness.agents.flatMap((agent) => {
          return vi.mocked(agent.ask).mock.calls;
        }),
      ).toHaveLength(1);
    },
  );

  it.each([false, true])(
    "shares outer claims across hosted and offline conversation maps, firstOffline=%s",
    async (firstOffline) => {
      const harness = makeOuterEntryHarness();
      const gate = deferredOwnership<unknown>();
      outerEntry.offline = firstOffline;
      harness.contextTrayRef.current = [
        { gadgetType: "dashboard", gadgetId: "context-dashboard", subId: null },
      ];
      outerEntry.loadGadgets.mockReturnValueOnce(gate.promise);
      const older = harness.run("Older question");
      await vi.waitFor(() => {
        expect(outerEntry.loadGadgets).toHaveBeenCalledTimes(1);
      });
      outerEntry.offline = !firstOffline;
      const newer = await harness.run("Newest question");
      gate.resolve(new Map());
      expect.soft((await older).content).toEqual([]);
      expect
        .soft(newer.content)
        .toEqual([{ type: "text", text: "Newest answer" }]);
      expect(
        harness.agents.flatMap((agent) => {
          return vi.mocked(agent.ask).mock.calls;
        }),
      ).toHaveLength(1);
    },
  );

  it.each([
    [false, "aborted"],
    [true, "aborted"],
    [false, "stale"],
    [true, "stale"],
  ] as const)(
    "does not let an invalid direct runner displace the valid outer owner, offline=%s invalid=%s",
    async (offline, invalid) => {
      outerEntry.offline = offline;
      const harness = makeOuterEntryHarness();
      const gate = deferredOwnership<{
        pageContext: { app: "data-explorer" };
      }>();
      outerEntry.readPage.mockReturnValueOnce(gate.promise);
      const newest = harness.run("Newest question");
      await vi.waitFor(() => {
        expect(outerEntry.readPage).toHaveBeenCalledTimes(1);
      });
      const controller = new AbortController();
      if (invalid === "aborted") {
        controller.abort();
      }
      const turn = makeOwnershipTurn({
        workspaceId: harness.workspaceId as Workspace.Id,
        chatGeneration: 0,
        abortSignal: controller.signal,
        isStale: () => {
          return invalid === "stale";
        },
      });
      const runner = offline ? runOfflineDataAgentTurn : runDataAgentTurn;
      const bad = runner(
        turn,
        createPartialDoubleForTest<AgentPageInputs>({
          pathname: "/acme/invalid",
        }),
      );
      if (invalid === "aborted") {
        await expect(bad).rejects.toMatchObject({ name: "AbortError" });
      } else {
        expect((await bad).content).toEqual([]);
      }
      gate.resolve({ pageContext: { app: "data-explorer" } });
      expect((await newest).content).toEqual([
        { type: "text", text: "Newest answer" },
      ]);
      expect(
        harness.agents.flatMap((agent) => {
          return vi.mocked(agent.ask).mock.calls;
        }),
      ).toHaveLength(1);
    },
  );
});
