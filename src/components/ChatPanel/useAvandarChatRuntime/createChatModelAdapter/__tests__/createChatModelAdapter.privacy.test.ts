// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatMentionToken } from "$/agent/mentions/ChatMentionToken";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { OfflineAnswerMessage } from "@/components/ChatPanel/OfflineAnswerMessage/OfflineAnswerMessage";
import {
  createTestAdapter,
  PERSONAL_TILE,
  PERSONAL_TILE_REF,
  PERSONAL_TILE_TOKEN,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";

const {
  apiPostMock,
  runOfflineDataAgentTurnMock,
  runOfflineChatTurnMock,
  runDataAgentTurnMock,
  isAgentEnabledMock,
  offerOfflineFallbackMock,
  loadGadgetsMock,
  detectBiasMock,
  decideConsentMock,
  applyResponseMock,
  createLoaderMock,
} = vi.hoisted(() => {
  return {
    applyResponseMock: vi.fn(),
    createLoaderMock: vi.fn(),
    loadGadgetsMock: vi.fn(),
    detectBiasMock: vi.fn(),
    decideConsentMock: vi.fn(),
    apiPostMock: vi.fn(),
    runOfflineDataAgentTurnMock: vi.fn(),
    runOfflineChatTurnMock: vi.fn(),
    runDataAgentTurnMock: vi.fn(),
    isAgentEnabledMock: vi.fn(),
    offerOfflineFallbackMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return {
    PendingAcks: {
      prepareAckForText: vi.fn().mockResolvedValue(() => {
        return undefined;
      }),
    },
  };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runOfflineDataAgentTurn/runOfflineDataAgentTurn",
  () => {
    return { runOfflineDataAgentTurn: runOfflineDataAgentTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatTurn",
  () => {
    return { runOfflineChatTurn: runOfflineChatTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn",
  () => {
    return { runDataAgentTurn: runDataAgentTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback",
  () => {
    return { offerOfflineChatFallback: offerOfflineFallbackMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/agentMentions/createAgentGadgetContextLoader",
  () => {
    return {
      createAgentGadgetContextLoader: (...args: unknown[]) => {
        createLoaderMock(...args);
        return { load: loadGadgetsMock };
      },
    };
  },
);

vi.mock("@/components/privacy/privacy-helpers/detectBias/detectBias", () => {
  return { detectBias: detectBiasMock };
});

vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: decideConsentMock };
  },
);

vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return { DataAgentFeature: { isEnabled: isAgentEnabledMock } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse",
  () => {
    return {
      applyChatModelTurnResponse: async (options: {
        response: { assistantText: string };
      }) => {
        applyResponseMock(options);
        return {
          content: [{ type: "text", text: options.response.assistantText }],
        };
      },
    };
  },
);

function _mockTileMention(tile: { title: string; sql: string }): void {
  loadGadgetsMock.mockResolvedValue(
    new Map([
      [
        ChatMentionToken.buildRefKey(PERSONAL_TILE_REF),
        {
          kind: "dashboard_tile",
          ref: PERSONAL_TILE_REF,
          dashboardName: "Clinic",
          tile: { ...tile, chartType: "bar" },
        } satisfies AgentGadgetContext,
      ],
    ]),
  );
}

/** A thread that mentioned a tile with the switch on, then a follow-up. */
async function _askAfterTileMention({
  app,
  tile,
  overrides = {},
}: {
  app: ChatPageContext.T["app"];
  tile: { title: string; sql: string };
  overrides?: Partial<CreateChatModelAdapterOptions>;
}): Promise<string> {
  _mockTileMention(tile);
  await createTestAdapter(app, overrides).run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `Who is in ${PERSONAL_TILE_TOKEN}?` },
          ],
          metadata: {},
        },
        {
          role: "assistant",
          content: [{ type: "text", text: "Two people." }],
          metadata: {},
        },
        {
          role: "user",
          content: [{ type: "text", text: "And in total?" }],
          metadata: {},
        },
      ],
    }),
  );
  return JSON.stringify(apiPostMock.mock.calls[0]![0].body);
}

/** Posts a follow-up after an assistant reply stored with the offline mark. */
async function _postAfterOfflineReply(reply: string): Promise<string> {
  await createTestAdapter("dashboards").run(
    createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `Who is in ${PERSONAL_TILE_TOKEN}?` },
          ],
          metadata: {},
        },
        {
          // Stored with the offline answer mark, as an offline turn makes it.
          role: "assistant",
          content: [{ type: "text", text: reply }],
          metadata: OfflineAnswerMessage.mark({}).metadata,
        },
        {
          role: "user",
          content: [{ type: "text", text: "And in total?" }],
          metadata: {},
        },
      ],
    }),
  );
  return JSON.stringify(apiPostMock.mock.calls[0]![0].body);
}

