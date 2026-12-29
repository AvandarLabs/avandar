// @vitest-environment happy-dom
/** What a turn says when no model answers, in the language of the chat. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OfflineModeStore } from "@/stores/OfflineModeStore/OfflineModeStore";
import {
  askSimple,
  createTestAdapter,
  markOfflineBundleDownloaded,
  setNavigatorOnLine,
} from "./createChatModelAdapter.fixtures";

const { isAgentEnabledMock, runDataAgentTurnMock } = vi.hoisted(() => {
  return { isAgentEnabledMock: vi.fn(), runDataAgentTurnMock: vi.fn() };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: vi.fn() } };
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

describe("createChatModelAdapter language", () => {
  beforeEach(() => {
    setNavigatorOnLine(true);
    markOfflineBundleDownloaded();
    isAgentEnabledMock.mockReset().mockReturnValue(false);
    runDataAgentTurnMock.mockReset().mockResolvedValue({ content: [] });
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
});
