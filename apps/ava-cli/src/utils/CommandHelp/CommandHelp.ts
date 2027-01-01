import { CliTheme } from "@ava-cli/utils/CliTheme/CliTheme";
import { objectValues } from "@avandar/utils";
import type {
  AnyCli,
  CliOptionParam,
  CliPositionalParam,
} from "@avandar/acclimate";

/** One labelled line of a help screen: an argument, option, or example. */
export type CommandHelpEntry = {
  label: string;
  description: string;
};

/**
 * What one command's `--help` adds to the command's own declarations.
 *
 * The summary, arguments, and options are read from `cli`, so the help screen,
 * the unknown-flag check, and Acclimate's parser all share one definition.
 */
export type CommandHelpSpec = {
  /** Words after `ava` that name the command, e.g. `["supabase", "prune"]`. */
  commandPath: string[];
  cli: AnyCli;
  usage: string[];
  examples: CommandHelpEntry[];
  /**
   * Display labels keyed by argument or option name, such as
   * `{ "--branch": "<name>" }` for an option's value or
   * `{ temporaryProjectId: "[project-id]" }` for an argument.
   */
  labels?: Record<string, string>;
};

/** What `CommandHelp.processArgv` did, which decides the exit status. */
export type CommandHelpOutcome = "printedHelp" | "refusedFlag" | "continue";

const HELP_FLAGS = ["--help", "-h"] as const;
const NO_PROMPT_FLAG = "--no-prompt";

function _getLeadingWords({
  argv,
  rootCli,
}: Readonly<{
  argv: readonly string[];
  rootCli: AnyCli;
}>): string[] {
  const globalOptions = objectValues(rootCli.state.globalOptionArgs);
  const leadingWords: string[] = [];
  // Acclimate lets global options precede any command word. Stop where a
  // help flag, local option or the end of option parsing fixes the target.
  let shouldSkipValue = false;
  argv.some((token, index) => {
    if (shouldSkipValue) {
      shouldSkipValue = false;
      return false;
    }
    if (!token.startsWith("-")) {
      leadingWords.push(token);
      return false;
    }
    const flag = token.split("=")[0];
    if (flag === NO_PROMPT_FLAG) {
      return false;
    }
    const option = globalOptions.find(({ name, aliases }) => {
      return flag === name || aliases?.includes(flag);
    });
    if (option === undefined) {
      return true;
    }
    if (option.type !== "boolean" && !token.includes("=")) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("-")) {
        return true;
      }
      shouldSkipValue = true;
    }
    return false;
  });
  return leadingWords;
}

function _findSpecFromArgv(
  options: Readonly<{
    argv: readonly string[];
    specs: readonly CommandHelpSpec[];
    rootCli: AnyCli;
  }>,
): CommandHelpSpec | undefined {
  const leadingWords = _getLeadingWords(options);
  return options.specs
    .filter(({ commandPath }) => {
      return commandPath.every((word, index) => {
        return leadingWords[index] === word;
      });
    })
    .toSorted((left, right) => {
      return right.commandPath.length - left.commandPath.length;
    })[0];
}

function _getFlagsFromOptions(
  optionParams: readonly CliOptionParam[],
): string[] {
  return optionParams.flatMap(({ name, aliases }) => {
    return [name, ...(aliases ?? [])];
  });
}

function _findUnknownFlags(
  options: Readonly<{
    argv: readonly string[];
    spec: Readonly<CommandHelpSpec>;
    rootCli: AnyCli;
  }>,
): string[] {
  const knownFlags = new Set([
    ..._getFlagsFromOptions(objectValues(options.spec.cli.state.optionArgs)),
    ..._getFlagsFromOptions(
      objectValues(options.rootCli.state.globalOptionArgs),
    ),
    ...HELP_FLAGS,
    NO_PROMPT_FLAG,
  ]);
  return options.argv.filter((token) => {
    return token.startsWith("-") && !knownFlags.has(token.split("=")[0] ?? "");
  });
}

function _makeOptionEntries(
  options: Readonly<{
    params: readonly CliOptionParam[];
    labels: Readonly<Record<string, string>>;
  }>,
): CommandHelpEntry[] {
  return options.params.map(({ name, aliases, type, description }) => {
    const flags = [...(aliases ?? []), name].join(", ");
    const valueLabel =
      type === "boolean" ? "" : ` ${options.labels[name] ?? "<value>"}`;
    return { label: `${flags}${valueLabel}`, description: description ?? "" };
  });
}

function _makeArgumentEntries(
  options: Readonly<{
    params: readonly CliPositionalParam[];
    labels: Readonly<Record<string, string>>;
  }>,
): CommandHelpEntry[] {
  return options.params.map(({ name, required, description }) => {
    return {
      label: options.labels[name] ?? (required ? `<${name}>` : `[${name}]`),
      description: description ?? "",
    };
  });
}

