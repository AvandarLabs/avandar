#!/usr/bin/env node
/* oxlint-disable import/extensions -- Node needs source extensions. */
import { Acclimate, openTerminalSession } from "@avandar/acclimate";
import {
  FORMAT_CHOICES,
  FORMATS,
  makeOutputStreamFromWriter,
  makeSessionOptionsFromCliIo,
  makeTerminalSessionFromPromptIo,
  promptForMissingFormatArg,
} from "./cliTerminalHelpers.ts";
import { collectCoverage } from "./coverageHelpers.ts";
import { createCssCoverageProbes } from "./createCssCoverageProbes.ts";
import { createNativeCoverageProbes } from "./nativeSafeRules/createNativeCoverageProbes.ts";
import type {
  CliIo,
  CoverageOptions,
  Format,
  WizardOptions,
} from "./cliTerminalHelpers.ts";
import type { AnyCli, TerminalSession } from "@avandar/acclimate";

const USAGE_SYNOPSIS =
  "avandar-lint coverage [PATH]... [--format stylish|agent|json] [--no-prompt]";
const EXAMPLES = [
  { command: "avandar-lint coverage src/example.ts --format json" },
  { command: "avandar-lint coverage src shared --format agent --no-prompt" },
] as const;

function _writeCoverageResult({
  result,
  format,
}: Readonly<{
  result: Awaited<ReturnType<typeof collectCoverage>>;
  format: Format;
}>): void {
  if (format === "json") {
    Acclimate.writeJson(result);
  } else {
    const lines = result.outcomes
      .map((outcome) => {
        return `${outcome.ruleId} ${outcome.language} ${outcome.path} [${outcome.capability}] ${outcome.state}${outcome.recovery ? `: ${outcome.recovery}` : ""}`;
      })
      .join("\n");
    Acclimate.writeData(lines);
  }
  if (result.operational) {
    Acclimate.printSuccess(
      `Coverage complete: ${result.outcomes.length} outcomes.`,
    );
    return;
  }
  const failures = Array.from(
    new Set(
      result.outcomes.flatMap((outcome) => {
        return !outcome.operational && outcome.recovery
          ? [outcome.recovery]
          : [];
      }),
    ),
  );
  const recoveryHint = "Repair the reported engine error and retry coverage.";
  Acclimate.printError(
    `Coverage encountered engine errors: ${result.outcomes.length} outcomes.`,
    failures.length === 0 ? { hint: recoveryHint } : undefined,
  );
  failures.forEach((failure, index) => {
    Acclimate.printError(
      failure,
      index === failures.length - 1 ? { hint: recoveryHint } : undefined,
    );
  });
}

async function _executeCoverage({
  options,
  cwd,
}: Readonly<{
  options: Readonly<CoverageOptions>;
  cwd?: string;
}>): Promise<number> {
  Acclimate.log("|heading|Checking coverage for reviewed paths...|reset|");
  const timer = setInterval(() => {
    Acclimate.log("Still checking coverage...");
  }, 10000);
  try {
    const { loadRuleCatalog } = await import("../catalog/loadRuleCatalog.ts");
    const result = await collectCoverage({
      catalog: loadRuleCatalog(),
      probes: [...createNativeCoverageProbes(), ...createCssCoverageProbes()],
      paths: options.paths,
      cwd,
    });
    _writeCoverageResult({ result, format: options.format });
    return result.operational ? 0 : 1;
  } finally {
    clearInterval(timer);
  }
}

type _RunCoverageActionOptions = {
  io: Readonly<CliIo>;
  isBareCoverage: boolean;
  onOperationalExitCode?: (exitCode: number) => void;
  paths: readonly string[];
  format: string | undefined;
  noPrompt: boolean;
};

async function _runCoverageAction(
  actionOptions: Readonly<_RunCoverageActionOptions>,
): Promise<void> {
  const parsedFormat =
    FORMATS.find((candidate) => {
      return candidate === actionOptions.format;
    }) ?? "stylish";
  let coverageOptions: CoverageOptions = {
    paths: actionOptions.paths.length ? [...actionOptions.paths] : ["."],
    format: parsedFormat,
  };
  if (actionOptions.isBareCoverage && !actionOptions.noPrompt) {
    const session = await openTerminalSession(
      makeSessionOptionsFromCliIo(actionOptions.io, false),
    );
    if (session) {
      coverageOptions = await runCoverageWizard({
        terminal: session,
        env: actionOptions.io.env,
      });
    }
  }
  const exitCode = await _executeCoverage({
    options: coverageOptions,
    cwd: actionOptions.io.cwd,
  });
  actionOptions.onOperationalExitCode?.(exitCode);
}

const COVERAGE_PATHS_ARG = {
  name: "paths",
  type: "string",
  variadic: true,
  required: false,
  defaultValue: ["."],
  description: "File or directory, repeatable. Default: current directory.",
} as const;

const COVERAGE_FORMAT_OPTION = {
  name: "--format",
  type: "string",
  required: false,
  choices: FORMATS,
  defaultValue: "stylish",
  description: "Output format. Default: stylish.",
} as const;

const COVERAGE_NO_PROMPT_OPTION = {
  name: "--no-prompt",
  type: "boolean",
  required: false,
  defaultValue: false,
  description: "Use defaults without opening the terminal wizard.",
} as const;

