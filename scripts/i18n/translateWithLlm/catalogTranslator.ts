/**
 * LLM-backed translation of missing Lingui catalog entries via the OpenAI
 * Chat Completions API.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { makeObjectFromEntries } from "@avandar/utils";
import {
  DEFAULT_REASONING_EFFORT,
  LOCALES_DIR,
  OPENAI_URL,
  TARGET_LOCALE_NAMES,
} from "./config";
import { PoCatalog } from "./poCatalog";
import type { ParsedPo, PoEntry } from "./poCatalog";

type TranslationBatch = Record<string, string>;

const BATCH_SIZE = 40;

function _buildTranslationSystemPrompt(
  options: Readonly<{ locale: string; localeLabel: string }>,
): string {
  const { locale, localeLabel } = options;
  return [
    `You are a professional software UI translator.`,
    `You translate short UI strings from English (en) into ${localeLabel} (${locale}).`,
    `Rules:`,
    `- Preserve placeholders like {name}, {count}, %s, and ICU plural forms exactly.`,
    `- Preserve any HTML/JSX tags exactly, but translate the text between them.`,
    `- Match the tone of professional SaaS product copy: concise, clear, neutral.`,
    `- Do NOT translate brand names, technical terms used as-is (e.g. SQL, CSV), or code.`,
    `- For Arabic, output proper RTL text without manual reversal.`,
    `- Return a JSON object mapping every input id to its translated string.`,
    `- Do not include any commentary, only the JSON object.`,
  ].join("\n");
}

function _parseTranslationContent(content: string): TranslationBatch {
  const parsed = (() => {
    try {
      return JSON.parse(content) as unknown;
    } catch {
      throw new Error(
        `Could not parse JSON from model:\n${content.slice(0, 400)}`,
      );
    }
  })();
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Model JSON was not an object");
  }
  const translations = Object.entries(parsed as Record<string, unknown>).filter(
    (entry): entry is [string, string] => {
      return typeof entry[1] === "string";
    },
  );
  return makeObjectFromEntries(translations);
}

type BuildTranslationRequestBodyOptions = {
  locale: string;
  localeLabel: string;
  entries: Array<{ id: string; source: string }>;
  model: string;
};

function _buildTranslationRequestBody(
  args: BuildTranslationRequestBodyOptions,
): string {
  const { locale, localeLabel, entries, model } = args;
  const userPayload = {
    target_language: localeLabel,
    target_locale: locale,
    strings: entries,
  };
  return JSON.stringify({
    model,
    // gpt-5.x reasoning models reject a custom `temperature` on Chat
    // Completions (only the default 1 is allowed), so we omit it and pin
    // the reasoning effort low instead.
    reasoning_effort: DEFAULT_REASONING_EFFORT,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: _buildTranslationSystemPrompt({ locale, localeLabel }),
      },
      { role: "user", content: JSON.stringify(userPayload) },
    ],
  });
}

type TranslateBatchOptions = {
  locale: string;
  localeLabel: string;
  entries: Array<{ id: string; source: string }>;
  apiKey: string;
  model: string;
  /** Allows tests to inject a custom fetch. Defaults to `globalThis.fetch`. */
  fetchImpl?: typeof fetch;
};

async function _translateBatch(
  args: TranslateBatchOptions,
): Promise<TranslationBatch> {
  const { locale, localeLabel, entries, apiKey, model } = args;
  const fetchImpl = args.fetchImpl ?? globalThis.fetch;

  const response = await fetchImpl(OPENAI_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: _buildTranslationRequestBody({ locale, localeLabel, entries, model }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `OpenAI request failed (${response.status}): ${body.slice(0, 400)}`,
    );
  }
  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI response missing choices[0].message.content");
  }
  return _parseTranslationContent(content);
}

function _buildMissingBatches(
  missing: readonly PoEntry[],
): Array<Array<{ id: string; source: string }>> {
  return Array.from(
    { length: Math.ceil(missing.length / BATCH_SIZE) },
    (_, batchIndex) => {
      const batchOffset = batchIndex * BATCH_SIZE;
      return missing
        .slice(batchOffset, batchOffset + BATCH_SIZE)
        .map((entry, entryIndex) => {
          return { id: `m${batchOffset + entryIndex}`, source: entry.msgid };
        });
    },
  );
}

type WriteTranslatedCatalogOptions = {
  poPath: string;
  parsed: ParsedPo;
  translatedCount: number;
  dryRun: boolean;
};

async function _writeTranslatedCatalog(
  options: WriteTranslatedCatalogOptions,
): Promise<void> {
  const { poPath, parsed, translatedCount, dryRun } = options;
  if (dryRun) {
    console.log(`  · DRY RUN: not writing ${translatedCount} translations`);
  } else if (translatedCount > 0) {
    await fs.writeFile(poPath, PoCatalog.serialize(parsed), "utf8");
    console.log(`  · wrote ${translatedCount} translations to ${poPath}`);
  }
}

