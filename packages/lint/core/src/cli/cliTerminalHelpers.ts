import { Acclimate, CliError, openTerminalSession } from "@avandar/acclimate";
import type {
  ChoiceMenuItem,
  PromptIo,
  TerminalInputStream,
  TerminalOutputStream,
  TerminalSession,
} from "@avandar/acclimate";

/** Supported output formats for the `avandar-lint coverage` CLI command. */
export const FORMATS = ["stylish", "agent", "json"] as const;

/** Terminal choice menu items matching `FORMATS` for interactive prompts. */
export const FORMAT_CHOICES: ReadonlyArray<ChoiceMenuItem<Format>> = [
  { value: "stylish", label: "stylish" },
  { value: "agent", label: "agent" },
  { value: "json", label: "json" },
];

/** Output format identifier accepted by `avandar-lint coverage`. */
export type Format = (typeof FORMATS)[number];

/** Parsed paths and output format passed to the coverage runner. */
export type CoverageOptions = { paths: string[]; format: Format };

/** Injectable IO streams and terminal hooks consumed by `cliHelpers`. */
export type CliIo = {
  cwd?: string;
  stdin?: TerminalInputStream;
  stdout?: (value: string) => void;
  stderr?: (value: string) => void;
  env?: Readonly<Record<string, string | undefined>>;
  isStdoutTTY?: boolean;
  isStderrTTY?: boolean;
  interactive?: boolean;
  terminal?: TerminalSession;
  promptIo?: PromptIo;
  openTty?: () => Promise<TerminalSession | undefined>;
};

/** Terminal configuration consumed by `runCoverageWizard`. */
export type WizardOptions = {
  terminal?: TerminalSession;
  promptIo?: PromptIo;
  stdin?: TerminalInputStream;
  stdout?: TerminalOutputStream;
  stderr?: TerminalOutputStream;
  env?: Readonly<Record<string, string | undefined>>;
  interactive?: boolean;
  openTty?: () => Promise<TerminalSession | undefined>;
};

function _findDanglingFormatIndex(args: readonly string[]): number {
  if (args[0] !== "coverage") {
    return -1;
  }
  const endOfOptionsIndex = args.indexOf("--");
  const optionSlice =
    endOfOptionsIndex === -1 ? args.slice(1) : args.slice(1, endOfOptionsIndex);
  if (
    optionSlice.includes("--help") ||
    optionSlice.includes("-h") ||
    optionSlice.includes("--no-prompt")
  ) {
    return -1;
  }
  const hasUnknownOption = optionSlice.some((token, index) => {
    if (!token.startsWith("-") || optionSlice[index - 1] === "--format") {
      return false;
    }
    return token !== "--format" && !token.startsWith("--format=");
  });
  if (hasUnknownOption) {
    return -1;
  }
  const relativeIndex = optionSlice.findIndex((token, index) => {
    const nextToken = optionSlice[index + 1];
    return token === "--format" && (!nextToken || nextToken.startsWith("-"));
  });
  return relativeIndex === -1 ? -1 : relativeIndex + 1;
}

/**
 * Wraps a write callback as an Acclimate output stream for `cliHelpers`.
 * Returns `undefined` when no callback is provided.
 */
export function makeOutputStreamFromWriter(
  write: ((value: string) => void) | undefined,
  isTTY: boolean | undefined,
): TerminalOutputStream | undefined {
  if (!write) {
    return undefined;
  }
  return { write, isTTY: isTTY ?? false };
}

/**
 * Adapts a `PromptIo` fixture into an Acclimate `TerminalSession`.
 * Used by `cliHelpers` to bridge injected prompt IO in tests and wizard runs.
 */
export function makeTerminalSessionFromPromptIo(
  promptIo: Readonly<PromptIo>,
): TerminalSession {
  return {
    input: promptIo.input,
    output: promptIo.output,
    isColorEnabled: promptIo.isColorEnabled ?? false,
    isRawModeSupported: promptIo.isRawModeSupported ?? false,
    close: async () => {
      await promptIo.close?.();
    },
  };
}

/**
 * Builds `openTerminalSession` options from `CliIo` for `cliHelpers`.
 * Forces non-interactive mode when `isPromptDisabled` is true.
 */
export function makeSessionOptionsFromCliIo(
  io: Readonly<CliIo>,
  isPromptDisabled: boolean,
): Parameters<typeof openTerminalSession>[0] {
  const effectiveInteractive = isPromptDisabled ? false : io.interactive;
  if (io.terminal) {
    return { session: io.terminal, interactive: effectiveInteractive };
  }
  if (io.promptIo) {
    const promptIo = io.promptIo;
    return {
      interactive: effectiveInteractive,
      env: io.env,
      openTty: async () => {
        return makeTerminalSessionFromPromptIo(promptIo);
      },
    };
  }
  return {
    interactive: effectiveInteractive,
    stdin: io.stdin,
    stdout: makeOutputStreamFromWriter(io.stdout, io.isStdoutTTY),
    stderr: makeOutputStreamFromWriter(io.stderr, io.isStderrTTY),
    env: io.env,
    openTty: io.openTty,
  };
}

/**
 * Prompts interactively when `--format` is passed without a value and splices
 * the chosen format into `args`. Used by `runCli` before Acclimate parses args.
 */
export async function promptForMissingFormatArg({
  args,
  io,
}: Readonly<{
  args: readonly string[];
  io: Readonly<CliIo>;
}>): Promise<{ args: readonly string[]; cancelledCode?: number }> {
  const missingIndex = _findDanglingFormatIndex(args);
  if (missingIndex === -1) {
    return { args };
  }
  const session = await openTerminalSession(
    makeSessionOptionsFromCliIo(io, false),
  );
  if (!session) {
    return { args };
  }
  try {
    const chosen = await Acclimate.requestChoice<Format>({
      message: "Format",
      choices: FORMAT_CHOICES,
      defaultValue: "stylish",
      terminal: session,
      cliName: "avandar-lint coverage",
    });
    return { args: args.toSpliced(missingIndex + 1, 0, chosen) };
  } catch (error) {
    if (error instanceof CliError && error.code === "prompt_cancelled") {
      Acclimate.printError(error.message, {
        stream: makeOutputStreamFromWriter(io.stderr, io.isStderrTTY),
        env: io.env,
      });
      return { args, cancelledCode: 130 };
    }
    throw error;
  } finally {
    await session.close();
  }
}
