import { afterEach, describe, expect, it, vi } from "vitest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createConversationAgentHost } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/createConversationAgentHost/createConversationAgentHost";
import * as BoundaryConsent from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import { createSqlPlaceholderVault } from "@/lib/agent/dataAgent/pagePrivacy/SqlPlaceholderVault";
import {
  deferredOwnership as _deferred,
  makeOwnershipTurn as _makeTurn,
} from "./dataAgentTurnHelpers.ownership.fixtures";
import type {
  AgentConversationState,
  DataAgentTurnOptions,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("dataAgentTurnHelpers deferred lookup consent", () => {
  it("releases no matched values or records when stopped during deferred lookup consent", async () => {
    const controller = new AbortController();
    const setPendingClarification = vi.fn();
    const turn = _makeTurn({
      turnCancelSignal: controller.signal,
      chatPanelDispatch: { setPendingClarification } as never,
    });
    const state: AgentConversationState = {
      sqlVault: createSqlPlaceholderVault(),
      turnRef: { current: turn },
      results: [],
      resultsByTurn: [],
      dashboardCards: [],
    };
    const host = createConversationAgentHost(state);
    const readSpy = vi
      .spyOn(host, "readColumnValues")
      .mockResolvedValueOnce(["Open"])
      .mockResolvedValueOnce([]);
    const askUserSpy = vi.spyOn(host, "askUser");
    let resolveConsent!: (ok: boolean) => void;
    vi.spyOn(host, "approveValuesForModel").mockImplementationOnce(() => {
      return new Promise<boolean>((resolve) => {
        resolveConsent = resolve;
      });
    });

    const datasetId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const runState = createDataAgentRunState();
    const tool = createLookupValuesTool({
      host,
      aliases: SqlTableAlias.fromSchema({
        datasets: [{ id: datasetId, name: "cases.csv" }],
      }),
      datasets: [
        {
          id: datasetId,
          name: "cases.csv",
          columns: [{ name: "status", dataType: "VARCHAR" }],
        },
      ],
      state: runState,
    });

    const running = tool.execute("call-1", {
      table: "t0",
      column: "status",
      values: [
        { named: "Open", forms: [] },
        { named: "Pending", forms: [] },
      ],
      question: "Which status?",
    });

    await vi.waitFor(() => {
      expect(resolveConsent).toBeDefined();
    });
    // Stop while consent is pending, then resolve consent.
    controller.abort();
    resolveConsent(true);
    const result = await running;

    // Only the 2 initial match reads ran; list query and card did not run.
    expect.soft(JSON.stringify(result.content)).not.toContain("Open");
    expect.soft(runState.valuesSentToModel).toEqual([]);
    expect.soft(runState.questions).toEqual([]);
    expect(readSpy).toHaveBeenCalledTimes(2);
    expect(askUserSpy).not.toHaveBeenCalled();
    expect(setPendingClarification).not.toHaveBeenCalled();
  });

  it("releases no picked values or records when stopped during picked-value consent", async () => {
    const consent = _deferred<boolean>();
    let isActive = true;
    const host = createPartialDoubleForTest<DataAgentHost>({
      readColumnValues: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(["Late picked value"]),
      askUser: vi
        .fn()
        .mockResolvedValue({ kind: "picked", values: ["Late picked value"] }),
      approveValuesForModel: vi.fn().mockReturnValue(consent.promise),
      isTurnActive: () => {
        return isActive;
      },
    });
    const dataset = {
      id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      name: "Cases",
      columns: [{ name: "status", dataType: "VARCHAR" }],
    };
    const runState = createDataAgentRunState();
    const tool = createLookupValuesTool({
      host,
      aliases: SqlTableAlias.fromSchema({ datasets: [dataset] }),
      datasets: [dataset],
      state: runState,
    });
    const pending = tool.execute("pick-1", {
      table: "t0",
      column: "status",
      values: [{ named: "Pending", forms: [] }],
      question: "Which status?",
    });
    await vi.waitFor(() => {
      return expect(host.approveValuesForModel).toHaveBeenCalledTimes(1);
    });
    isActive = false;
    consent.resolve(true);
    const result = await pending;
    expect
      .soft(JSON.stringify(result.content))
      .not.toContain("Late picked value");
    expect.soft(runState.valuesSentToModel).toEqual([]);
    expect.soft(runState.questions).toEqual([]);
    expect(host.readColumnValues).toHaveBeenCalledTimes(2);
    expect(host.askUser).toHaveBeenCalledTimes(1);
  });

  it.each(["stopped", "replaced"])(
    "rejects late inner consent for a %s host turn",
    async (kind) => {
      const controller = new AbortController();
      const consent =
        _deferred<
          Awaited<
            ReturnType<typeof BoundaryConsent.decideIfDataCanCrossBoundary>
          >
        >();
      const consentSpy = vi
        .spyOn(BoundaryConsent, "decideIfDataCanCrossBoundary")
        .mockReturnValue(consent.promise);
      const turn = _makeTurn({
        turnCancelSignal: controller.signal,
        currentUser: createPartialDoubleForTest<
          NonNullable<DataAgentTurnOptions["currentUser"]>
        >({ id: "test-user" }),
      });
      const state: AgentConversationState = {
        sqlVault: createSqlPlaceholderVault(),
        turnRef: { current: turn },
        results: [],
        resultsByTurn: [],
        dashboardCards: [],
      };
      const host = createConversationAgentHost(state);
      const pending = host.approveValuesForModel({
        values: ["Open"],
        reason: "matched_lookup",
      });
      await vi.waitFor(() => {
        expect(consentSpy).toHaveBeenCalledTimes(1);
      });
      if (kind === "stopped") {
        controller.abort();
      } else {
        state.turnRef.current = _makeTurn();
      }
      consent.resolve(
        createPartialDoubleForTest<
          Extract<BoundaryConsent.CrossBoundaryResult, { approved: true }>
        >({ approved: true }),
      );
      expect(await pending).toBe(false);
    },
  );
});
