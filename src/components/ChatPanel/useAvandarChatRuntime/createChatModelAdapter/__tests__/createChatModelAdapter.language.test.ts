// @vitest-environment happy-dom
/** What a turn says, and tells the model, about the language of the chat. */
import { Model } from "@avandar/models";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { i18n, loadLocaleI18n } from "@/i18n/i18n";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  askSimple,
  createTestAdapter,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";
import type { CreateChatModelAdapterOptions } from "../createChatModelAdapter";
import type { ChatModelAdapter } from "@assistant-ui/react";
import type { I18n } from "@lingui/core";

const {
  apiPostMock,
  isAgentEnabledMock,
  runDataAgentTurnMock,
  runOfflineChatTurnMock,
} = vi.hoisted(() => {
  return {
    apiPostMock: vi.fn(),
    isAgentEnabledMock: vi.fn(),
    runDataAgentTurnMock: vi.fn(),
    runOfflineChatTurnMock: vi.fn(),
  };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

vi.mock("@/i18n/i18n", async (importOriginal) => {
  const original = await importOriginal<{
    loadLocaleI18n: typeof loadLocaleI18n;
  }>();
  return { ...original, loadLocaleI18n: vi.fn(original.loadLocaleI18n) };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return {
    PendingAcks: { prepareAckForText: vi.fn().mockResolvedValue(vi.fn()) },
  };
});

vi.mock("@/lib/agent/dataAgent/browser/DataAgentFeature", () => {
  return { DataAgentFeature: { isEnabled: isAgentEnabledMock } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runDataAgentTurn/runDataAgentTurn",
  () => {
    return { runDataAgentTurn: runDataAgentTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/runOfflineChatTurn/runOfflineChatTurn",
  () => {
    return { runOfflineChatTurn: runOfflineChatTurnMock };
  },
);

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/applyChatModelTurnResponse/applyChatModelTurnResponse",
  () => {
    return {
      applyChatModelTurnResponse: vi.fn().mockResolvedValue({ content: [] }),
    };
  },
);

function _createWizardAdapter(): ChatModelAdapter {
  return createTestAdapter("data-explorer", {
    sessionKindRef: { current: "case-design" },
  } as Partial<CreateChatModelAdapterOptions>);
}

describe("createChatModelAdapter language", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    markOfflineBundleDownloaded();
    isAgentEnabledMock.mockReset().mockReturnValue(false);
    apiPostMock
      .mockReset()
      .mockResolvedValue(Model.make("ChatResponse", { assistantText: "Hi" }));
    runDataAgentTurnMock.mockReset().mockResolvedValue({ content: [] });
    runOfflineChatTurnMock.mockReset().mockResolvedValue({ assistantText: "" });
  });

  afterEach(() => {
    OfflineModeStore.setOn(false);
    window.localStorage.clear();
  });

  it("gives the agent its fixed replies in the language of the question", async () => {
    isAgentEnabledMock.mockReturnValue(true);

    await askSimple(
      createTestAdapter("dashboards"),
      "agrega una grafica de los casos por mes",
    );

    expect(runDataAgentTurnMock.mock.calls[0]![0].copy).toMatchObject({
      chartNotBuilt: "No pude crear ese gráfico. Su consulta siguió fallando.",
      mapUnavailable:
        "Ese mapa ya no está disponible en este espacio de trabajo.",
    });
  });

  it("says the agent could not answer in the language of the question", async () => {
    isAgentEnabledMock.mockReturnValue(true);
    runDataAgentTurnMock.mockRejectedValue(new Error("model refused"));

    const result = await askSimple(
      createTestAdapter("dashboards"),
      "cuantos casos hay por semana?",
    );

    expect(result).toEqual({
      content: [
        {
          type: "text",
          text: "El asistente no pudo responder a eso. Intenta de nuevo en un momento.",
        },
      ],
    });
  });

  it("asks for the offline models in the language of the question", async () => {
    OfflineModeStore.setOn(true);
    window.localStorage.removeItem("avandar.offlineChat.downloadedModels");

    const result = await askSimple(
      createTestAdapter("data-explorer"),
      "cuantos casos hay por semana?",
    );

    expect(JSON.stringify(result)).toContain(
      "El modo sin conexión necesita los modelos sin conexión.",
    );
  });

  it("tells the server the app's language for the case type wizard only", async () => {
    await askSimple(_createWizardAdapter());
    await askSimple(createTestAdapter("data-explorer"));

    const [wizardBody, chatBody] = apiPostMock.mock.calls.map(([request]) => {
      return request.body;
    });
    expect(wizardBody.appLocale).toBe("en");
    expect(chatBody).not.toHaveProperty("appLocale");
  });

  it("tells the offline pipeline which language to write in", async () => {
    OfflineModeStore.setOn(true);

    await askSimple(
      _createWizardAdapter(),
      "Quiero registrar a los voluntarios del barrio",
    );
    await askSimple(_createWizardAdapter(), "I want to track the volunteers");

    const [spanish, english] = runOfflineChatTurnMock.mock.calls.map(
      ([args]) => {
        return args.languageInstruction;
      },
    );
    expect(spanish).toContain("in Spanish.");
    expect(english).toBeUndefined();
  });

  it("stops immediately when aborted while the conversation catalog is downloading", async () => {
    vi.mocked(loadLocaleI18n).mockImplementationOnce(() => {
      return new Promise(() => {
        return undefined;
      });
    });
    const controller = new AbortController();
    const adapter = createTestAdapter("data-explorer");

    const runPromise = adapter.run(
      createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: "cuantos casos hay por semana?" }],
            metadata: {},
          },
        ],
        abortSignal: controller.signal,
      }),
    );
    controller.abort();

    await expect(runPromise).resolves.toEqual({ content: [] });
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it("drops the turn without posting when the chat generation advances during catalog load", async () => {
    const deferred = Promise.withResolvers<I18n>();
    vi.mocked(loadLocaleI18n).mockReturnValueOnce(deferred.promise);
    const chatGenerationRef = { current: 1 };
    const adapter = createTestAdapter("data-explorer", { chatGenerationRef });

    const runPromise = adapter.run(
      createPartialDoubleForTest<Parameters<ChatModelAdapter["run"]>[0]>({
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: "cuantos casos hay por semana?" }],
            metadata: {},
          },
        ],
        abortSignal: new AbortController().signal,
      }),
    );
    chatGenerationRef.current = 2;
    deferred.resolve(i18n);

    await expect(runPromise).resolves.toEqual({ content: [] });
    expect(apiPostMock).not.toHaveBeenCalled();
  });
});
