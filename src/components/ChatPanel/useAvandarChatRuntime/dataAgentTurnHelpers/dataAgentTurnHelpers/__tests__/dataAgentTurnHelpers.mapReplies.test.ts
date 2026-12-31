// @vitest-environment happy-dom
import { Model } from "@avandar/models";
import { i18n } from "@lingui/core";
import { describe, expect, it, vi } from "vitest";
import { messages as esMessages } from "@/i18n/locales/es/messages";
import { askConversationDataAgent } from "../dataAgentTurnHelpers";
import {
  createFakeConversation,
  DEFAULT_CONVERSATION_KEY,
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
    conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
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

async function _withSpanish<T>(run: () => Promise<T>): Promise<T> {
  const previousLocale = i18n.locale;
  i18n.load("es", esMessages);
  i18n.activate("es");
  try {
    return await run();
  } finally {
    i18n.activate(previousLocale || "en");
  }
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
          hasTerminatedTurn: false,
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
          hasTerminatedTurn: false,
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

  it("renders unavailable copy online on map_unavailable", async () => {
    const online = await _askWithReply({
      reply: { text: "", failure: "map_unavailable" },
      isOffline: false,
    });

    expect(_firstText(online)).toMatch(/no longer available|unavailable/i);
  });

  it("renders reconnect copy offline on map_unavailable", async () => {
    const offline = await _askWithReply({
      reply: { text: "", failure: "map_unavailable" },
      isOffline: true,
    });

    expect(_firstText(offline)).toMatch(/reconnect/i);
  });

  it("renders compiled Spanish unsaved copy for editor map placement", async () => {
    await _withSpanish(async () => {
      const editor = await _askWithReply({
        reply: {
          text: "",
          state: {
            queryRuns: 0,
            needsEscalation: false,
            questions: [],
            isWaitingForUser: false,
            hasTerminatedTurn: false,
            valuesSentToModel: [],
            userTexts: [],
            dashboardBlock: { summary: "", mapPlacement: "added_to_editor" },
          },
        },
      });
      expect(_firstText(editor)).toBe(
        "Se agregó el mapa a tu panel (sin guardar). Guarda el panel para conservarlo.",
      );
    });
  });

  it("renders compiled Spanish awaiting-confirmation copy for card map placement", async () => {
    await _withSpanish(async () => {
      const card = await _askWithReply({
        reply: {
          text: "",
          state: {
            queryRuns: 0,
            needsEscalation: false,
            questions: [],
            isWaitingForUser: false,
            hasTerminatedTurn: false,
            valuesSentToModel: [],
            userTexts: [],
            dashboardBlock: { summary: "", mapPlacement: "card_shown" },
          },
        },
      });
      expect(_firstText(card)).toBe(
        "Listo para agregar el mapa a tu panel. Confirma la tarjeta de abajo para guardarlo.",
      );
    });
  });

  it("renders compiled Spanish unavailable copy on map_unavailable", async () => {
    await _withSpanish(async () => {
      const unavailable = await _askWithReply({
        reply: { text: "", failure: "map_unavailable" },
        isOffline: false,
      });
      expect(_firstText(unavailable)).toBe(
        "Ese mapa ya no está disponible en este espacio de trabajo.",
      );
    });
  });

  it("renders compiled Spanish reconnect copy offline on map_unavailable", async () => {
    await _withSpanish(async () => {
      const offline = await _askWithReply({
        reply: { text: "", failure: "map_unavailable" },
        isOffline: true,
      });
      expect(_firstText(offline)).toBe(
        "No se pueden agregar mapas guardados sin conexión. Vuelve a conectarte para ver o agregar mapas guardados.",
      );
    });
  });

  it("renders compiled Spanish network copy on map_network_error", async () => {
    await _withSpanish(async () => {
      const net = await _askWithReply({
        reply: { text: "Added!", failure: "map_network_error" },
      });
      expect(_firstText(net)).toBe(
        "No se pudo verificar el acceso a este mapa en este momento. Revisa tu conexión e inténtalo de nuevo.",
      );
    });
  });

  it("renders compiled Spanish copy when no dashboard is current", async () => {
    await _withSpanish(async () => {
      const noCurrent = await _askWithReply({
        reply: { text: "Added!", failure: "map_no_current" },
      });
      expect(_firstText(noCurrent)).toBe(
        "Abre un panel o indica el nombre del panel al que quieres agregar este mapa.",
      );
    });
  });

  it("renders compiled Spanish copy when the named dashboard is unavailable", async () => {
    await _withSpanish(async () => {
      const targetUnavailable = await _askWithReply({
        reply: { text: "", failure: "map_target_unavailable" },
      });
      expect(_firstText(targetUnavailable)).toBe(
        "No se encontró un panel editable al que agregar este mapa. Abre un panel o indica el nombre de uno que puedas editar.",
      );
    });
  });

  it("passes latestUserText separately from the reconstructed conversation recap on a first offline turn", async () => {
    const askSpy = vi.fn().mockResolvedValue({
      text: "42 solicitudes.",
      state: {
        queryRuns: 1,
        needsEscalation: false,
        questions: [],
        isWaitingForUser: false,
        hasTerminatedTurn: false,
        valuesSentToModel: [],
        userTexts: [],
      },
    });
    const conversation = createFakeConversation(askSpy);
    const turn = {
      ...makeConversationTurn("¿Cuántas solicitudes hubo ayer?"),
      apiMessages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "¿Y un mapa de dónde vienen las solicitudes?",
        }),
        Model.make("ChatClientMessage", {
          role: "assistant",
          content: "Tengo el mapa Origins.",
        }),
        Model.make("ChatClientMessage", {
          role: "user",
          content: "¿Cuántas solicitudes hubo ayer?",
        }),
      ],
      isOffline: true,
    };

    await askConversationDataAgent({
      conversations: new Map(),
      turn,
      buildTurnInputs: () => {
        return {
          blocks: {},
          nameOf: noName,
          maskAssistantText: keepText,
        };
      },
      createConversation: vi.fn().mockReturnValue(conversation),
    });

    expect(askSpy).toHaveBeenCalledTimes(1);
    const [promptText, askOptions] = askSpy.mock.calls[0]!;
    expect(promptText).toContain("Earlier in this conversation:");
    expect(promptText).toContain("¿Y un mapa de dónde vienen las solicitudes?");
    expect(askOptions).toEqual({
      latestUserText: "¿Cuántas solicitudes hubo ayer?",
      previousUserText: "¿Y un mapa de dónde vienen las solicitudes?",
      priorUserTurns: [{ text: "¿Y un mapa de dónde vienen las solicitudes?" }],
    });
  });

  it("replaces previousUserText when an intervening unrelated user message arrives", async () => {
    const askSpyIntervening = vi.fn().mockResolvedValue({
      text: "Ok.",
      state: {
        queryRuns: 0,
        needsEscalation: false,
        questions: [],
        isWaitingForUser: false,
        hasTerminatedTurn: false,
        valuesSentToModel: [],
        userTexts: [],
      },
    });
    await askConversationDataAgent({
      conversations: new Map(),
      turn: {
        ...makeConversationTurn("Sí"),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: "¿Y un mapa de dónde vienen las solicitudes?",
          }),
          Model.make("ChatClientMessage", {
            role: "assistant",
            content: "Tengo el mapa Origins.",
          }),
          Model.make("ChatClientMessage", {
            role: "user",
            content: "¿Cuántas solicitudes hubo ayer?",
          }),
          Model.make("ChatClientMessage", {
            role: "assistant",
            content: "Hubo 42.",
          }),
          Model.make("ChatClientMessage", { role: "user", content: "Sí" }),
        ],
        isOffline: true,
      },
      buildTurnInputs: () => {
        return { blocks: {}, nameOf: noName, maskAssistantText: keepText };
      },
      createConversation: vi
        .fn()
        .mockReturnValue(createFakeConversation(askSpyIntervening)),
    });
    expect(askSpyIntervening.mock.calls[0]?.[1]).toEqual({
      latestUserText: "Sí",
      previousUserText: "¿Cuántas solicitudes hubo ayer?",
      priorUserTurns: [
        { text: "¿Y un mapa de dónde vienen las solicitudes?" },
        { text: "¿Cuántas solicitudes hubo ayer?" },
      ],
    });
  });
});
