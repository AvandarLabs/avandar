import { propEq, propNotEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { createOfflineDataAgent } from "@/lib/agent/dataAgent/offline/createOfflineDataAgent/createOfflineDataAgent";
import {
  prepareHandedOffSession,
  SESSION_QUESTIONS,
} from "./offlineAgentAbortSession.fixtures";
import type { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import type { createLocalModelStreamFn } from "@/lib/agent/localModels/createLocalModelStreamFn/createLocalModelStreamFn";

type ReplyGate = NonNullable<
  Parameters<typeof createLocalModelStreamFn>[0]["isReplyAllowed"]
>;
type DashboardOffer = NonNullable<
  Parameters<typeof createDataAgent>[0]["shouldOfferDashboardTool"]
>;
const gates = vi.hoisted(() => {
  return {
    current: undefined as ReplyGate | undefined,
    offer: undefined as DashboardOffer | undefined,
  };
});
vi.mock(
  "@/lib/agent/dataAgent/createDataAgent/createDataAgent",
  async (original) => {
    const actual =
      await original<
        typeof import("@/lib/agent/dataAgent/createDataAgent/createDataAgent")
      >();
    return {
      ...actual,
      createDataAgent: (
        options: Parameters<typeof actual.createDataAgent>[0],
      ) => {
        gates.offer = options.shouldOfferDashboardTool;
        return actual.createDataAgent(options);
      },
    };
  },
);
vi.mock(
  "@/lib/agent/localModels/createLocalModelStreamFn/createLocalModelStreamFn",
  async (original) => {
    const actual =
      await original<
        typeof import("@/lib/agent/localModels/createLocalModelStreamFn/createLocalModelStreamFn")
      >();
    return {
      ...actual,
      createLocalModelStreamFn: (
        options: Parameters<typeof actual.createLocalModelStreamFn>[0],
      ) => {
        gates.current = options.isReplyAllowed;
        return actual.createLocalModelStreamFn(options);
      },
    };
  },
);

describe("offline session state after a stopped ask", () => {
  it.each([
    { keptRoute: "data", surface: "page", aborts: true },
    { keptRoute: "data", surface: "tray", aborts: true },
    { keptRoute: "chat", surface: "page", aborts: true },
    { keptRoute: "chat", surface: "tray", aborts: true },
    { keptRoute: "data", surface: "page", aborts: false },
    { keptRoute: "chat", surface: "tray", aborts: false },
  ] as const)(
    "uses the last committed route/context after settlement: $keptRoute $surface aborted=$aborts",
    async (options) => {
      const harness = await prepareHandedOffSession(options);
      const canceledSchema = JSON.stringify(harness.canceledAnswer.jsonSchema);
      expect(canceledSchema).toContain('"reply"');
      expect(canceledSchema).toContain('"rename_dashboard"');
      expect(canceledSchema).toContain('"add_dashboard_block"');
      const settled = await harness.settle();
      expect
        .soft(settled.error)
        .toMatchObject(
          options.aborts
            ? { name: "AbortError" }
            : { message: "Local model failed after hand-off" },
        );
      expect
        .soft(
          gates.current!(
            createPartialDoubleForTest<Parameters<ReplyGate>[0]>({
              messages: [],
            }),
          ),
        )
        .toBe(options.aborts ? options.keptRoute === "chat" : true);
      expect.soft(gates.offer!()).toBe(!options.aborts);
      const after = harness.agent.agent.state.messages;
      expect(after[0]).toEqual(harness.handoffSystem[0]);
      if (options.aborts) {
        expect
          .soft(after.filter(propNotEq("role", "system")))
          .toEqual(harness.keptTranscript.filter(propNotEq("role", "system")));
      }
      expect((await harness.successor()).text).toBe("Successor answer");
      const routes = harness.requests.filter(propEq("modelId", "router-model"));
      expect(routes).toHaveLength(2);
      expect.soft(routes[1]!.messages).toEqual([
        routes[0]!.messages[0],
        {
          role: "user",
          content: `Datasets: us.csv\nPrevious message: ${options.aborts ? SESSION_QUESTIONS.kept : SESSION_QUESTIONS.canceled}\nMessage: ${SESSION_QUESTIONS.successor}`,
        },
      ]);
      const successorRequest =
        harness.requests[harness.requests.indexOf(harness.canceledAnswer) + 2]!;
      expect(successorRequest.modelId).toBe("answer-model");
      const schema = JSON.stringify(successorRequest.jsonSchema);
      expect
        .soft(schema.includes('"reply"'))
        .toBe(options.keptRoute === "chat");
      expect.soft(schema.includes('"rename_dashboard"')).toBe(!options.aborts);
      expect
        .soft(schema.includes('"add_dashboard_block"'))
        .toBe(!options.aborts);
      if (options.aborts) {
        expect(successorRequest.messages[0]).toEqual(
          harness.firstAnswer.messages[0],
        );
        expect(JSON.stringify(successorRequest.messages)).not.toContain(
          "CanceledSessionTitle",
        );
      }
      expect(
        vi.mocked(harness.host.readColumnValues).mock.calls.filter(([sql]) => {
          return sql.includes("concat_ws");
        }),
      ).toHaveLength(1);
    },
  );

  it("stops nonempty offline profiling on abort without caching partial profiles", async () => {
    let resolveSummary!: (rows: string[]) => void;
    const readColumnValues = vi
      .fn()
      .mockImplementationOnce(() => {
        return new Promise<string[]>((resolve) => {
          resolveSummary = resolve;
        });
      })
      .mockResolvedValue(["2\t2"]);
    const host = {
      showQuery: vi.fn(),
      readColumnValues,
      askUser: vi.fn(),
      approveValuesForModel: vi.fn().mockResolvedValue(true),
    };
    const llm = {
      complete: vi.fn().mockResolvedValue({
        text: JSON.stringify({ action: "reply", text: "Hi!" }),
        promptTokens: 1,
        completionTokens: 1,
      }),
    };
    const datasets = [
      {
        id: "ds-1",
        name: "Cases",
        columns: [{ name: "status", dataType: "VARCHAR" }],
      },
      {
        id: "ds-2",
        name: "Regions",
        columns: [{ name: "region", dataType: "VARCHAR" }],
      },
    ];
    const agent = createOfflineDataAgent({
      datasets,
      host,
      llm,
      models: { answer: "local-answer" },
      contextWindow: 4096,
      today: "2026-12-21",
    });

    const controller = new AbortController();
    const firstAsk = agent.ask({
      message: "Hello",
      signal: controller.signal,
    });
    await vi.waitFor(() => {
      expect(resolveSummary).toBeDefined();
    });
    controller.abort();
    resolveSummary(["2\t2"]);
    await expect(firstAsk).rejects.toMatchObject({ name: "AbortError" });
    // Second dataset summary and distinct-value reads must not run after abort.
    expect(readColumnValues).toHaveBeenCalledTimes(1);

    // Successor turn runs profiling cleanly (no partial profile cached).
    readColumnValues.mockClear();
    await agent.ask({ message: "Hello" });
    expect(readColumnValues.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
