import "./chatTurnOwnership.setup";
import { expect, it, vi } from "vitest";
import { DATASET_TOKEN } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { deferredOwnership } from "../dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.ownership.fixtures";
import { TurnOwnershipTracker } from "../dataAgentTurnHelpers/TurnOwnershipTracker";
import {
  makeOuterEntryHarness,
  outerEntry,
  setOuterAgentMode,
} from "./chatTurnOwnership.fixtures";

it.each([
  [
    "drops a late offline fallback and keeps the newer hosted turn's state",
    "fallback",
  ],
  [
    "answers both overlapping hosted turns without claiming agent ownership",
    "plain hosted",
  ],
  [
    "drops a late offline fallback and keeps the newer offline turn's state",
    "newer claim",
  ],
])("%s", async (_claim, scenario) => {
  setOuterAgentMode({ enabled: false, mode: "hosted", bundle: false });
  const harness = makeOuterEntryHarness();
  const claim = vi.spyOn(TurnOwnershipTracker, "claimTurnAtAdapterEntry");
  const gate = deferredOwnership<unknown>();
  outerEntry.loadGadgets.mockReturnValueOnce(gate.promise);
  const older = harness.run(`Older question ${DATASET_TOKEN}`);
  await vi.waitFor(() => {
    expect(outerEntry.loadGadgets).toHaveBeenCalledTimes(1);
  });
  if (scenario === "newer claim") {
    setOuterAgentMode({ enabled: false, mode: "offline" });
  }
  const newer = await harness.run("Newest question");
  const keptState = structuredClone(harness.lastTurnRef.current);
  if (scenario !== "newer claim") {
    expect(claim).not.toHaveBeenCalled();
    expect(newer.content).toEqual([{ type: "text", text: "Hosted answer" }]);
  } else {
    expect(newer.content).toEqual([{ type: "text", text: "Newest answer" }]);
  }
  if (scenario !== "plain hosted") {
    setOuterAgentMode({ enabled: false, mode: "hosted" });
    outerEntry.post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  }
  gate.resolve(new Map());
  const oldResult = await older;
  if (scenario === "plain hosted") {
    expect(oldResult.content).toEqual([
      { type: "text", text: "Hosted answer" },
    ]);
    expect(outerEntry.post).toHaveBeenCalledTimes(2);
    expect(claim).not.toHaveBeenCalled();
    expect(harness.agents).toHaveLength(0);
    expect(harness.lastTurnRef.current?.messagesKey).toContain(
      "Older question",
    );
  } else {
    expect(oldResult.content).toEqual([]);
    expect(harness.lastTurnRef.current).toEqual(keptState);
    expect(harness.agents).toHaveLength(scenario === "newer claim" ? 1 : 0);
    expect(outerEntry.offerFallback).toHaveBeenCalledTimes(1);
  }
  expect(
    harness.agents.every((agent) => {
      return vi.mocked(agent.agent.abort).mock.calls.length === 0;
    }),
  ).toBe(true);
});

it("acquires a valid late fallback claim and makes it stale when the next default local ask enters", async () => {
  setOuterAgentMode({ enabled: false, mode: "hosted", bundle: false });
  const harness = makeOuterEntryHarness();
  outerEntry.post.mockImplementationOnce(() => {
    outerEntry.bundle = true;
    return Promise.reject(new TypeError("Failed to fetch"));
  });
  const gate = deferredOwnership<unknown>();
  outerEntry.readPage.mockReturnValueOnce(gate.promise);
  const older = harness.run("Older fallback question");
  await vi.waitFor(() => {
    expect(outerEntry.readPage).toHaveBeenCalledTimes(1);
  });
  gate.resolve({ pageContext: { app: "data-explorer" } });
  expect((await older).content).toEqual([
    { type: "text", text: "Older answer" },
  ]);
  const conversation = outerEntry.conversations[0]!;
  const acquired = conversation.turnRef.current;
  expect(acquired.ownershipClaim).toBeDefined();
  expect(acquired.isStale?.()).toBe(false);
  setOuterAgentMode({ enabled: false, mode: "offline" });
  const newer = await harness.run("Newest question");
  expect(newer.content).toEqual([{ type: "text", text: "Newest answer" }]);
  expect(acquired.isStale?.()).toBe(true);
});
