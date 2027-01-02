import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { propEq } from "@avandar/utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MODEL,
  scriptedStream,
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { REQUESTS_QUESTIONS } from "../../../requests/requestsQuestions/requestsQuestions";
import { REQUESTS_DATASETS } from "../../../requests/requestsWorkspace";
import { EvalDatabase } from "../../../runtime/EvalDatabase";
import { gradeEvalAnswer } from "../../../runtime/gradeEvalAnswer";
import { createPiConversation } from "../PiHarness";
import type { EvalQuestion } from "../../../EvalQuestion";
import type { GradedAnswer } from "../../../runtime/gradeEvalAnswer";
import type { EvalConversation } from "../../EvalHarness";
import type { AssistantMessage } from "@earendil-works/pi-ai";

const DATA_DIR = resolve(
  import.meta.dirname,
  "../../../../../tests/data/community-requests-small",
);

const DESCRIBE_CALL = toolCallMessage("describe_columns", {
  table: "t0",
  columns: ["Estado"],
  labels: true,
});

const PENDING_QUERY_CALL = toolCallMessage("run_query", {
  sql: `SELECT "Responsable", count(*) AS total FROM "t0" WHERE "Estado" IN ('En revisión', 'Recibida', 'Requiere información') GROUP BY 1 ORDER BY 2 DESC`,
  summary: "Nerea Villablanca tiene más solicitudes pendientes.",
});

const PLACE_QUERY_CALL = toolCallMessage("run_query", {
  sql: `SELECT "Región", count(*) AS total FROM "t0" WHERE "Tipo" = 'Proponer un punto de acopio' GROUP BY 1 ORDER BY 2 DESC`,
  summary: "Por región, Costa Clara tiene más puntos de acopio.",
});

function _getQuestion(id: string): EvalQuestion {
  return REQUESTS_QUESTIONS.find(propEq("id", id))!;
}

describe("the requests questions in the Pi harness", () => {
  const tempDir = mkdtempSync(join(tmpdir(), "requests-harness-"));
  let database: EvalDatabase | undefined;

  beforeAll(async () => {
    database = await EvalDatabase.open({
      databasePath: join(tempDir, "requests.duckdb"),
      dataDir: DATA_DIR,
      datasets: REQUESTS_DATASETS,
    });
  });

  afterAll(() => {
    database?.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  /** A conversation whose model says `messages`, over the real workbook. */
  function _startConversation(
    messages: readonly AssistantMessage[],
  ): EvalConversation {
    return createPiConversation({
      database: database!,
      createAgent: (host) => {
        return createDataAgent({
          datasets: REQUESTS_DATASETS,
          host,
          policy: { primary: { model: MODEL, thinkingLevel: "off" } },
          streamFn: scriptedStream(messages),
          today: "2026-12-30",
        });
      },
    });
  }

  async function _askAndGrade(options: {
    conversation: EvalConversation;
    questionId: string;
  }): Promise<GradedAnswer> {
    const question = _getQuestion(options.questionId);
    const answer = await options.conversation.ask(question);
    const truth = await Promise.all(
      Object.entries(question.truth).map(async ([name, sql]) => {
        return [name, await database!.query(sql)] as const;
      }),
    );
    return gradeEvalAnswer(question, answer, Object.fromEntries(truth));
  }

  it("passes the pending question when the three statuses are counted", async () => {
    const graded = await _askAndGrade({
      conversation: _startConversation([DESCRIBE_CALL, PENDING_QUERY_CALL]),
      questionId: "W01",
    });

    expect(graded).toMatchObject({
      pass: true,
      questionsAsked: 0,
      answer: { sharingPrompts: 1 },
    });
  });

  it("shows the model every status once the user agrees", async () => {
    const graded = await _askAndGrade({
      conversation: _startConversation([DESCRIBE_CALL, PENDING_QUERY_CALL]),
      questionId: "W01",
    });

    expect(graded.answer.columnDescriptions).toEqual([
      expect.stringContaining(
        'Labels: "Atendida", "Cancelada", "Cerrada", "Duplicada", "En revisión", "Rechazada", "Recibida", "Requiere información".',
      ),
    ]);
  });

  it("passes the place question at one named level", async () => {
    const graded = await _askAndGrade({
      conversation: _startConversation([PLACE_QUERY_CALL]),
      questionId: "W02",
    });

    expect(graded.pass).toBe(true);
  });

  it("tells the model no label when the user refuses", async () => {
    const graded = await _askAndGrade({
      conversation: _startConversation([
        DESCRIBE_CALL,
        textMessage("¿Qué estados cuentan como pendientes?"),
      ]),
      questionId: "W03",
    });

    expect(graded).toMatchObject({
      pass: true,
      answer: { sharingPrompts: 1, valuesSentToModel: [] },
    });
  });

  it("asks once per column in a conversation", async () => {
    const conversation = _startConversation([
      DESCRIBE_CALL,
      PENDING_QUERY_CALL,
      DESCRIBE_CALL,
      PENDING_QUERY_CALL,
    ]);
    await conversation.ask(_getQuestion("W01"));

    const secondAnswer = await conversation.ask(_getQuestion("W01"));

    expect(secondAnswer.sharingPrompts).toBe(0);
  });
});
