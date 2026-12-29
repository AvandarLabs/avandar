/**
 * CLI argument parsing, help text, and env loading for the LLM translation
 * script. These pure functions do not touch the network, so they can be
 * tested directly.
 */

import path from "node:path";
import dotenv from "dotenv";
import { PROJECT_ROOT } from "./config";

/** Inputs accepted by CLI. */
export type CliOptions = {
  help: boolean;
  all: boolean;
  dryRun: boolean;
  scopes: string[];
  locales: string[];
  model: string | undefined;
};

/** Result returned by parse args. */
export type ParseArgsResult =
  | { ok: true; options: CliOptions }
  | { ok: false; error: string };

const HELP_TEXT = [
  "Usage: pnpm vite-script scripts/i18n/translateWithLlm/translateWithLlm.ts [options]",
  "",
  "Translate missing Lingui catalog entries into one or more locales using",
  "the OpenAI Chat Completions API. Reads .po files from src/i18n/locales/,",
  "fills empty msgstr entries, and writes the updated catalogs back.",
  "",
  "Required env (loaded automatically from .env.development; falls back to",
  ".env.development.edge for compatibility with the Supabase edge convention):",
  "  OPENAI_API_KEY    Your OpenAI API key.",
  "",
  "Optional env:",
  "  I18N_LLM_MODEL    OpenAI model to use. Defaults to gpt-4o-mini.",
  "",
  "Options:",
  "  -h, --help              Show this help and exit.",
  "      --all               Translate every empty msgstr in every non-source",
  "                          locale. Cannot be combined with --scope or",
  "                          --locale.",
  "      --scope <pattern>   Only translate entries whose #: source-file",
  "                          reference contains <pattern>. Repeatable, and",
  "                          can also be a comma-separated list. Examples:",
  "                            --scope WorkspaceSettingsPage",
  "                            --scope src/views/Settings,src/components/Foo",
  "      --locale <code>     Target locale (e.g. es, pt, fr, sw, ar,",
  "                          zh-Hans, zh-Hant). Repeatable, and can also be",
  "                          a comma-separated list. Defaults to every",
  "                          non-source locale when omitted with --all.",
  "      --model <name>      Override the OpenAI model. Same as setting",
  "                          I18N_LLM_MODEL.",
  "      --dry-run           Translate but don't write changes to disk.",
  "",
  "Examples:",
  "  # Translate ONLY the Workspace Settings page, ONLY into Spanish.",
  "  pnpm vite-script scripts/i18n/translateWithLlm/translateWithLlm.ts \\",
  "      --scope WorkspaceSettingsPage --locale es",
  "",
  "  # Translate every empty msgstr in every locale (full run).",
  "  pnpm vite-script scripts/i18n/translateWithLlm/translateWithLlm.ts --all",
  "",
  "  # Dry-run Spanish translations for two scopes without writing.",
  "  pnpm vite-script scripts/i18n/translateWithLlm/translateWithLlm.ts \\",
  "      --scope WorkspaceSettingsPage --scope src/views/Dashboard \\",
  "      --locale es --dry-run",
  "",
].join("\n");

function _buildHelpText(): string {
  return HELP_TEXT;
}

function _splitOptionList(value: string): string[] {
  return value
    .split(",")
    .map((listValue) => {
      return listValue.trim();
    })
    .filter((listValue) => {
      return listValue.length > 0;
    });
}

type ArgStepResult =
  | { ok: true; nextIndex: number }
  | { ok: false; error: string };

type OptionValueResult =
  | { ok: true; value: string; nextIndex: number }
  | { ok: false; error: string };

type ValueFlag = "--scope" | "--locale" | "--model";

function _isValueFlag(flag: string): flag is ValueFlag {
  return flag === "--scope" || flag === "--locale" || flag === "--model";
}

function _readRequiredOptionValue(
  options: Readonly<{ argv: readonly string[]; index: number; flag: string }>,
): OptionValueResult {
  const { argv, index, flag } = options;
  const optionValue = argv[index + 1];
  if (optionValue === undefined || optionValue.startsWith("-")) {
    return { ok: false, error: `${flag} requires a value` };
  }
  return { ok: true, value: optionValue, nextIndex: index + 2 };
}

function _assignValueOption(
  params: Readonly<{ flag: ValueFlag; value: string; options: CliOptions }>,
): void {
  const { flag, value, options } = params;
  if (flag === "--scope") {
    options.scopes.push(..._splitOptionList(value));
  } else if (flag === "--locale") {
    options.locales.push(..._splitOptionList(value));
  } else {
    options.model = value;
  }
}

function _applyArgAt(
  params: Readonly<{
    argv: readonly string[];
    index: number;
    options: CliOptions;
  }>,
): ArgStepResult {
  const { argv, index, options } = params;
  const arg = argv[index]!;
  if (arg === "-h" || arg === "--help") {
    options.help = true;
    return { ok: true, nextIndex: index + 1 };
  }
  if (arg === "--all") {
    options.all = true;
    return { ok: true, nextIndex: index + 1 };
  }
  if (arg === "--dry-run") {
    options.dryRun = true;
    return { ok: true, nextIndex: index + 1 };
  }
  if (_isValueFlag(arg)) {
    const read = _readRequiredOptionValue({ argv, index, flag: arg });
    if (!read.ok) {
      return read;
    }
    _assignValueOption({ flag: arg, value: read.value, options });
    return { ok: true, nextIndex: read.nextIndex };
  }
  const equalsIndex = arg.indexOf("=");
  if (equalsIndex !== -1) {
    const prefix = arg.slice(0, equalsIndex);
    if (_isValueFlag(prefix)) {
      _assignValueOption({
        flag: prefix,
        value: arg.slice(equalsIndex + 1),
        options,
      });
      return { ok: true, nextIndex: index + 1 };
    }
  }
  return { ok: false, error: `Unknown argument: ${arg}` };
}

function _parseArgs(argv: string[]): ParseArgsResult {
  const options: CliOptions = {
    help: false,
    all: false,
    dryRun: false,
    scopes: [],
    locales: [],
    model: undefined,
  };

  let index = 0;
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Argument parser where a flag can consume the next value */
  while (index < argv.length) {
    const step = _applyArgAt({ argv, index, options });
    if (!step.ok) {
      return step;
    }
    index = step.nextIndex;
  }

  if (
    options.all &&
    (options.scopes.length > 0 || options.locales.length > 0)
  ) {
    return {
      ok: false,
      error: "--all cannot be combined with --scope or --locale",
    };
  }

  return { ok: true, options };
}

function _loadEnvFiles(): void {
  [".env.development", ".env.development.edge"].forEach((file) => {
    dotenv.config({ path: path.join(PROJECT_ROOT, file), override: false });
  });
}

/** Parses translation CLI options and builds its help output. */
export const TranslationCli = {
  /**
   * Parse the script's CLI arguments. This pure function does not read env or
   * touch the filesystem, so it can be tested directly.
   *
   * @param argv The argv slice (i.e. without `node` / script path). Pass
   *   `process.argv.slice(2)` from the entrypoint.
   */
  parseArgs: _parseArgs,
  /**
   * Returns the human-readable help text for the CLI. Exported so tests
   * can assert on it without invoking the script.
   */
  buildHelpText: _buildHelpText,
  /**
   * Load env vars from .env.development and .env.development.edge (the
   * latter holds the OpenAI key in our Supabase edge-function convention).
   * Already-set vars on `process.env` win over file values so callers can
   * still override on the command line.
   */
  loadEnvFiles: _loadEnvFiles,
};
