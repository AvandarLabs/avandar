import { z } from "zod";
import {
  DESCRIBE_JSON_SCHEMA,
  DESCRIBE_MAX_TOKENS,
  DESCRIBE_SYSTEM_PROMPT,
  DICTIONARY_SUGGESTIONS_CHARACTERS_PER_TOKEN,
  DICTIONARY_SUGGESTIONS_MAX_DATASET_NAMES,
  DICTIONARY_SUGGESTIONS_MAX_EXISTING_DESCRIPTION_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_MATCH_COLUMNS,
  DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES,
  DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_OTHER_NAMES,
  DICTIONARY_SUGGESTIONS_MAX_REQUEST_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH,
  DICTIONARY_SUGGESTIONS_PROMPT_ID,
  DICTIONARY_SUGGESTIONS_PROMPT_IDS,
  IDENTIFYING_WORDS,
  LABELS_BASE_TOKENS,
  LABELS_JSON_SCHEMA,
  LABELS_MAX_TOKENS,
  LABELS_SYSTEM_PROMPT,
  LABELS_TOKENS_PER_VALUE,
  MATCHES_JSON_SCHEMA,
  MATCHES_MAX_TOKENS,
  MATCHES_SYSTEM_PROMPT,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt.constants.ts";
import {
  parseDictionaryDescriptionSuggestion,
  parseDictionaryLabelSuggestions,
  parseDictionaryMeaningMatches,
} from "$/agent/dictionarySuggestions/parseDictionarySuggestionsReply.ts";
import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";

export {
  DICTIONARY_SUGGESTIONS_CHARACTERS_PER_TOKEN,
  DICTIONARY_SUGGESTIONS_MAX_DATASET_NAMES,
  DICTIONARY_SUGGESTIONS_MAX_EXISTING_DESCRIPTION_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_MATCH_COLUMNS,
  DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES,
  DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_OTHER_NAMES,
  DICTIONARY_SUGGESTIONS_MAX_REQUEST_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH,
  DICTIONARY_SUGGESTIONS_PROMPT_ID,
  DICTIONARY_SUGGESTIONS_PROMPT_IDS,
  IDENTIFYING_WORDS,
  parseDictionaryDescriptionSuggestion,
  parseDictionaryLabelSuggestions,
  parseDictionaryMeaningMatches,
};

/**
 * Whether a column's name holds one of `IDENTIFYING_WORDS`, so its values
 * must stay on the device. For example `first_name` or `PatientEmail`.
 */
export function isIdentifyingColumnName(columnName: string): boolean {
  return ColumnProfile.getTokensFromColumnName(columnName).some((token) => {
    return IDENTIFYING_WORDS.has(token);
  });
}

const NameSchema = z
  .string()
  .min(1)
  .max(DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH);
const LocaleSchema = z.string().min(1).max(35);

/**
 * One column of a request, with at most `maxValues` codes. Codes are only
 * allowed on a coded column whose names do not identify people.
 */
function _makeColumnSchema(maxValues: number) {
  return z
    .object({
      name: NameSchema,
      otherNames: z
        .array(NameSchema)
        .max(DICTIONARY_SUGGESTIONS_MAX_OTHER_NAMES),
      kind: z.enum([
        "categorical",
        "ordered",
        "number",
        "date",
        "text",
        "identifier",
      ]),
      values: z
        .array(z.string().max(DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH))
        .max(maxValues),
    })
    .superRefine((column, context) => {
      if (column.values.length === 0) {
        return;
      }
      if (column.kind !== "categorical" && column.kind !== "ordered") {
        context.addIssue({
          code: "custom",
          message: "Only a coded column may send its values.",
          path: ["values"],
        });
      }
      if ([column.name, ...column.otherNames].some(isIdentifyingColumnName)) {
        context.addIssue({
          code: "custom",
          message: "A column named after a person may not send its values.",
          path: ["values"],
        });
      }
    });
}

const SuggestionColumnSchema = _makeColumnSchema(
  ColumnProfile.MAX_LISTED_VALUES,
);

/**
 * What the browser asks the suggestion model for: labels for one coded
 * column, a description of one column, or which columns record the same
 * thing. The `chat` edge route
 * validates request bodies with it, and tells a request too long to consent
 * to from an invalid one with `isDictionarySuggestionsRequestTooLarge`.
 */
export const DictionarySuggestionsRequestSchema = z
  .discriminatedUnion("task", [
    z.object({
      task: z.literal("labels"),
      locale: LocaleSchema,
      column: SuggestionColumnSchema,
    }),
    z.object({
      task: z.literal("describe"),
      locale: LocaleSchema,
      column: SuggestionColumnSchema,
      datasetNames: z
        .array(NameSchema)
        .max(DICTIONARY_SUGGESTIONS_MAX_DATASET_NAMES),
      /** What the user already wrote, or an empty string. */
      description: z
        .string()
        .max(DICTIONARY_SUGGESTIONS_MAX_EXISTING_DESCRIPTION_LENGTH),
    }),
    z.object({
      task: z.literal("matches"),
      locale: LocaleSchema,
      columns: z
        .array(_makeColumnSchema(DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES))
        .min(2)
        .max(DICTIONARY_SUGGESTIONS_MAX_MATCH_COLUMNS),
    }),
  ])
  .superRefine((request, context) => {
    const { length } = stringifyDictionarySuggestionsRequest(request);
    if (length > DICTIONARY_SUGGESTIONS_MAX_REQUEST_LENGTH) {
      context.addIssue({
        code: "custom",
        message: `The request is ${length} characters long, over the ${DICTIONARY_SUGGESTIONS_MAX_REQUEST_LENGTH} allowed.`,
        params: { reason: "too_large" },
      });
    }
  });

/**
 * Whether a failed `DictionarySuggestionsRequestSchema` parse failed
 * because the request is too long, which is checked once the rest of it is
 * valid. A route uses it to answer with its own status, such as a 413.
 */
export function isDictionarySuggestionsRequestTooLarge(
  error: z.ZodError,
): boolean {
  return error.issues.some((issue) => {
    return issue.code === "custom" && issue.params?.reason === "too_large";
  });
}

/**
 * One column as the suggestion model sees it: its name, the other names it
 * goes by, its kind, and its codes when it is coded. Never its rows.
 */
export type DictionarySuggestionColumn = z.infer<typeof SuggestionColumnSchema>;

/** A suggestion request, for either model. */
export type DictionarySuggestionsRequest = z.infer<
  typeof DictionarySuggestionsRequestSchema
>;

/** One message sent to either model. */
export type DictionarySuggestionsMessage = {
  role: "system" | "user";
  content: string;
};

function _toColumnText(
  column: Readonly<DictionarySuggestionColumn>,
): DictionarySuggestionColumn {
  return {
    name: column.name,
    otherNames: [...column.otherNames],
    kind: column.kind,
    values: [...column.values],
  };
}

/**
 * The exact text a consent to send one request covers. The browser hashes
 * it into the consent's ack token and the `chat` route hashes it again to
 * check that token, so its keys are written in one fixed order.
 */
export function stringifyDictionarySuggestionsRequest(
  request: Readonly<DictionarySuggestionsRequest>,
): string {
  if (request.task === "labels") {
    return JSON.stringify({
      task: "labels",
      locale: request.locale,
      column: _toColumnText(request.column),
    });
  }
  if (request.task === "describe") {
    return JSON.stringify({
      task: "describe",
      locale: request.locale,
      column: _toColumnText(request.column),
      datasetNames: [...request.datasetNames],
      description: request.description,
    });
  }
  return JSON.stringify({
    task: "matches",
    locale: request.locale,
    columns: request.columns.map(_toColumnText),
  });
}

/**
 * The most tokens a model may use to reply to one request, online or
 * offline. A labels reply grows with the codes it labels and their length,
 * so its budget does too, up to a cap. A description is a sentence or two,
 * and a matches reply is a short list of pairs.
 */
export function getDictionarySuggestionsMaxTokens(
  request: Readonly<DictionarySuggestionsRequest>,
): number {
  if (request.task === "describe") {
    return DESCRIBE_MAX_TOKENS;
  }
  if (request.task !== "labels") {
    return MATCHES_MAX_TOKENS;
  }
  // The reply repeats every value beside its label, so a long code costs
  // tokens as well as the entry around it.
  const valueTokens = request.column.values.reduce((total, value) => {
    return (
      total +
      LABELS_TOKENS_PER_VALUE +
      Math.ceil(value.length / DICTIONARY_SUGGESTIONS_CHARACTERS_PER_TOKEN)
    );
  }, 0);
  return Math.min(LABELS_BASE_TOKENS + valueTokens, LABELS_MAX_TOKENS);
}

/** Whether the `chat` edge function serves this suggestion prompt version. */
export function isDictionarySuggestionsPromptId(value: string): boolean {
  return (DICTIONARY_SUGGESTIONS_PROMPT_IDS as readonly string[]).includes(
    value,
  );
}

/**
 * Whether a prompt version serves a task. v1 is frozen to labels and
 * matches, so a describe request sent under it is refused.
 */
export function isDictionarySuggestionsTaskServed(
  promptId: string,
  task: DictionarySuggestionsRequest["task"],
): boolean {
  return promptId === "dictionary-suggestions-v1"
    ? task === "labels" || task === "matches"
    : isDictionarySuggestionsPromptId(promptId);
}

function _getPromptInput(
  request: Readonly<DictionarySuggestionsRequest>,
): object {
  if (request.task === "labels") {
    return { column: request.column };
  }
  if (request.task === "describe") {
    return {
      column: request.column,
      datasetNames: request.datasetNames,
      description: request.description,
    };
  }
  return { columns: request.columns };
}

function _getSystemPrompt(task: DictionarySuggestionsRequest["task"]): string {
  if (task === "labels") {
    return LABELS_SYSTEM_PROMPT;
  }
  return task === "describe" ? DESCRIBE_SYSTEM_PROMPT : MATCHES_SYSTEM_PROMPT;
}

/** The messages that ask either model for one request's suggestions. */
export function buildDictionarySuggestionsMessages(
  request: Readonly<DictionarySuggestionsRequest>,
): DictionarySuggestionsMessage[] {
  return [
    { role: "system", content: _getSystemPrompt(request.task) },
    {
      role: "user",
      content: `Locale: ${request.locale}\n${JSON.stringify(_getPromptInput(request))}`,
    },
  ];
}

/**
 * The JSON Schema a model's reply is constrained to, offline and online, so
 * a model cannot return malformed JSON.
 */
export function getDictionarySuggestionsJsonSchema(
  task: DictionarySuggestionsRequest["task"],
): object {
  if (task === "labels") {
    return LABELS_JSON_SCHEMA;
  }
  return task === "describe" ? DESCRIBE_JSON_SCHEMA : MATCHES_JSON_SCHEMA;
}