async function _readLocaleCatalog(
  locale: string,
): Promise<{ poPath: string; parsed: ParsedPo } | undefined> {
  const poPath = path.join(LOCALES_DIR, locale, "messages.po");
  try {
    const raw = await fs.readFile(poPath, "utf8");
    return { poPath, parsed: PoCatalog.parse(raw) };
  } catch {
    console.warn(`  · no catalog at ${poPath}, run pnpm translations first`);
    return undefined;
  }
}

type ApplyBatchTranslationsOptions = {
  batch: ReadonlyArray<{ id: string; source: string }>;
  missing: PoEntry[];
  batchOffset: number;
  translations: TranslationBatch;
};

function _applyBatchTranslations(
  options: ApplyBatchTranslationsOptions,
): number {
  const { batch, missing, batchOffset, translations } = options;
  let filledCount = 0;
  batch.forEach((item, entryIndex) => {
    const target = missing[batchOffset + entryIndex];
    const translated = translations[item.id];
    if (target && typeof translated === "string" && translated.trim()) {
      target.msgstr = translated;
      filledCount++;
    }
  });
  return filledCount;
}

type TranslateMissingEntriesOptions = {
  locale: string;
  localeLabel: string;
  missing: PoEntry[];
  apiKey: string;
  model: string;
  fetchImpl?: typeof fetch;
};

async function _translateMissingEntries(
  args: TranslateMissingEntriesOptions,
): Promise<{ translated: number; remaining: number }> {
  const { locale, localeLabel, missing, apiKey, model, fetchImpl } = args;
  const batches = _buildMissingBatches(missing);
  let translatedCount = 0;
  for (const [batchIdx, batch] of batches.entries()) {
    console.log(
      `  · batch ${batchIdx + 1}/${batches.length} (${batch.length} strings)`,
    );
    const translations = await _translateBatch({
      locale,
      localeLabel,
      entries: batch,
      apiKey,
      model,
      fetchImpl,
    });
    translatedCount += _applyBatchTranslations({
      batch,
      missing,
      batchOffset: batchIdx * BATCH_SIZE,
      translations,
    });
  }
  return {
    translated: translatedCount,
    remaining: missing.length - translatedCount,
  };
}

function _findMissingEntries(
  options: Readonly<{ parsed: ParsedPo; scopes: string[] }>,
): PoEntry[] {
  const { parsed, scopes } = options;
  return parsed.entries.filter((entry) => {
    return (
      entry.msgstr.trim() === "" && PoCatalog.entryMatchesScope(entry, scopes)
    );
  });
}

type ProcessLocaleOptions = {
  locale: string;
  apiKey: string;
  model: string;
  dryRun: boolean;
  scopes: string[];
  fetchImpl?: typeof fetch;
};

async function _processLocale(
  args: ProcessLocaleOptions,
): Promise<{ translated: number; remaining: number }> {
  const { locale, apiKey, model, dryRun, scopes } = args;
  const localeLabel = TARGET_LOCALE_NAMES[locale];
  if (!localeLabel) {
    console.warn(`  · no label registered for ${locale}, skipping`);
    return { translated: 0, remaining: 0 };
  }
  const catalog = await _readLocaleCatalog(locale);
  if (!catalog) {
    return { translated: 0, remaining: 0 };
  }
  const missing = _findMissingEntries({ parsed: catalog.parsed, scopes });
  const scopeNote = scopes.length > 0 ? ` (scopes: ${scopes.join(", ")})` : "";
  console.log(
    `\n[${locale}] ${missing.length} missing of ${catalog.parsed.entries.length} entries${scopeNote}`,
  );
  if (missing.length === 0) {
    return { translated: 0, remaining: 0 };
  }

  const counts = await _translateMissingEntries({
    locale,
    localeLabel,
    missing,
    apiKey,
    model,
    fetchImpl: args.fetchImpl,
  });
  await _writeTranslatedCatalog({
    poPath: catalog.poPath,
    parsed: catalog.parsed,
    translatedCount: counts.translated,
    dryRun,
  });
  return counts;
}

/** Translates missing catalog entries through the configured LLM. */
export const CatalogTranslator = {
  /** Locale names exposed by `CatalogTranslator`. */
  localeNames: TARGET_LOCALE_NAMES,
  /**
   * Call OpenAI Chat Completions and return a `msgid -> translation` map.
   *
   * Exported so tests can stub it out via dependency injection without
   * needing to monkey-patch `globalThis.fetch`.
   */
  translateBatch: _translateBatch,
  /**
   * Translate a single locale: read its .po file, find empty msgstr entries
   * matching the scope filter, hit OpenAI, and write the catalog back.
   *
   * @returns `translated` (count actually filled) and `remaining` (count
   *   still empty within the scope).
   */
  processLocale: _processLocale,
};
