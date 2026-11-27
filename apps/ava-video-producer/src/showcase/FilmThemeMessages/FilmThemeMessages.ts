import { z, ZodError } from "zod";
import { VideoThemeError } from "../../videoTheme/VideoThemeError";
import {
  VIDEO_THEME_MAX_BYTES,
  VIDEO_THEME_SLUG_PATTERN,
  videoThemeDocumentSchema,
  videoThemePatchSchema,
} from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  boundFilmTextFitIssues,
  filmTextFitIssueSchema,
} from "./filmThemeFitMessageHelpers";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "../textFit/filmTextFit.types";

const MAX_ISSUES = 100;
const MAX_ISSUE_PATH_LENGTH = 512;
const MAX_ISSUE_MESSAGE_LENGTH = 1000;
const MAX_TOKEN_PATHS = 4096;
const MAX_TOKEN_PATH_LENGTH = 256;
const MAX_FILM_ID_LENGTH = 256;
const MAX_REQUEST_KEY_LENGTH = 512;
const MAX_SIGNATURE_LENGTH = 256;
/**
 * Controls that change a film's look, so they must name the film they target.
 */
const FILM_SCOPED_ACTIONS: ReadonlySet<string> = new Set([
  "appearance",
  "theme",
]);
/** Issue messages for failures that carry no theme issue of their own. */
export const FILM_REFUSAL_CODES = [
  "payload-too-large",
  "payload-unreadable",
  "theme-unresolvable",
  "film-unsupported",
  "text-fit-failed",
  "font-load-failed",
] as const;
const [
  PAYLOAD_TOO_LARGE,
  PAYLOAD_UNREADABLE,
  THEME_UNRESOLVABLE,
  FILM_UNSUPPORTED,
  TEXT_FIT_FAILED,
  FONT_LOAD_FAILED,
] = FILM_REFUSAL_CODES;
const snapshotSchema = z.strictObject({
  themeId: z.string().regex(VIDEO_THEME_SLUG_PATTERN),
  documents: z.array(videoThemeDocumentSchema).max(8),
  patches: z.array(videoThemePatchSchema).max(4),
  expectedTypographySignature: z.string().max(MAX_SIGNATURE_LENGTH).optional(),
});
const issueSchema = z.strictObject({
  path: z.string().max(MAX_ISSUE_PATH_LENGTH),
  message: z.string().max(MAX_ISSUE_MESSAGE_LENGTH),
});
/** Names the theme request a control carries, so the answer can echo it. */
const requestKeySchema = z.string().max(MAX_REQUEST_KEY_LENGTH);
const signatureSchema = z.string().max(MAX_SIGNATURE_LENGTH);
const acknowledgementSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("film-theme"),
    id: z.string(),
    hash: z.string(),
    requestKey: requestKeySchema.optional(),
    filmFontSignature: signatureSchema.optional(),
    fitOk: z.boolean().optional(),
    fontsReady: z.boolean().optional(),
  }),
  z.strictObject({
    type: z.literal("film-theme-error"),
    id: z.string(),
    issues: z.array(issueSchema).max(MAX_ISSUES),
    requestKey: requestKeySchema.optional(),
    filmFontSignature: signatureSchema.optional(),
    fitIssues: z.array(filmTextFitIssueSchema).max(MAX_ISSUES).optional(),
  }),
]);
const tokensUsedSchema = z.strictObject({
  type: z.literal("film-tokens-used"),
  id: z.string(),
  paths: z.array(z.string().max(MAX_TOKEN_PATH_LENGTH)).max(MAX_TOKEN_PATHS),
});
const filmControlSchema = z.strictObject({
  type: z.literal("film-control"),
  id: z.string().max(MAX_FILM_ID_LENGTH).optional(),
  action: z.enum([
    "play",
    "pause",
    "replay",
    "seek",
    "speed",
    "loop",
    "appearance",
    "theme",
    "options",
  ]),
  value: z.unknown().optional(),
  requestKey: requestKeySchema.optional(),
});
/** A control the gallery posts to the live player, without its envelope. */
export type FilmControl = Readonly<{
  action: z.infer<typeof filmControlSchema>["action"];
  value: unknown;
  /** The theme request the control was sent for, echoed in the answer. */
  requestKey?: string;
}>;
/**
 * The live player's answer to a theme: the resolved hash, or why it refused.
 */
export type FilmThemeAcknowledgement = Readonly<
  z.infer<typeof acknowledgementSchema>
>;
/** The tokens a live film has read so far. */
export type FilmTokensUsedMessage = Readonly<z.infer<typeof tokensUsedSchema>>;
type FilmThemeAckInput = { id: string; value: unknown; requestKey?: string };
type FilmThemeAckResult = {
  snapshot?: VideoThemeSnapshot;
  message: FilmThemeAcknowledgement;
};

