import { prop } from "@avandar/utils";
import {
  buildDictionarySuggestionsMessages,
  DICTIONARY_SUGGESTIONS_CHARACTERS_PER_TOKEN,
  DICTIONARY_SUGGESTIONS_MAX_DATASET_NAMES,
  DICTIONARY_SUGGESTIONS_MAX_EXISTING_DESCRIPTION_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_MATCH_COLUMNS,
  DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES,
  DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_OTHER_NAMES,
  DICTIONARY_SUGGESTIONS_MAX_REQUEST_LENGTH,
  DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH,
  getDictionarySuggestionsMaxTokens,
  isIdentifyingColumnName,
  stringifyDictionarySuggestionsRequest,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { OFFLINE_CHAT_CONTEXT_WINDOW_SIZE } from "@/stores/OfflineChatEngineStore/createLocalModelRuntime/offlineChatContextWindow";
import type {
  DictionarySuggestionColumn,
  DictionarySuggestionsRequest,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type {
  DictionaryMatchColumn,
  DictionarySuggestionModel,
  LabelsBlockReason,
} from "./DictionarySuggestions.types";

type LabelsRequestOptions = Readonly<{
  proposal: DictionaryProposal.T;
  codeList: DictionaryProposal.CodeList;
  locale: string;
  model: DictionarySuggestionModel;
}>;

type LabelsRequestCheck =
  | { type: "ready"; request: DictionarySuggestionsRequest }
  | { type: "blocked"; reason: LabelsBlockReason };

function _canSendValues({
  entries,
  allNames,
}: {
  entries: ReadonlyArray<Readonly<DictionaryProposal.Entry>>;
  allNames: readonly string[];
}): boolean {
  return (
    entries.every((entry) => {
      return (
        DataDictionary.isCodedKind(entry.kind) &&
        [...entry.columns, ...entry.suggestedColumns].every(
          ColumnProfile.isCodedColumn,
        )
      );
    }) && !allNames.some(isIdentifyingColumnName)
  );
}

function _areValuesShortEnough(values: readonly string[]): boolean {
  return values.every((value) => {
    return value.length <= DICTIONARY_SUGGESTIONS_MAX_VALUE_LENGTH;
  });
}

function _makeColumn({
  entry,
  values,
}: {
  entry: Readonly<DictionaryProposal.Entry>;
  values: string[];
}): DictionarySuggestionColumn {
  const otherNames = DictionaryProposal.getColumnNames(entry).filter((name) => {
    return name !== entry.name;
  });
  return {
    name: entry.name,
    otherNames: otherNames.slice(0, DICTIONARY_SUGGESTIONS_MAX_OTHER_NAMES),
    kind: entry.kind,
    values,
  };
}

function _fitsModel({
  request,
  model,
}: {
  request: Readonly<DictionarySuggestionsRequest>;
  model: DictionarySuggestionModel;
}): boolean {
  if (model !== "on_device") {
    return (
      stringifyDictionarySuggestionsRequest(request).length <=
      DICTIONARY_SUGGESTIONS_MAX_REQUEST_LENGTH
    );
  }
  const characters = buildDictionarySuggestionsMessages(request).reduce(
    (total, message) => {
      return total + message.content.length;
    },
    0,
  );
  return (
    Math.ceil(characters / DICTIONARY_SUGGESTIONS_CHARACTERS_PER_TOKEN) +
      getDictionarySuggestionsMaxTokens(request) <=
    OFFLINE_CHAT_CONTEXT_WINDOW_SIZE
  );
}

function _capMatchValues({
  request,
  limit,
}: {
  request: Extract<DictionarySuggestionsRequest, { task: "matches" }>;
  limit: number;
}): Extract<DictionarySuggestionsRequest, { task: "matches" }> {
  return {
    ...request,
    columns: request.columns.map((column) => {
      return { ...column, values: column.values.slice(0, limit) };
    }),
  };
}

function _fitMatchesRequest({
  request,
  model,
}: {
  request: Extract<DictionarySuggestionsRequest, { task: "matches" }>;
  model: DictionarySuggestionModel;
}): DictionarySuggestionsRequest | undefined {
  if (request.columns.length < 2) {
    return undefined;
  }
  if (_fitsModel({ request, model })) {
    return request;
  }
  const mostValues = Math.max(
    ...request.columns.map((column) => {
      return column.values.length;
    }),
  );
  if (model === "on_device" && mostValues > 0) {
    return _fitMatchesRequest({
      request: _capMatchValues({ request, limit: mostValues - 1 }),
      model,
    });
  }
  return _fitMatchesRequest({
    request: { ...request, columns: request.columns.slice(0, -1) },
    model,
  });
}

function _checkLabelsRequestFromCodeList(
  options: LabelsRequestOptions,
): LabelsRequestCheck {
  const entries = options.proposal.entries.filter((entry) => {
    return options.codeList.entryKeys.includes(entry.key);
  });
  const [first] = entries;
  const names = [
    ...new Set(entries.flatMap(DictionaryProposal.getColumnNames)),
  ];
  if (!first || names.some(isIdentifyingColumnName)) {
    return { type: "blocked", reason: "personal" };
  }
  const values = options.codeList.values
    .map(prop("value"))
    .slice(0, ColumnProfile.MAX_LISTED_VALUES);
  const column =
    entries.length > 1
      ? {
          ..._makeColumn({ entry: first, values }),
          name: options.codeList.name.slice(
            0,
            DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH,
          ),
          otherNames: names.slice(0, DICTIONARY_SUGGESTIONS_MAX_OTHER_NAMES),
        }
      : _makeColumn({ entry: first, values });
  const request: DictionarySuggestionsRequest = {
    task: "labels",
    locale: options.locale,
    column,
  };
  if (!_canSendValues({ entries, allNames: [column.name, ...names] })) {
    return { type: "blocked", reason: "personal" };
  }
  if (!_areValuesShortEnough(values)) {
    return { type: "blocked", reason: "code_too_long" };
  }
  return _fitsModel({ request, model: options.model })
    ? { type: "ready", request }
    : { type: "blocked", reason: "too_large_for_model" };
}

function _getDatasetNames(entry: Readonly<DictionaryProposal.Entry>): string[] {
  const names = DictionaryProposal.getColumns(entry).map((column) => {
    return column.datasetName.slice(0, DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH);
  });
  return [...new Set(names)].slice(0, DICTIONARY_SUGGESTIONS_MAX_DATASET_NAMES);
}

function _getWrittenDescription(
  entry: Readonly<DictionaryProposal.Entry>,
): string {
  return entry.isDescriptionSuggested
    ? ""
    : entry.description
        .trim()
        .slice(0, DICTIONARY_SUGGESTIONS_MAX_EXISTING_DESCRIPTION_LENGTH);
}

function _getMatchColumnKind(
  column: Readonly<DictionaryMatchColumn>,
): DataDictionaryEntry.Kind {
  if (column.profile) {
    return ColumnProfile.getEntryKind(column.profile);
  }
  if (column.dataType === "date" || column.dataType === "timestamp") {
    return "date";
  }
  return column.dataType === "bigint" || column.dataType === "double"
    ? "number"
    : "text";
}

function _getMatchColumnValues(
  column: Readonly<DictionaryMatchColumn>,
): string[] {
  const { profile } = column;
  if (
    !profile ||
    !ColumnProfile.isCodedColumn(profile) ||
    [column.name, profile.columnName].some(isIdentifyingColumnName)
  ) {
    return [];
  }
  const values = (profile.values ?? [])
    .slice(0, DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES)
    .map(prop("value"));
  return _areValuesShortEnough(values) ? values : [];
}

/** Builds a labels request for a code list, or undefined if blocked. */
export function makeLabelsRequestFromCodeList(
  options: LabelsRequestOptions,
): DictionarySuggestionsRequest | undefined {
  const check = _checkLabelsRequestFromCodeList(options);
  return check.type === "ready" ? check.request : undefined;
}

/** Returns why a code list cannot request labels, or undefined if allowed. */
export function getLabelsBlockReason(
  options: LabelsRequestOptions,
): LabelsBlockReason | undefined {
  const check = _checkLabelsRequestFromCodeList(options);
  return check.type === "blocked" ? check.reason : undefined;
}

/** Builds a description request for one dictionary proposal entry. */
export function makeDescribeRequestFromEntry(
  options: Readonly<{
    entry: DictionaryProposal.Entry;
    locale: string;
  }>,
): DictionarySuggestionsRequest {
  const { entry } = options;
  const allNames = [entry.name, ...DictionaryProposal.getColumnNames(entry)];
  const values = DictionaryProposal.getValuesSeen(entry)
    .slice(0, DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES)
    .map(prop("value"));
  const canSendValues =
    _canSendValues({ entries: [entry], allNames }) &&
    _areValuesShortEnough(values);
  return {
    task: "describe",
    locale: options.locale,
    column: _makeColumn({ entry, values: canSendValues ? values : [] }),
    datasetNames: _getDatasetNames(entry),
    description: _getWrittenDescription(entry),
  };
}

/** Builds a meaning-match suggestion request from a multi-dataset proposal. */
export function makeMatchesRequestFromProposal(
  options: Readonly<{
    proposal: DictionaryProposal.T;
    locale: string;
    model: DictionarySuggestionModel;
  }>,
): DictionarySuggestionsRequest | undefined {
  // A meaning match only ever joins columns of two different datasets.
  if (DictionaryProposal.getDatasetIds(options.proposal).length < 2) {
    return undefined;
  }
  const columns = options.proposal.entries
    .filter(prop("isIncluded"))
    .slice(0, DICTIONARY_SUGGESTIONS_MAX_MATCH_COLUMNS)
    .map((entry) => {
      const column = _makeColumn({ entry, values: [] });
      const allNames = [
        entry.name,
        ...DictionaryProposal.getColumnNames(entry),
      ];
      const values = DictionaryProposal.getValuesSeen(entry)
        .slice(0, DICTIONARY_SUGGESTIONS_MAX_MATCH_VALUES)
        .map(prop("value"));
      return {
        ...column,
        values:
          _canSendValues({ entries: [entry], allNames }) &&
          _areValuesShortEnough(values)
            ? values
            : [],
      };
    });
  return _fitMatchesRequest({
    request: { task: "matches", locale: options.locale, columns },
    model: options.model,
  });
}

/** Builds a meaning-match request from arbitrary profiled columns. */
export function makeMatchesRequestFromColumns(
  options: Readonly<{
    columns: readonly DictionaryMatchColumn[];
    locale: string;
    model: DictionarySuggestionModel;
  }>,
): DictionarySuggestionsRequest | undefined {
  const columns = options.columns
    .filter((column) => {
      return (
        column.name.length > 0 &&
        column.name.length <= DICTIONARY_SUGGESTIONS_MAX_NAME_LENGTH
      );
    })
    .slice(0, DICTIONARY_SUGGESTIONS_MAX_MATCH_COLUMNS)
    .map((column) => {
      return {
        name: column.name,
        otherNames: [],
        kind: _getMatchColumnKind(column),
        values: _getMatchColumnValues(column),
      };
    });
  return _fitMatchesRequest({
    request: { task: "matches", locale: options.locale, columns },
    model: options.model,
  });
}
