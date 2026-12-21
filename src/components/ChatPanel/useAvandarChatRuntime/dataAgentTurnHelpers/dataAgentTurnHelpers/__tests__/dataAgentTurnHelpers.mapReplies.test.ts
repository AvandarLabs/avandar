// @vitest-environment happy-dom
import { i18n } from "@lingui/core";
import { describe, expect, it, vi } from "vitest";
import { messages as esMessages } from "@/i18n/locales/es/messages";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import {
  createFakeConversation,
  keepText,
  makeConversationTurn,
  noName,
} from "./dataAgentTurnHelpers.fixtures";
import type { DataAgentReply } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";

vi.mock("@/lib/dataDictionaries/loadColumnCodes/loadColumnCodes", () => {
  return { loadColumnCodes: vi.fn().mockResolvedValue(new Map()) };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome",
  () => {
    return {
      waitForAppliedSqlOutcome: vi.fn().mockResolvedValue("rows"),
      readAppliedSqlResult: () => {
        return { result: undefined };
      },
    };
  },
);

function _askWithReply(options: {
  reply: Partial<DataAgentReply>;
  isOffline?: boolean;
}) {
  const conversation = createFakeConversation(async () => {
    return options.reply as DataAgentReply;
  });
  const turn = {
    ...makeConversationTurn("Add Origins map"),
    isOffline: options.isOffline,
  };
  return askConversationDataAgent({
    conversations: new Map([["workspace-1:0", conversation]]),
    turn,
    buildTurnInputs: () => {
      return {
        blocks: {},
        nameOf: noName,
        maskAssistantText: keepText,
      };
    },
    createConversation: vi.fn(),
  });
}

function _firstText(
  result: Awaited<ReturnType<typeof askConversationDataAgent>>,
): string {
  const first = result.content?.[0];
  return first && "text" in first && typeof first.text === "string"
    ? first.text
    : "";
}

describe("askConversationDataAgent map replies", () => {
  it("renders localized unsaved copy for editor map placement without model text", async () => {
    const result = await _askWithReply({
      reply: {
        text: "Forged <value 1>",
        state: {
          queryRuns: 0,
          needsEscalation: false,
          questions: [],
          isWaitingForUser: false,
          valuesSentToModel: [],
          userTexts: [],
          dashboardBlock: {
            summary: "Forged",
            mapPlacement: "added_to_editor",
          },
        },
      },
    });

    const text = _firstText(result);
    expect(text).toMatch(/unsaved/i);
    expect(text).not.toContain("Forged");
    expect(text).not.toContain("<value 1>");
  });

  it("renders localized awaiting-confirmation copy for card map placement", async () => {
    const result = await _askWithReply({
      reply: {
        text: "Forged",
        state: {
          queryRuns: 0,
          needsEscalation: false,
          questions: [],
          isWaitingForUser: false,
          valuesSentToModel: [],
          userTexts: [],
          dashboardBlock: {
            summary: "Forged",
            mapPlacement: "card_shown",
          },
        },
      },
    });

    const text = _firstText(result);
    expect(text).toMatch(/confirm/i);
    expect(text).not.toContain("Forged");
  });

  it("renders unavailable copy online and reconnect copy offline on map_unavailable", async () => {
    const online = await _askWithReply({
      reply: { text: "", failure: "map_unavailable" },
      isOffline: false,
    });
    const offline = await _askWithReply({
      reply: { text: "", failure: "map_unavailable" },
      isOffline: true,
    });

    expect(_firstText(online)).toMatch(/no longer available|unavailable/i);
    expect(_firstText(offline)).toMatch(/reconnect/i);
  });

  it("renders compiled Spanish copy for unsaved editor confirmation, card prompt, unavailable, and offline replies", async () => {
    const previousLocale = i18n.locale;
    i18n.load("es", esMessages);
    i18n.activate("es");
    try {
      const editor = await _askWithReply({
        reply: {
          text: "",
          state: {
            queryRuns: 0,
            needsEscalation: false,
            questions: [],
            isWaitingForUser: false,
            valuesSentToModel: [],
            userTexts: [],
            dashboardBlock: { summary: "", mapPlacement: "added_to_editor" },
          },
        },
      });
      const card = await _askWithReply({
        reply: {
          text: "",
          state: {
            queryRuns: 0,
            needsEscalation: false,
            questions: [],
            isWaitingForUser: false,
            valuesSentToModel: [],
            userTexts: [],
            dashboardBlock: { summary: "", mapPlacement: "card_shown" },
          },
        },
      });
      const unavailable = await _askWithReply({
        reply: { text: "", failure: "map_unavailable" },
        isOffline: false,
      });
      const offline = await _askWithReply({
        reply: { text: "", failure: "map_unavailable" },
        isOffline: true,
      });

      expect(_firstText(editor)).toBe(
        "Se agregó el mapa a tu panel (sin guardar). Guarda el panel para conservarlo.",
      );
      expect(_firstText(card)).toBe(
        "Listo para agregar el mapa a tu panel. Confirma la tarjeta de abajo para guardarlo.",
      );
      expect(_firstText(unavailable)).toBe(
        "Ese mapa ya no está disponible en este espacio de trabajo.",
      );
      expect(_firstText(offline)).toBe(
        "No se pueden agregar mapas guardados sin conexión. Vuelve a conectarte para ver o agregar mapas guardados.",
      );
      const net = await _askWithReply({
        reply: { text: "Added!", failure: "map_network_error" },
      });
      const noCurrent = await _askWithReply({
        reply: { text: "Added!", failure: "map_no_current" },
      });
      const targetUnavailable = await _askWithReply({
        reply: { text: "", failure: "map_target_unavailable" },
      });

      expect(_firstText(net)).toBe(
        "No se pudo verificar el acceso a este mapa en este momento. Revisa tu conexión e inténtalo de nuevo.",
      );
      expect(_firstText(noCurrent)).toBe(
        "Abre un panel o indica el nombre del panel al que quieres agregar este mapa.",
      );
      expect(_firstText(targetUnavailable)).toBe(
        "No se encontró un panel editable al que agregar este mapa. Abre un panel o indica el nombre de uno que puedas editar.",
      );
    } finally {
      i18n.activate(previousLocale || "en");
    }
  });
});
