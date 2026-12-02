/**
 * CLI orchestration for the LLM translation script: parse args, resolve the
 * target locales, and translate each one in turn.
 */

import { promises as fs } from "node:fs";
import process from "node:process";
import { prop } from "@avandar/utils";
import { CatalogTranslator } from "./catalogTranslator";
import { DEFAULT_MODEL, LOCALES_DIR, SOURCE_LOCALE } from "./config";
import { TranslationCli } from "./translationCli";

import type { CliOptions } from "./translationCli";

function _parseValidatedCliOptions(argv: string[]): CliOptions {
  // Print help when invoked with no arguments so humans and LLMs can
  // discover the script's options without having to read the source.
  if (argv.length === 0) {
    console.log(TranslationCli.buildHelpText());
    process.exit(0);
  }
  const result = TranslationCli.parseArgs(argv);
  if (!result.ok) {
    console.error(`Error: ${result.error}\n`);
    console.error(TranslationCli.buildHelpText());
    process.exit(2);
  }
  if (result.options.help) {
    console.log(TranslationCli.buildHelpText());
    process.exit(0);
  }
  if (
    !result.options.all &&
    result.options.scopes.length === 0 &&
    result.options.locales.length === 0
  ) {
    console.error(
      "Error: pass --all, or narrow with --scope and/or --locale.\n",
    );
    console.error(TranslationCli.buildHelpText());
    process.exit(2);
  }
  return result.options;
}

async function _resolveTargetLocales(
  requestedLocales: readonly string[],
): Promise<string[]> {
  const dirEntries = await fs.readdir(LOCALES_DIR, { withFileTypes: true });
  const allLocales = dirEntries
    .filter((directoryEntry) => {
      return directoryEntry.isDirectory();
    })
    .map(prop("name"))
    .filter((locale) => {
      return locale !== SOURCE_LOCALE;
    });

  if (requestedLocales.length > 0) {
    const unknown = requestedLocales.filter((locale) => {
      return !allLocales.includes(locale);
    });
    if (unknown.length > 0) {
      console.error(
        `Error: unknown locale(s): ${unknown.join(", ")}. Available: ${allLocales.join(", ")}`,
      );
      process.exit(2);
    }
    return [...requestedLocales];
  }
  return allLocales;
}

/**
 * Entry point for the LLM translation script: parses CLI flags, resolves the
 * target locales, and translates missing strings in each selected catalog.
 */
export async function main(): Promise<void> {
  const options = _parseValidatedCliOptions(process.argv.slice(2));
  TranslationCli.loadEnvFiles();

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error(
      `OPENAI_API_KEY is not set. Add it to .env.development (or ${".env.development.edge"}) before running this script.`,
    );
    process.exit(1);
  }
  const model = options.model ?? process.env.I18N_LLM_MODEL ?? DEFAULT_MODEL;
  const targetLocales = await _resolveTargetLocales(options.locales);
  const scopeNote =
    options.scopes.length > 0
      ? ` scoped to [${options.scopes.join(", ")}]`
      : "";
  console.log(
    `Translating into: ${targetLocales.join(", ")} via model ${model}${scopeNote}` +
      (options.dryRun ? " (dry-run)" : ""),
  );

  for (const locale of targetLocales) {
    try {
      await CatalogTranslator.processLocale({
        locale,
        apiKey,
        model,
        dryRun: options.dryRun,
        scopes: options.scopes,
      });
    } catch (error) {
      console.error(`  · ${locale} failed:`, error);
    }
  }
  console.log(
    "\nDone. Run `pnpm exec lingui compile --typescript` to regenerate runtime catalogs (or use `pnpm translations` for the full extract → translate → compile pipeline).",
  );
}
