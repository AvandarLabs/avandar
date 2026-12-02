import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import type {
  ChatGeneratedDashboardBlock,
  ChatRetryContext,
} from "$/types/chat.types";
import type { EvalUsage } from "../EvalHarness";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

/** The request `supabase/functions/_eval/runChatTurnCli.ts` reads per line. */
export type DenoChatTurn = {
  messages: ReadonlyArray<{
    role: "user" | "assistant" | "system";
    content: string;
  }>;
  context: Record<string, unknown>;
  model: string;
  /** Sent on a Try again's first model call, as today's chat sends it. */
  retryContext: ChatRetryContext | undefined;
  schema: unknown;
};

/** A PDF assistant extraction request (`runMeasurementExtraction`). */
export type DenoExtraction = {
  regionText: string;
  alreadyExtracted: ReadonlyArray<{ metric: string; value: number }>;
  model: string;
};

/** The extraction's reply text, usage, and latency. */
export type DenoExtractionResponse = {
  text?: string;
  usage?: EvalUsage;
  error?: string;
  latencyMs: number;
};

/** The edge function's response for one turn, plus usage and latency. */
export type DenoChatTurnResponse = {
  result?: {
    assistantText: string;
    generatedSql?: { sql: string };
    clarification?: {
      question: string;
      responseShape:
        | { kind: "free_text" }
        | { kind: "fixed_options"; options: string[]; multi: boolean }
        | {
            kind: "discovery";
            query: string;
            column: string;
            multi: boolean;
            candidateValues: string[];
            candidateGroups?: string[][];
          };
    };
    dashboardBlock?: ChatGeneratedDashboardBlock;
  };
  usage?: EvalUsage;
  error?: string;
  latencyMs: number;
};

type PendingTurn = (
  response: DenoChatTurnResponse & DenoExtractionResponse,
) => void;

/** Handle to a long-lived Deno process running `chat` edge function turns. */
export type DenoChatTurnRunner = Readonly<{
  /** Runs one turn and resolves with the edge function's response. */
  runTurn: (turn: DenoChatTurn) => Promise<DenoChatTurnResponse>;
  /** Runs one PDF assistant extraction on the server's code. */
  runExtraction: (
    extraction: DenoExtraction,
  ) => Promise<DenoExtractionResponse>;
  /** Stops the Deno process. */
  close: () => void;
}>;

function _spawnDenoTurnProcess(
  options: Readonly<{ repoRoot: string; openRouterApiKey: string }>,
): ChildProcessWithoutNullStreams {
  return spawn(
    "deno",
    [
      "run",
      "--allow-env",
      "--allow-net",
      "--allow-read",
      "--config",
      "supabase/functions/chat/deno.json",
      "supabase/functions/_eval/runChatTurnCli.ts",
    ],
    {
      cwd: options.repoRoot,
      env: { ...process.env, OPEN_ROUTER_API_KEY: options.openRouterApiKey },
    },
  );
}

function _attachDenoProcessListeners(
  options: Readonly<{
    denoProcess: ChildProcessWithoutNullStreams;
    pending: Map<string, PendingTurn>;
  }>,
): void {
  const { denoProcess, pending } = options;
  denoProcess.stderr.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    if (
      !/^(Download|Warning|Check)|experimentalDecorators/.test(text.trim())
    ) {
      process.stderr.write(`[deno] ${text}`);
    }
  });
  denoProcess.on("exit", (code) => {
    pending.forEach((resolvePending, id) => {
      resolvePending({
        error: `Deno exited with code ${code}`,
        latencyMs: 0,
      });
      pending.delete(id);
    });
  });
  createInterface({ input: denoProcess.stdout }).on("line", (line) => {
    const response = JSON.parse(line) as DenoChatTurnResponse & {
      id: string;
    };
    pending.get(response.id)?.(response);
    pending.delete(response.id);
  });
}

/**
 * Starts one long-lived Deno process that runs `chat` edge function turns for
 * the baseline harness. Turns run concurrently and are matched back by id.
 */
export function createDenoChatTurnRunner(
  options: Readonly<{ repoRoot: string; openRouterApiKey: string }>,
): DenoChatTurnRunner {
  const denoProcess = _spawnDenoTurnProcess(options);
  const pending = new Map<string, PendingTurn>();
  let nextId = 0;
  _attachDenoProcessListeners({ denoProcess, pending });

  const send = (
    payload: Record<string, unknown>,
  ): Promise<DenoChatTurnResponse & DenoExtractionResponse> => {
    nextId += 1;
    const id = String(nextId);
    return new Promise((resolve) => {
      pending.set(id, resolve);
      denoProcess.stdin.write(`${JSON.stringify({ id, ...payload })}\n`);
    });
  };

  return {
    runTurn: (turn) => {
      return send({ turn });
    },
    runExtraction: (extraction) => {
      return send({ extraction });
    },
    close: () => {
      denoProcess.stdin.end();
      denoProcess.kill();
    },
  };
}
