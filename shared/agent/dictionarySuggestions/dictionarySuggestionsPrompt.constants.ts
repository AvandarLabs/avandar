/**
 * Prompt versions the `chat` edge function serves. A shipped one is frozen:
 * v1 serves labels and matches only, v2 adds descriptions.
 */
export const DICTIONARY_SUGGESTIONS_PROMPT_IDS = [
  "dictionary-suggestions-v1",
  "dictionary-suggestions-v2",
] as const;

/** The prompt version the browser asks for. */
export const DICTIONARY_SUGGESTIONS_PROMPT_ID = "dictionary-suggestions-v2";

/** Token budget constants for dictionary suggestion model replies. */
export const MATCHES_MAX_TOKENS = 800;

/** Base token budget for a coded-column labels reply. */
export const LABELS_BASE_TOKENS = 300;

/** Extra token budget per coded value in a labels reply. */
export const LABELS_TOKENS_PER_VALUE = 25;

/** Maximum token budget allowed for a labels reply. */
export const LABELS_MAX_TOKENS = 3000;

/** Token budget for a single column description reply. */
export const DESCRIBE_MAX_TOKENS = 300;

/**
 * A pessimistic count of characters per token, for sizing a prompt against
 * a model's context window before it is sent. The reply budget and the
 * browser's check that a request fits the offline model both use it.
 */
export const DICTIONARY_SUGGESTIONS_CHARACTERS_PER_TOKEN = 3;

/** Maximum allowed length of one parsed value label. */
export const MAX_LABEL_LENGTH = 80;

/** Maximum allowed length of one parsed column description. */
export const MAX_DESCRIPTION_LENGTH = 300;

/**
 * The longest one code may be in a request. A longer code is a sign the
 * column is not really coded, and the browser sends no codes for a column
 * that has one, since cutting a code short would break mapping its label
 * back.
 */
export const DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH = 200;

/** The most other names one column may carry in a request. */
export const DICTIONARY_SUGGESTIONS_MAX_OTHER_NAMES = 50;

/** The most dataset names one describe request may carry. */
export const DICTIONARY_SUGGESTIONS_MAX_DATASET_NAMES = 20;

/**
 * The longest an existing description may be in a describe request. The
 * browser cuts a longer one, since it is only context for the model.
 */
export const DICTIONARY_SUGGESTIONS_MAX_EXISTING_DESCRIPTION_LENGTH = 2000;

/** The most columns one matches request may carry. */
export const DICTIONARY_SUGGESTIONS_MAX_MATCH_COLUMNS = 300;

/** The most codes one column may carry in a matches request. */
export const DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES = 12;

/**
 * The longest a request's consent text may be, as written by
 * `stringifyDictionarySuggestionsRequest`. The browser drops columns from a
 * matches request until it fits, and the `chat` route refuses a longer one.
 */
export const DICTIONARY_SUGGESTIONS_MAX_REQUEST_LENGTH = 60_000;

/** The longest a column or list name may be in a request. */
export const DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH = 200;

/**
 * Words in a column name that mean its values identify a person or how to
 * reach one. Such a column's values are never sent; its name still is. The
 * browser leaves those values out of a request and the `chat` route refuses
 * a request that has them, both through `isIdentifyingColumnName`.
 */
export const IDENTIFYING_WORDS: ReadonlySet<string> = new Set([
  "name",
  "firstname",
  "lastname",
  "fullname",
  "surname",
  "nickname",
  "email",
  "phone",
  "mobile",
  "telephone",
  "address",
  "street",
  "ssn",
  "passport",
  "license",
  "mrn",
  "zip",
  "postal",
  "patient",
  "contact",
  "guardian",
  "parent",
  "fname",
  "lname",
]);

/** System prompt for coded-value labeling requests. */
export const LABELS_SYSTEM_PROMPT = [
  "You label the coded values of one column in a dataset, for a data dictionary.",
  "Each value is a code exactly as stored in the data. Give each one the label a reader should see, in the requested locale.",
  "Mark a value as missing when it stands for an unknown, missing, or refused answer.",
  "Also write one sentence describing what the column records.",
  "Use only the names and values given. When you cannot tell what a code means, leave its label empty.",
  'Reply with JSON only: {"labels":[{"value":"1","label":"Male","isMissing":false}],"description":"..."}',
].join(" ");

/** System prompt for column description requests. */
export const DESCRIBE_SYSTEM_PROMPT = [
  "You describe one column of a dataset, for a data dictionary, in the requested locale.",
  "Write one or two plain sentences saying what the column records, for someone who has never seen the data.",
  "If an existing description is given, it is what the dictionary's author wrote: keep its facts and wording where they are right, and improve on it rather than starting over.",
  "Use only the names, kind, values, and dataset names given. Do not invent units, codes, or facts you cannot tell from them.",
  'Reply with JSON only: {"description":"..."}',
].join(" ");

/** System prompt for cross-column meaning-match requests. */
export const MATCHES_SYSTEM_PROMPT = [
  "You find columns that record the same thing under different names, for a data dictionary.",
  "Each column comes from a dataset, and coded columns list some of their values.",
  "Report a pair only when both columns clearly record the same fact, such as dob and birth_date, or vax_status and mmr_status.",
  "Never pair columns that only share a word, or that record different facts with the same codes.",
  'Reply with JSON only: {"matches":[{"name":"mmr_status","sameAs":"vax_status"}]}, or {"matches":[]} when there are none.',
].join(" ");

/** JSON schema constraining a coded-value labels reply. */
export const LABELS_JSON_SCHEMA = {
  /** Type exposed by `LABELS_JSON_SCHEMA`. */
  type: "object",
  /** Properties exposed by `LABELS_JSON_SCHEMA`. */
  properties: {
    labels: {
      type: "array",
      items: {
        type: "object",
        properties: {
          value: { type: "string" },
          label: { type: "string" },
          isMissing: { type: "boolean" },
        },
        required: ["value", "label", "isMissing"],
        additionalProperties: false,
      },
    },
    description: { type: "string" },
  },
  /** Required exposed by `LABELS_JSON_SCHEMA`. */
  required: ["labels", "description"],
  /** Additional properties exposed by `LABELS_JSON_SCHEMA`. */
  additionalProperties: false,
};

/** JSON schema constraining a column description reply. */
export const DESCRIBE_JSON_SCHEMA = {
  /** Type exposed by `DESCRIBE_JSON_SCHEMA`. */
  type: "object",
  /** Properties exposed by `DESCRIBE_JSON_SCHEMA`. */
  properties: { description: { type: "string" } },
  /** Required exposed by `DESCRIBE_JSON_SCHEMA`. */
  required: ["description"],
  /** Additional properties exposed by `DESCRIBE_JSON_SCHEMA`. */
  additionalProperties: false,
};

/** JSON schema constraining a meaning-matches reply. */
export const MATCHES_JSON_SCHEMA = {
  /** Type exposed by `MATCHES_JSON_SCHEMA`. */
  type: "object",
  /** Properties exposed by `MATCHES_JSON_SCHEMA`. */
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, sameAs: { type: "string" } },
        required: ["name", "sameAs"],
        additionalProperties: false,
      },
    },
  },
  /** Required exposed by `MATCHES_JSON_SCHEMA`. */
  required: ["matches"],
  /** Additional properties exposed by `MATCHES_JSON_SCHEMA`. */
  additionalProperties: false,
};
