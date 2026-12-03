import { z } from "zod";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_LABEL_LENGTH,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt.constants.ts";
import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal.ts";

const LabelsReplySchema = z.object({
  labels: z
    .array(
      z.object({
        value: z.coerce.string(),
        label: z.string(),
        isMissing: z.boolean().catch(false),
      }),
    )
    .catch([]),
  description: z.string().catch(""),
});

const DescriptionReplySchema = z.object({
  description: z.string().catch(""),
});

const MatchesReplySchema = z.object({
  matches: z
    .array(z.object({ name: z.string(), sameAs: z.string() }))
    .catch([]),
});

function _readJsonObject(reply: string): unknown {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) {
    return undefined;
  }
  try {
    return JSON.parse(reply.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/**
 * The labels in a model's reply, for the values that list holds only, each
 * under its spelling in `values` and labeled once, with empty labels
 * dropped and long ones cut. Undefined when the reply holds no readable
 * JSON.
 */
export function parseDictionaryLabelSuggestions(
  reply: string,
  values: readonly string[],
): DictionaryProposal.LabelSuggestions | undefined {
  const parsed = LabelsReplySchema.safeParse(_readJsonObject(reply));
  if (!parsed.success) {
    return undefined;
  }
  // Each code by the key it compares by, so a reply's `1` finds a stored
  // `01`. The label goes back under the stored spelling, once per code.
  const storedValues = new Map(
    [...values].reverse().map((value) => {
      return [ColumnProfile.getComparisonKey(value), value];
    }),
  );
  const labeledKeys = new Set<string>();
  const labels = parsed.data.labels.flatMap((item) => {
    const key = ColumnProfile.getComparisonKey(item.value);
    const value = storedValues.get(key);
    const label = item.label.trim().slice(0, MAX_LABEL_LENGTH);
    if (value === undefined || label === "" || labeledKeys.has(key)) {
      return [];
    }
    labeledKeys.add(key);
    return [{ value, label, isMissing: item.isMissing }];
  });
  const description = parsed.data.description
    .trim()
    .slice(0, MAX_DESCRIPTION_LENGTH);
  return { labels, description };
}

/**
 * The description in a model's reply, trimmed and cut to the cap. Undefined
 * when the reply holds no readable JSON or the description is blank.
 */
export function parseDictionaryDescriptionSuggestion(
  reply: string,
): string | undefined {
  const parsed = DescriptionReplySchema.safeParse(_readJsonObject(reply));
  if (!parsed.success) {
    return undefined;
  }
  const description = parsed.data.description
    .trim()
    .slice(0, MAX_DESCRIPTION_LENGTH);
  return description === "" ? undefined : description;
}

/**
 * The meaning matches in a model's reply between two different entries it
 * was asked about. Undefined when the reply holds no readable JSON.
 */
export function parseDictionaryMeaningMatches(
  reply: string,
  names: readonly string[],
): DictionaryProposal.MeaningMatch[] | undefined {
  const parsed = MatchesReplySchema.safeParse(_readJsonObject(reply));
  if (!parsed.success) {
    return undefined;
  }
  const knownNames = new Set(names);
  return parsed.data.matches
    .filter((match) => {
      return (
        knownNames.has(match.name) &&
        knownNames.has(match.sameAs) &&
        match.name !== match.sameAs
      );
    })
    .map((match) => {
      return { name: match.name, sameAs: match.sameAs };
    });
}
