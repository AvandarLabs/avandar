/** The fixed sentences of a hosted reply follow the conversation. */
import "fake-indexeddb/auto";
import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { makeChatReplyCopyFromI18n } from "@/components/ChatPanel/useAvandarChatRuntime/makeChatReplyCopyFromI18n";
import { activateLocale, i18n, loadLocaleI18n } from "@/i18n/i18n";
import { applyChatModelTurnResponse } from "../applyChatModelTurnResponse";
import type { ChatResponse } from "$/models/chat/ChatResponse/ChatResponse";

const { sqlOutcomeMock } = vi.hoisted(() => {
  return { sqlOutcomeMock: vi.fn() };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

vi.mock("@/i18n/i18n", async (importOriginal) => {
  const original = await importOriginal<{
    loadLocaleI18n: typeof loadLocaleI18n;
  }>();
  return { ...original, loadLocaleI18n: vi.fn(original.loadLocaleI18n) };
});

vi.mock(
  "@/components/ChatPanel/useAvandarChatRuntime/waitForAppliedSqlOutcome/waitForAppliedSqlOutcome",
  () => {
    return { waitForAppliedSqlOutcome: sqlOutcomeMock };
  },
);

const SPANISH_EMPTY =
  "Ejecuté la consulta, pero no se encontraron datos coincidentes.";

function _createDispatchDoubles() {
  return {
    dashboardEditorDispatch: { queuePendingBlock: vi.fn() },
    dataExplorerDispatch: {
      setRawSql: vi.fn(),
      setNlPrompt: vi.fn(),
      applySqlMapping: vi.fn(),
      applyChatQueryViz: vi.fn(),
    },
    chatPanelDispatch: {
      setPendingClarification: vi.fn(),
      setPendingCaseTypeDraft: vi.fn(),
    },
  };
}

type GetReplyTextOptions = {
  question?: string;
  questions?: readonly string[];
  response: Omit<ChatResponse.T, "__type">;
  app?: "data-explorer" | "dashboards" | "case-manager";
  dashboardId?: string;
};

/** Applies a response in an English app and returns the reply's text. */
async function _getReplyText(
  options: Readonly<GetReplyTextOptions>,
): Promise<string> {
  const userQuestions = options.questions ?? [options.question ?? ""];
  const result = await applyChatModelTurnResponse(
    createPartialDoubleForTest<
      Parameters<typeof applyChatModelTurnResponse>[0]
    >({
      response: Model.make("ChatResponse", options.response),
      apiMessages: userQuestions.map((content) => {
        return Model.make("ChatClientMessage", {
          role: "user",
          content,
        });
      }),
      currentPageContext: Model.make("ChatPageContext", {
        app: options.app ?? "data-explorer",
        dashboardId: options.dashboardId,
      }),
      workspaceId: "workspace-1",
      isGenerationStale: () => {
        return false;
      },
      copyRef: { current: makeChatReplyCopyFromI18n(i18n) },
      parseSqlRef: { current: vi.fn() },
      dashboardEditorStateRef: { current: {} },
      ..._createDispatchDoubles(),
    }),
  );
  const first = result.content?.[0];
  return first?.type === "text" ? first.text : "";
}

describe("applyChatModelTurnResponse language", () => {
  beforeEach(async () => {
    sqlOutcomeMock.mockReset().mockResolvedValue("empty");
    await activateLocale("en");
  });

  it("reports an empty query in Spanish above a Spanish summary", async () => {
    await expect(
      _getReplyText({
        question: "solicitudes de 2031",
        response: {
          assistantText: "Estas son las solicitudes de 2031 por semana.",
          generatedSql: { prompt: "", sql: "SELECT 1" },
        },
      }),
    ).resolves.toBe(
      `${SPANISH_EMPTY}\n\nEstas son las solicitudes de 2031 por semana.`,
    );
  });

  it("matches an English summary even when the question was in Spanish", async () => {
    await expect(
      _getReplyText({
        question: "cuantas solicitudes hubo?",
        response: {
          assistantText: "These are the requests for each week.",
          generatedSql: { prompt: "", sql: "SELECT 1" },
        },
      }),
    ).resolves.toContain("I ran the query, but no data matched it.");
  });

  it("ignores an English SQL announcement that the chat does not show", async () => {
    await expect(
      _getReplyText({
        question: "cuantas solicitudes hubo?",
        response: {
          assistantText: "Here is the SQL I ran for that.",
          generatedSql: { prompt: "", sql: "SELECT 1" },
        },
      }),
    ).resolves.toBe(SPANISH_EMPTY);
  });

  it("ignores an English SQL announcement after a code fence", async () => {
    await expect(
      _getReplyText({
        question: "cuantas solicitudes hubo cada semana?",
        response: {
          assistantText:
            "```sql\nSELECT 1\n```\nHere is the SQL I ran for that.",
          generatedSql: { prompt: "", sql: "SELECT 1" },
        },
      }),
    ).resolves.toBe(SPANISH_EMPTY);
  });

  it("confirms a dashboard block in Spanish when the model wrote no text", async () => {
    await expect(
      _getReplyText({
        question: "agrega un titulo al tablero para las solicitudes",
        app: "dashboards",
        dashboardId: "dashboard-1",
        response: {
          assistantText: "",
          dashboardBlock: { kind: "HeadingBlock", text: "Weekly requests" },
        },
      }),
    ).resolves.toBe('Se agregó un encabezado: "Weekly requests".');
  });

  it.each([
    {
      fixedReply: "query_not_generated",
      spanish:
        "No pude generar una consulta para eso. Intente reformular la solicitud.",
    },
    {
      fixedReply: "case_types_not_created",
      spanish:
        "No pude crear esos tipos de caso. Intente elegir de nuevo o describa lo que desea.",
    },
    {
      fixedReply: "case_type_draft_ready",
      spanish:
        'Aquí tiene un borrador del tipo de caso "Voluntario". Ajuste lo que necesite a continuación y luego créelo.',
    },
  ] as const)(
    "says the server's $fixedReply sentence in Spanish",
    async ({ fixedReply, spanish }) => {
      const response = {
        assistantText: "The server's English words.",
        fixedReply,
        proposedCaseType: createPartialDoubleForTest<
          NonNullable<ChatResponse.T["proposedCaseType"]>
        >({ name: "Voluntario" }),
      };
      await expect(
        _getReplyText({
          question: "quiero registrar a los voluntarios del barrio",
          app: "case-manager",
          response,
        }),
      ).resolves.toBe(spanish);
    },
  );

  it("keeps the server's words for a fixed sentence it does not know", async () => {
    await expect(
      _getReplyText({
        question: "show me the open cases",
        response: {
          assistantText: "A sentence from a newer server.",
          fixedReply: "added_later" as ChatResponse.T["fixedReply"],
        },
      }),
    ).resolves.toBe("A sentence from a newer server.");
  });

  it("uses the English empty-query outcome when an English summary single-quotes a foreign value", async () => {
    await expect(
      _getReplyText({
        question: "cuantas solicitudes hubo?",
        response: {
          assistantText: "Here are the records for '北京市朝阳区建国门外大街'.",
          generatedSql: { prompt: "", sql: "SELECT 1" },
        },
      }),
    ).resolves.toBe(
      "I ran the query, but no data matched it.\n\nHere are the records for '北京市朝阳区建国门外大街'.",
    );
  });

  it("uses English fixed copy when a Spanish thread switches to German", async () => {
    await expect(
      _getReplyText({
        questions: ["¿Cuántos casos hay?", "wie viele Anträge haben wir?"],
        response: {
          assistantText:
            "I could not generate a query for that. Try rephrasing.",
          fixedReply: "query_not_generated",
        },
      }),
    ).resolves.toBe("I could not generate a query for that. Try rephrasing.");
  });

  it("says the server's map_not_added sentence in Spanish", async () => {
    const reply = await _getReplyText({
      question: "agrega un mapa al tablero",
      app: "dashboards",
      dashboardId: "dashboard-1",
      response: {
        assistantText: "I could not add a map to your dashboard.",
        fixedReply: "map_not_added",
      },
    });
    const spanishI18n = await loadLocaleI18n("es");
    const expected = makeChatReplyCopyFromI18n(spanishI18n).mapNotAdded;

    expect(reply).toBe(expected);
    expect(reply).not.toBe("I could not add a map to your dashboard.");
  });

  it("stops immediately when aborted while loading the reply's catalog", async () => {
    vi.mocked(loadLocaleI18n).mockImplementationOnce(() => {
      return new Promise(() => {
        return undefined;
      });
    });
    const controller = new AbortController();
    const dispatches = _createDispatchDoubles();

    const promise = applyChatModelTurnResponse(
      createPartialDoubleForTest<
        Parameters<typeof applyChatModelTurnResponse>[0]
      >({
        response: Model.make("ChatResponse", {
          assistantText: "",
          generatedSql: { prompt: "", sql: "SELECT 1" },
        }),
        apiMessages: [
          Model.make("ChatClientMessage", {
            role: "user",
            content: "cuantas solicitudes hubo?",
          }),
        ],
        currentPageContext: Model.make("ChatPageContext", {
          app: "data-explorer",
        }),
        workspaceId: "workspace-1",
        signal: controller.signal,
        isGenerationStale: () => {
          return false;
        },
        copyRef: { current: makeChatReplyCopyFromI18n(i18n) },
        parseSqlRef: { current: vi.fn() },
        dashboardEditorStateRef: { current: {} },
        ...dispatches,
      }),
    );
    controller.abort();

    await expect(promise).resolves.toEqual({ content: [] });
    expect(dispatches.dataExplorerDispatch.setRawSql).not.toHaveBeenCalled();
  });
});