/**
 * Validates a snapshot that crossed a window boundary. Throws a `ZodError`
 * on any problem.
 */
function _parseVideoThemeSnapshot(value: unknown): VideoThemeSnapshot {
  return snapshotSchema.parse(value);
}
/**
 * The serialized size of a payload in bytes, or undefined if it cannot be
 * serialized.
 */
function _byteLengthOf(value: unknown): number | undefined {
  try {
    return new TextEncoder().encode(JSON.stringify(value) ?? "").byteLength;
  } catch {
    return undefined;
  }
}
function _boundIssues(issues: readonly VideoThemeIssue[]): VideoThemeIssue[] {
  return issues.slice(0, MAX_ISSUES).map((issue) => {
    return {
      path: issue.path.slice(0, MAX_ISSUE_PATH_LENGTH),
      message: issue.message.slice(0, MAX_ISSUE_MESSAGE_LENGTH),
    };
  });
}
function _issuesFromError(error: unknown): VideoThemeIssue[] {
  if (error instanceof VideoThemeError) {
    return _boundIssues(error.issues);
  }
  if (error instanceof ZodError) {
    return _boundIssues(
      error.issues.map((issue) => {
        return {
          path: issue.path.map(String).join("."),
          message: issue.message,
        };
      }),
    );
  }
  return [{ path: "", message: THEME_UNRESOLVABLE }];
}
/**
 * Why a payload is refused before parsing, or undefined if its size is fine.
 */
function _payloadIssue(value: unknown): VideoThemeIssue | undefined {
  const byteLength = _byteLengthOf(value);
  if (byteLength === undefined) {
    return { path: "", message: PAYLOAD_UNREADABLE };
  }
  return byteLength > VIDEO_THEME_MAX_BYTES
    ? { path: "", message: PAYLOAD_TOO_LARGE }
    : undefined;
}
function _withRequestKey({
  message,
  requestKey,
}: Readonly<{
  message: FilmThemeAcknowledgement;
  requestKey: string | undefined;
}>): FilmThemeAcknowledgement {
  return requestKey === undefined ? message : { ...message, requestKey };
}
/**
 * What the live player does with a `theme` message: the snapshot to apply
 * when it resolves, and the acknowledgement to post back either way. The
 * acknowledgement echoes `requestKey`, so the gallery knows which request a
 * refusal answers even when a newer one has been sent since.
 */
function _makeAcknowledgementFromTheme(
  options: Readonly<FilmThemeAckInput>,
): FilmThemeAckResult {
  const { id, value, requestKey } = options;
  const payloadIssue = _payloadIssue(value);
  if (payloadIssue) {
    return {
      message: _withRequestKey({
        message: { type: "film-theme-error", id, issues: [payloadIssue] },
        requestKey,
      }),
    };
  }
  try {
    const snapshot = _parseVideoThemeSnapshot(value);
    // The film root resolves with the film id as its override scope, so the
    // hash matches the picture.
    const { hash } = VideoThemeSnapshots.toResolvedTheme({
      snapshot,
      overrideIds: [id],
    });
    return {
      snapshot,
      message: _withRequestKey({
        message: { type: "film-theme", id, hash },
        requestKey,
      }),
    };
  } catch (error) {
    return {
      message: _withRequestKey({
        message: {
          type: "film-theme-error",
          id,
          issues: _issuesFromError(error),
        },
        requestKey,
      }),
    };
  }
}
/**
 * The refusal the live player posts when its film has no themed composition
 * to apply a theme to, so the gallery stops waiting for a hash.
 */
function _makeUnsupportedThemeErrorFromMessage({
  id,
  requestKey,
}: Readonly<{
  id: string;
  requestKey?: string;
}>): FilmThemeAcknowledgement {
  return _withRequestKey({
    message: {
      type: "film-theme-error",
      id,
      issues: [{ path: "", message: FILM_UNSUPPORTED }],
    },
    requestKey,
  });
}
/** Builds a ready theme acknowledgement once fit and font loading succeed. */
function _makeReadyAcknowledgementFromTheme(
  options: Readonly<{
    id: string;
    hash: string;
    filmFontSignature: string;
    requestKey?: string;
  }>,
): FilmThemeAcknowledgement {
  return _withRequestKey({
    message: {
      type: "film-theme",
      id: options.id,
      hash: options.hash,
      filmFontSignature: options.filmFontSignature,
      fitOk: true,
      fontsReady: true,
    },
    requestKey: options.requestKey,
  });
}
/** Builds a structured refusal when a draft fails themed text fit. */
function _makeFitErrorFromIssues(
  options: Readonly<{
    id: string;
    filmFontSignature: string;
    fitIssues: readonly FilmTextFitIssue[];
    requestKey?: string;
  }>,
): FilmThemeAcknowledgement {
  return _withRequestKey({
    message: {
      type: "film-theme-error",
      id: options.id,
      filmFontSignature: options.filmFontSignature,
      issues: [{ path: "", message: TEXT_FIT_FAILED }],
      fitIssues: boundFilmTextFitIssues(options.fitIssues),
    },
    requestKey: options.requestKey,
  });
}
/** Builds a refusal when required local fonts fail to load in the player. */
function _makeFontLoadErrorFromMessage(
  options: Readonly<{
    id: string;
    filmFontSignature: string;
    requestKey?: string;
  }>,
): FilmThemeAcknowledgement {
  return _withRequestKey({
    message: {
      type: "film-theme-error",
      id: options.id,
      filmFontSignature: options.filmFontSignature,
      issues: [{ path: "", message: FONT_LOAD_FAILED }],
    },
    requestKey: options.requestKey,
  });
}
/**
 * The usage message the live player posts as its film reads tokens. It
 * keeps within the limits the gallery checks: overlong paths are dropped and
 * the list stops at the path cap, so one bad path never voids the report.
 */