/*
 * Today's chat goes to the hosted model, so a mention it names must be hidden
 * the way the agent path hides it: a title that looks personal becomes
 * "Untitled chart", and a value the gadget's own SQL filters on never reaches
 * the request.
 */
describe("createChatModelAdapter mention privacy leaks", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    apiPostMock
      .mockReset()
      .mockResolvedValue(
        Model.make("ChatResponse", { assistantText: "cloud reply" }),
      );
    loadGadgetsMock.mockReset();
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("never sends today's chat a mentioned title that looks personal, with the switch off", async () => {
    isAgentEnabledMock.mockReturnValue(false);

    const sent = await _askAfterTileMention({
      app: "dashboards",
      tile: {
        title: "Calls to jane.doe@example.com",
        sql: "SELECT 1",
      },
    });

    expect(sent).not.toContain("jane.doe");
  });

  it("never sends today's chat a value the mentioned tile's own SQL filters on, in the case designer", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    const sent = await _askAfterTileMention({
      app: "case-manager",
      tile: {
        title: "Visits by Jane Doe",
        sql: `SELECT count(*) FROM t WHERE "patient_name" = 'Jane Doe'`,
      },
      overrides: {
        sessionKindRef: { current: "case-design" },
      } as Partial<CreateChatModelAdapterOptions>,
    });

    expect(sent).not.toContain("Jane");
  });
});

/*
 * An offline turn reads real mention names (`toLocalModelMessages`), so the
 * offline model's reply can quote one. That reply is stored as an assistant
 * message, and today's hosted chat posts every assistant message as written
 * unless scrubbed.
 */
describe("createChatModelAdapter offline reply privacy leaks", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    isAgentEnabledMock.mockReturnValue(false);
    apiPostMock
      .mockReset()
      .mockResolvedValue(
        Model.make("ChatResponse", { assistantText: "cloud reply" }),
      );
    detectBiasMock.mockReset().mockReturnValue({ hits: [] });
    loadGadgetsMock
      .mockReset()
      .mockResolvedValue(
        new Map([
          [ChatMentionToken.buildRefKey(PERSONAL_TILE_REF), PERSONAL_TILE],
        ]),
      );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("never posts a mention's real name that an offline reply quoted to today's chat", async () => {
    const sent = await _postAfterOfflineReply(
      '"Visits by Jane Doe" has two rows.',
    );

    expect(sent).not.toContain("Jane");
  });

  it("never posts part of a mention's name that an offline reply quoted", async () => {
    const sent = await _postAfterOfflineReply("Jane Doe had two visits.");

    expect(sent).not.toContain("Jane");
  });

  it("never posts a quoted name split across lines", async () => {
    const sent = await _postAfterOfflineReply(
      'The chart "Visits by\nJane Doe" has two rows.',
    );

    expect(sent).not.toContain("Jane");
  });

  it("never posts a quoted name when this turn's gadget load failed", async () => {
    loadGadgetsMock.mockRejectedValue(new Error("network"));

    const sent = await _postAfterOfflineReply(
      '"Visits by Jane Doe" has two rows.',
    );

    expect(sent).not.toContain("Jane");
  });

  it("never posts a name the offline reply quoted before the chart was renamed", async () => {
    loadGadgetsMock.mockResolvedValue(
      new Map([
        [
          ChatMentionToken.buildRefKey(PERSONAL_TILE_REF),
          {
            ...PERSONAL_TILE,
            tile: { ...PERSONAL_TILE.tile, title: "Weekly visits" },
          },
        ],
      ]),
    );

    const sent = await _postAfterOfflineReply(
      '"Visits by Jane Doe" has two rows.',
    );

    expect(sent).not.toContain("Jane");
  });
});
