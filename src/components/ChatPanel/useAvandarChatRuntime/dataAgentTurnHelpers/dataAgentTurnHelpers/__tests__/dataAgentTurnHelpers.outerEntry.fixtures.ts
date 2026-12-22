import { vi } from "vitest";
import { outerEntry } from "./dataAgentTurnHelpers.outerEntry.setup";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createTestAdapter } from "@/components/ChatPanel/useAvandarChatRuntime/createChatModelAdapter/__tests__/createChatModelAdapter.fixtures";
import { MODEL, scriptedStream, textMessage, createEndingStreamFn } from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { applyDashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { DataAgent, createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { SubmitDashboardEditOptions } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import type { ChatModelAdapter, ChatModelRunResult } from "@assistant-ui/react";


type CreateDataAgentOptions = Parameters<typeof createDataAgent>[0];
type AgentFactory = (options: CreateDataAgentOptions) => DataAgent;

/** Uses actual adapters, runners, conversation hosts, Pi asks and editor effects. */
export function makeOuterEntryHarness() {
  const workspaceId = `outer-entry-${crypto.randomUUID()}`;
  const pathnameRef = { current: "/acme/first" };
  const contextTrayRef = { current: [] as readonly Gadget.Ref[] };
  let editorData = upgradeAvaPageData({ root: { props: { title: "Current" } }, content: [] });
  const initial = JSON.stringify(editorData);
  const route = { dashboardId: "current-dashboard", epoch: 1 };
  const submit = vi.fn(async (input: SubmitDashboardEditOptions) => {
    editorData = applyDashboardEdit({ data: editorData, edit: input.edit }).data;
    return "applied" as const;
  });
  const dispatch = { setPendingClarification: vi.fn() };
  const adapter = createTestAdapter("data-explorer", createPartialDoubleForTest<NonNullable<Parameters<typeof createTestAdapter>[1]>>({
    workspaceIdRef: { current: workspaceId },
    workspaceRef: { current: { id: workspaceId, slug: "acme" } },
    userRef: { current: { id: "user-1" } },
    pathnameRef, contextTrayRef, chatPanelDispatch: dispatch,
    dashboardEditorStateRef: { get current() { return { activeDashboardId: route.dashboardId, editorData }; } },
    dashboardEditBridge: { getRoute: () => { return route; }, submit },
  }));
  const payloads: string[] = [];
  const replies: Awaited<ReturnType<DataAgent["ask"]>>[] = [];
  const agents: DataAgent[] = [];
  let nextMessage = (payload: string): AssistantMessage => {
    return textMessage(payload.includes("Newest") ? "Newest answer" : "Older answer");
  };
  outerEntry.buildAgent.mockImplementation((options: CreateDataAgentOptions, factory: AgentFactory) => {
    vi.spyOn(options.host, "readColumnValues").mockResolvedValue(["Late approved value"]);
    const aborted = createEndingStreamFn("aborted");
    const agent = factory({
      datasets: options.datasets, host: options.host, today: "2026-12-22",
      policy: { primary: { model: MODEL, thinkingLevel: "off" } },
      streamFn: (...args) => {
        const payload = JSON.stringify(args[1].messages);
        payloads.push(payload);
        return args[2]?.signal?.aborted ? aborted(...args) : scriptedStream([nextMessage(payload)])(...args);
      },
    });
    vi.spyOn(agent.agent, "abort");
    const ask = agent.ask;
    agent.ask = vi.fn(async (...args) => { const reply = await ask(...args); replies.push(reply); return reply; });
    agents.push(agent);
    return agent;
  });
  return {
    workspaceId, pathnameRef, contextTrayRef, dispatch, submit, payloads, replies, agents,
    initial, read: () => { return JSON.stringify(editorData); },
    setModel: (script: typeof nextMessage) => { nextMessage = script; },
    run: async (question: string, history: readonly string[] = []): Promise<ChatModelRunResult> => {
      return await adapter.run(createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({ messages: [...history, question].map((text, i) => {
        return { role: i % 2 === 0 ? "user" : "assistant", content: [{ type: "text", text }], metadata: {} };
      }) })) as ChatModelRunResult;
    },
  };
}

export { outerEntry };