/** Every titled section of a help screen, in the order they print. */
function _makeHelpSections(
  options: Readonly<{ spec: Readonly<CommandHelpSpec>; rootCli: AnyCli }>,
): Array<{ title: string; entries: CommandHelpEntry[] }> {
  const { spec } = options;
  const labels = spec.labels ?? {};
  const commandOptions = _makeOptionEntries({
    params: objectValues(spec.cli.state.optionArgs),
    labels,
  });
  return [
    {
      title: "Arguments",
      entries: _makeArgumentEntries({
        params: spec.cli.state.positionalArgs,
        labels,
      }),
    },
    {
      title: "Options",
      entries: [
        ...commandOptions,
        {
          label: "-h, --help",
          description: "Show this help and exit without doing anything else.",
        },
      ],
    },
    {
      title: "Global options",
      entries: _makeOptionEntries({
        params: objectValues(options.rootCli.state.globalOptionArgs),
        labels,
      }),
    },
    { title: "Examples", entries: spec.examples },
  ];
}

function _makeHelpLines(
  options: Readonly<{
    spec: Readonly<CommandHelpSpec>;
    rootCli: AnyCli;
    isColorEnabled: boolean;
  }>,
): string[] {
  const { spec, isColorEnabled } = options;
  return [
    CliTheme.paint({
      style: "heading",
      text: `ava ${spec.commandPath.join(" ")}`,
      isColorEnabled,
    }),
    `  ${spec.cli.state.description ?? ""}`,
    "",
    CliTheme.paint({ style: "heading", text: "Usage", isColorEnabled }),
    ...spec.usage.map((line) => {
      return `  ${line}`;
    }),
    ..._makeHelpSections(options).flatMap(({ title, entries }) => {
      return CliTheme.makeSectionLines({
        title,
        entries: entries.map(({ label, description }) => {
          return { label, text: description };
        }),
        labelStyle: "value",
        isColorEnabled,
      });
    }),
  ];
}

function _isHelpRequested(argv: readonly string[]): boolean {
  return HELP_FLAGS.some((flag) => {
    return argv.includes(flag);
  });
}

function _writeHelp(
  options: Readonly<{
    spec: Readonly<CommandHelpSpec>;
    rootCli: AnyCli;
    stream: NodeJS.WriteStream;
  }>,
): void {
  _makeHelpLines({
    ...options,
    isColorEnabled: CliTheme.isColorEnabled({
      stream: options.stream,
      env: process.env,
    }),
  }).forEach((line) => {
    options.stream.write(`${line}\n`);
  });
}

function _processArgv(
  options: Readonly<{
    argv: readonly string[];
    specs: readonly CommandHelpSpec[];
    rootCli: AnyCli;
  }>,
): CommandHelpOutcome {
  const { argv, rootCli } = options;
  const spec = _findSpecFromArgv(options);
  if (spec === undefined) {
    return "continue";
  }
  if (_isHelpRequested(argv)) {
    _writeHelp({ spec, rootCli, stream: process.stdout });
    return "printedHelp";
  }
  const unknownFlags = _findUnknownFlags({ argv, spec, rootCli });
  if (unknownFlags.length === 0) {
    return "continue";
  }
  const command = `ava ${spec.commandPath.join(" ")}`;
  _writeHelp({ spec, rootCli, stream: process.stderr });
  process.stderr.write("\n");
  CliTheme.error({
    command,
    message: `Unknown option ${unknownFlags.join(", ")}.`,
    hint: `Run \`${command} --help\` for the options it accepts.`,
  });
  return "refusedFlag";
}

/**
 * Help screens and flag checking for `ava` commands, run before Acclimate
 * parses anything.
 *
 * Acclimate ignores `--help` and any flag it does not know, so without this a
 * `--help` or a mistyped flag would run the command. Use it ahead of
 * `Acclimate.run`, for example to print a command's help and exit, or to
 * refuse an unknown flag and show the usage instead.
 */
export const CommandHelp = {
  /** The deepest explicitly named command with a help spec. */
  findSpecFromArgv: _findSpecFromArgv,

  /** Whether argv asks for help, which wins over every other argument. */
  isHelpRequested: _isHelpRequested,

  /** Flags in argv that neither the command nor the root declares. */
  findUnknownFlags: _findUnknownFlags,

  /** The lines of one command's help screen. */
  makeHelpLines: _makeHelpLines,

  /**
   * Prints help or refuses an unknown flag for a command with a spec, and
   * says which it did. `"continue"` means Acclimate should run as usual.
   */
  processArgv: _processArgv,
};