function _makeTokensUsedMessageFromTokens({
  id,
  paths,
}: Readonly<{
  id: string;
  paths: readonly string[];
}>): FilmTokensUsedMessage {
  const boundedPaths = paths
    .filter((path) => {
      return path.length <= MAX_TOKEN_PATH_LENGTH;
    })
    .slice(0, MAX_TOKEN_PATHS);
  return { type: "film-tokens-used", id, paths: boundedPaths };
}
/** Whether a posted message is a theme acknowledgement for this film. */
function _isFilmThemeAcknowledgement(
  options: Readonly<{ data: unknown; id: string }>,
): options is Readonly<{ data: FilmThemeAcknowledgement; id: string }> {
  const result = acknowledgementSchema.safeParse(options.data);
  return result.success && result.data.id === options.id;
}
/** Whether a posted message is a usage report for this film. */
function _isFilmTokensUsedMessage(
  options: Readonly<{ data: unknown; id: string }>,
): options is Readonly<{ data: FilmTokensUsedMessage; id: string }> {
  const result = tokensUsedSchema.safeParse(options.data);
  return result.success && result.data.id === options.id;
}
/**
 * Reads a control message posted to the live player for film `id`. Returns
 * undefined for anything malformed or meant for another film. Transport
 * controls may omit the film id; appearance and theme controls must name it.
 * The value is left unparsed for the handler of its action.
 */
function _parseFilmControlMessage({
  data,
  id,
}: Readonly<{
  data: unknown;
  id: string;
}>): FilmControl | undefined {
  const result = filmControlSchema.safeParse(data);
  if (!result.success) {
    return undefined;
  }
  const message = result.data;
  const isForThisFilm =
    message.id === undefined
      ? !FILM_SCOPED_ACTIONS.has(message.action)
      : message.id === id;
  if (!isForThisFilm) {
    return undefined;
  }
  return message.requestKey === undefined
    ? { action: message.action, value: message.value }
    : {
        action: message.action,
        value: message.value,
        requestKey: message.requestKey,
      };
}

/** Validates messages between live film players and their theme controls. */
export const FilmThemeMessages = {
  /** Validates a snapshot that crossed a window boundary. */
  parseVideoThemeSnapshot: _parseVideoThemeSnapshot,
  /**
   * What the live player does with a `theme` message: the snapshot to apply
   * when it resolves, and the acknowledgement to post back either way.
   */
  makeAcknowledgementFromTheme: _makeAcknowledgementFromTheme,
  /**
   * The refusal the live player posts when its film has no themed composition
   * to apply a theme to, so the gallery stops waiting for a hash.
   */
  makeUnsupportedThemeErrorFromMessage: _makeUnsupportedThemeErrorFromMessage,
  /** Builds a ready acknowledgement once fit and font loading succeed. */
  makeReadyAcknowledgementFromTheme: _makeReadyAcknowledgementFromTheme,
  /** Builds a structured refusal when a draft fails themed text fit. */
  makeFitErrorFromIssues: _makeFitErrorFromIssues,
  /** Builds a refusal when required local fonts fail to load in the player. */
  makeFontLoadErrorFromMessage: _makeFontLoadErrorFromMessage,
  /** The usage message the live player posts as its film reads tokens. */
  makeTokensUsedMessageFromTokens: _makeTokensUsedMessageFromTokens,
  /** Whether a posted message is a theme acknowledgement for this film. */
  isFilmThemeAcknowledgement: _isFilmThemeAcknowledgement,
  /** Whether a posted message is a usage report for this film. */
  isFilmTokensUsedMessage: _isFilmTokensUsedMessage,
  /** Reads a control message posted to the live player for film `id`. */
  parseFilmControlMessage: _parseFilmControlMessage,
};
