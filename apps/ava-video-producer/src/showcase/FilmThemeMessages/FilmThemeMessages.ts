import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { boundFilmTextFitIssues } from "./boundFilmTextFitIssues";
import {
  getIssuesFromThemeError,
  getThemePayloadIssue,
} from "./filmThemeMessageHelpers";
import {
  FILM_SCOPED_ACTIONS,
  MAX_TOKEN_PATH_LENGTH,
  MAX_TOKEN_PATHS,
  acknowledgementSchema,
  filmControlSchema,
  snapshotSchema,
  tokensUsedSchema,
} from "./filmThemeMessageSchemas";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";
import type { FilmTextFitIssue } from "../textFit/filmTextFit.types";
import type { z } from "zod";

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
type ReadyAcknowledgementOptions = {
  id: string;
  hash: string;
  filmFontSignature: string;
  requestKey?: string;
};
type FitErrorOptions = {
  id: string;
  filmFontSignature: string;
  fitIssues: readonly FilmTextFitIssue[];
  requestKey?: string;
};
type FontLoadErrorOptions = {
  id: string;
  filmFontSignature: string;
  requestKey?: string;
};

function _parseVideoThemeSnapshot(value: unknown): VideoThemeSnapshot {
  return snapshotSchema.parse(value);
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

function _makeErrorResult(
  options: Readonly<{
    id: string;
    issues: VideoThemeIssue[];
    requestKey?: string;
  }>,
): FilmThemeAckResult {
  return {
    message: _withRequestKey({
      message: {
        type: "film-theme-error",
        id: options.id,
        issues: options.issues,
      },
      requestKey: options.requestKey,
    }),
  };
}

function _makeAcknowledgementFromTheme(
  options: Readonly<FilmThemeAckInput>,
): FilmThemeAckResult {
  const { id, value, requestKey } = options;
  const payloadIssue = getThemePayloadIssue({
    value,
    unreadableCode: PAYLOAD_UNREADABLE,
    tooLargeCode: PAYLOAD_TOO_LARGE,
  });
  if (payloadIssue) {
    return _makeErrorResult({ id, issues: [payloadIssue], requestKey });
  }
  try {
    const snapshot = _parseVideoThemeSnapshot(value);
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
    return _makeErrorResult({
      id,
      issues: getIssuesFromThemeError({
        error,
        fallbackCode: THEME_UNRESOLVABLE,
      }),
      requestKey,
    });
  }
}

function _makeUnsupportedThemeErrorFromMessage({
  id,
  requestKey,
}: Readonly<{ id: string; requestKey?: string }>): FilmThemeAcknowledgement {
  return _withRequestKey({
    message: {
      type: "film-theme-error",
      id,
      issues: [{ path: "", message: FILM_UNSUPPORTED }],
    },
    requestKey,
  });
}

function _makeReadyAcknowledgementFromTheme(
  options: Readonly<ReadyAcknowledgementOptions>,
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

function _makeFitErrorFromIssues(
  options: Readonly<FitErrorOptions>,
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

function _makeFontLoadErrorFromMessage(
  options: Readonly<FontLoadErrorOptions>,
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

function _makeTokensUsedMessageFromTokens({
  id,
  paths,
}: Readonly<{ id: string; paths: readonly string[] }>): FilmTokensUsedMessage {
  const boundedPaths = paths
    .filter((path) => {
      return path.length <= MAX_TOKEN_PATH_LENGTH;
    })
    .slice(0, MAX_TOKEN_PATHS);
  return { type: "film-tokens-used", id, paths: boundedPaths };
}

function _isFilmThemeAcknowledgement(
  options: Readonly<{ data: unknown; id: string }>,
): options is Readonly<{ data: FilmThemeAcknowledgement; id: string }> {
  const result = acknowledgementSchema.safeParse(options.data);
  return result.success && result.data.id === options.id;
}

function _isFilmTokensUsedMessage(
  options: Readonly<{ data: unknown; id: string }>,
): options is Readonly<{ data: FilmTokensUsedMessage; id: string }> {
  const result = tokensUsedSchema.safeParse(options.data);
  return result.success && result.data.id === options.id;
}

function _parseFilmControlMessage({
  data,
  id,
}: Readonly<{ data: unknown; id: string }>): FilmControl | undefined {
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
  /** Resolves a posted theme control into a snapshot and acknowledgement. */
  makeAcknowledgementFromTheme: _makeAcknowledgementFromTheme,
  /** Refusal posted when a film has no themed composition to apply. */
  makeUnsupportedThemeErrorFromMessage: _makeUnsupportedThemeErrorFromMessage,
  /** Builds a ready acknowledgement once fit and font loading succeed. */
  makeReadyAcknowledgementFromTheme: _makeReadyAcknowledgementFromTheme,
  /** Builds a structured refusal when a draft fails themed text fit. */
  makeFitErrorFromIssues: _makeFitErrorFromIssues,
  /** Builds a refusal when required local fonts fail to load in the player. */
  makeFontLoadErrorFromMessage: _makeFontLoadErrorFromMessage,
  /** Builds a bounded token-usage message as a live film reads tokens. */
  makeTokensUsedMessageFromTokens: _makeTokensUsedMessageFromTokens,
  /** Whether a posted message is a theme acknowledgement for this film. */
  isFilmThemeAcknowledgement: _isFilmThemeAcknowledgement,
  /** Whether a posted message is a usage report for this film. */
  isFilmTokensUsedMessage: _isFilmTokensUsedMessage,
  /** Reads a control message posted to the live player for film `id`. */
  parseFilmControlMessage: _parseFilmControlMessage,
};
