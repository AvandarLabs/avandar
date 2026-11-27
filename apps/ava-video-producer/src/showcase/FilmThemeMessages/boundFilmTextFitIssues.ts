import { z } from "zod";
import type { FilmTextFitIssue } from "../textFit/filmTextFit.types";

const MAX_TEXT_LENGTH = 512;
const MAX_FIELD_PATH_SEGMENTS = 32;
const MAX_FIT_ISSUES = 100;

const FILM_TEXT_FIT_REASONS = [
  "invalid-input",
  "unsupported-instance",
  "unsupported-feature",
  "unsupported-geometry",
  "unsupported-numeric-domain",
  "unsupported-sequence",
  "missing-glyph",
  "word-overflow",
  "line-overflow",
  "height-overflow",
  "line-overlap",
  "limit-exceeded",
  "stage-fit",
  "caption-fit",
  "invalid-storyboard",
] as const satisfies ReadonlyArray<FilmTextFitIssue["reason"]>;

/** Bounded schema for fit diagnostics sent across player window boundaries. */
export const filmTextFitIssueSchema = z.strictObject({
  item: z.string().max(MAX_TEXT_LENGTH),
  scopePath: z.string().max(MAX_TEXT_LENGTH),
  slotId: z.string().max(MAX_TEXT_LENGTH),
  field: z.string().max(MAX_TEXT_LENGTH),
  fieldPath: z
    .array(z.union([z.string().max(128), z.number().int()]))
    .max(MAX_FIELD_PATH_SEGMENTS),
  tokenPath: z.string().max(MAX_TEXT_LENGTH),
  fontId: z.string().max(128),
  instanceId: z.string().max(128),
  reason: z.enum(FILM_TEXT_FIT_REASONS),
  message: z.string().max(1000),
  required: z.number().finite().optional(),
  available: z.number().finite().optional(),
  offendingText: z.string().max(MAX_TEXT_LENGTH).optional(),
  codePoint: z.number().int().nonnegative().optional(),
});

/** Bounds structured fit issues before posting them to the parent gallery. */
export function boundFilmTextFitIssues(
  issues: readonly FilmTextFitIssue[],
): FilmTextFitIssue[] {
  return issues.slice(0, MAX_FIT_ISSUES).map((issue) => {
    return {
      item: issue.item.slice(0, MAX_TEXT_LENGTH),
      scopePath: issue.scopePath.slice(0, MAX_TEXT_LENGTH),
      slotId: issue.slotId.slice(0, MAX_TEXT_LENGTH),
      field: issue.field.slice(0, MAX_TEXT_LENGTH),
      fieldPath: issue.fieldPath.slice(0, MAX_FIELD_PATH_SEGMENTS),
      tokenPath: issue.tokenPath.slice(0, MAX_TEXT_LENGTH),
      fontId: issue.fontId.slice(0, 128),
      instanceId: issue.instanceId.slice(0, 128),
      reason: issue.reason,
      message: issue.message.slice(0, 1000),
      ...(issue.required === undefined ? {} : { required: issue.required }),
      ...(issue.available === undefined ? {} : { available: issue.available }),
      ...(issue.offendingText === undefined
        ? {}
        : { offendingText: issue.offendingText.slice(0, MAX_TEXT_LENGTH) }),
      ...(issue.codePoint === undefined ? {} : { codePoint: issue.codePoint }),
    };
  });
}