function _createCoverageCli(
  options: Readonly<{
    io: Readonly<CliIo>;
    isBareCoverage: boolean;
    onOperationalExitCode?: (exitCode: number) => void;
  }>,
): AnyCli {
  return Acclimate.createCli("coverage")
    .description("Report enforced, not-applicable, or fallback outcomes.")
    .usage(USAGE_SYNOPSIS)
    .addPositionalArg(COVERAGE_PATHS_ARG)
    .addOption(COVERAGE_FORMAT_OPTION)
    .addOption(COVERAGE_NO_PROMPT_OPTION)
    .addExample(EXAMPLES[0])
    .addExample(EXAMPLES[1])
    .action(async ({ paths, format, noPrompt }) => {
      await _runCoverageAction({
        io: options.io,
        isBareCoverage: options.isBareCoverage,
        onOperationalExitCode: options.onOperationalExitCode,
        paths,
        format,
        noPrompt,
      });
    });
}

async function _promptCoveragePaths({
  borrowedSession,
  options,
}: Readonly<{
  borrowedSession: TerminalSession | undefined;
  options: Readonly<WizardOptions>;
}>): Promise<string[]> {
  const rawPaths =
    (await Acclimate.requestInput({
      message: "Paths (comma-separated)",
      params: {},
      responseOptions: {
        required: false,
        type: "string",
        defaultValue: ".",
      },
      terminal: borrowedSession,
      env: options.env,
      interactive: options.interactive,
      cliName: "avandar-lint coverage",
    })) ?? ".";
  const paths = rawPaths
    .split(",")
    .map((path) => {
      return path.trim();
    })
    .filter(Boolean);
  return paths.length ? paths : ["."];
}

/**
 * Collects coverage paths and output format with visible defaults using
 * Acclimate's controlling-terminal input and choice menu prompts.
 * For example, use it to configure a bare interactive coverage invocation.
 */
export async function runCoverageWizard(
  options: Readonly<WizardOptions> = {},
): Promise<CoverageOptions> {
  const session = await openTerminalSession({
    session:
      options.terminal ??
      (options.promptIo
        ? makeTerminalSessionFromPromptIo(options.promptIo)
        : undefined),
    interactive: options.interactive,
    stdin: options.stdin,
    stdout: options.stdout,
    stderr: options.stderr,
    env: options.env,
    openTty: options.openTty,
  });
  const borrowedSession: TerminalSession | undefined = session
    ? {
        ...session,
        close: async () => {},
      }
    : undefined;
  try {
    const paths = await _promptCoveragePaths({ borrowedSession, options });
    const format = await Acclimate.requestChoice<Format>({
      message: "Format",
      choices: FORMAT_CHOICES,
      defaultValue: "stylish",
      terminal: borrowedSession,
      env: options.env,
      interactive: options.interactive,
      cliName: "avandar-lint coverage",
    });
    return { paths, format };
  } finally {
    await session?.close();
  }
}

/**
 * Creates the Acclimate CLI tree for `avandar-lint`, wiring `coverage` with
 * variadic paths, format validation, help metadata, and interactive wizard
 * handling for bare terminal invocations.
 */
export function createAvandarLintCli(
  options: Readonly<{
    io?: Readonly<CliIo>;
    isBareCoverage?: boolean;
    onOperationalExitCode?: (exitCode: number) => void;
  }> = {},
): AnyCli {
  const coverageCli = _createCoverageCli({
    io: options.io ?? {},
    isBareCoverage: options.isBareCoverage ?? false,
    onOperationalExitCode: options.onOperationalExitCode,
  });
  return Acclimate.createCli("avandar-lint")
    .description(
      "Inspect proven lint coverage for exact files and capabilities.",
    )
    .usage(USAGE_SYNOPSIS)
    .addExample(EXAMPLES[0])
    .addExample(EXAMPLES[1])
    .addCommand("coverage", coverageCli);
}

/**
 * Runs the coverage CLI through Acclimate with separate output and diagnostic
 * streams. For example, use it to execute coverage with injectable IO in an
 * integration test. Returns zero on completion or help, 130 on cancellation,
 * and one on an operational or invocation error.
 */
export async function runCli({
  args,
  io = {},
}: Readonly<{
  args: readonly string[];
  io?: Readonly<CliIo>;
}>): Promise<number> {
  const { args: resolvedArgs, cancelledCode } = await promptForMissingFormatArg(
    {
      args,
      io,
    },
  );
  if (cancelledCode !== undefined) {
    return cancelledCode;
  }
  const isBareCoverage =
    resolvedArgs.length === 0 ||
    (resolvedArgs.length === 1 && resolvedArgs[0] === "coverage");
  let operationalExitCode = 0;
  const cli = createAvandarLintCli({
    io,
    isBareCoverage,
    onOperationalExitCode: (code) => {
      operationalExitCode = code;
    },
  });
  const acclimateExitCode = await Acclimate.execute(cli, {
    args: resolvedArgs,
    stdin: io.stdin,
    stdout: makeOutputStreamFromWriter(io.stdout, io.isStdoutTTY),
    stderr: makeOutputStreamFromWriter(io.stderr, io.isStderrTTY),
    env: io.env,
    isStdoutTTY: io.isStdoutTTY ?? (io.stdout ? false : undefined),
    isStderrTTY: io.isStderrTTY ?? (io.stderr ? false : undefined),
    terminal: io.terminal,
    promptIo: io.promptIo,
    interactive: io.interactive,
    openTty: io.openTty,
  });
  return acclimateExitCode !== 0 ? acclimateExitCode : operationalExitCode;
}

if (import.meta.main) {
  process.exitCode = await runCli({ args: process.argv.slice(2) });
}
