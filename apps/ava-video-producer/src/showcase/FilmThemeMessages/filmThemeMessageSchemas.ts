import { z } from "zod";
import {
  VIDEO_THEME_SLUG_PATTERN,
  videoThemeDocumentSchema,
  videoThemePatchSchema,
} from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { filmTextFitIssueSchema } from "./boundFilmTextFitIssues";

/** Maximum number of theme issues carried across window boundaries. */
export const MAX_ISSUES = 100;
/** Maximum length of one serialized issue path. */
export const MAX_ISSUE_PATH_LENGTH = 512;
/** Maximum length of one serialized issue message. */
export const MAX_ISSUE_MESSAGE_LENGTH = 1000;
/** Maximum number of observed token paths reported per usage message. */
export const MAX_TOKEN_PATHS = 4096;
/** Maximum length of one observed token path. */
export const MAX_TOKEN_PATH_LENGTH = 256;

const MAX_FILM_ID_LENGTH = 256;
const MAX_REQUEST_KEY_LENGTH = 512;
const MAX_SIGNATURE_LENGTH = 256;

/** Controls that change a film's look and must name their target film. */
export const FILM_SCOPED_ACTIONS: ReadonlySet<string> = new Set([
  "appearance",
  "theme",
]);

/** Snapshot schema validated when crossing a window boundary. */
export const snapshotSchema = z.strictObject({
  themeId: z.string().regex(VIDEO_THEME_SLUG_PATTERN),
  documents: z.array(videoThemeDocumentSchema).max(8),
  patches: z.array(videoThemePatchSchema).max(4),
  expectedTypographySignature: z.string().max(MAX_SIGNATURE_LENGTH).optional(),
});

const issueSchema = z.strictObject({
  path: z.string().max(MAX_ISSUE_PATH_LENGTH),
  message: z.string().max(MAX_ISSUE_MESSAGE_LENGTH),
});

const requestKeySchema = z.string().max(MAX_REQUEST_KEY_LENGTH);
const signatureSchema = z.string().max(MAX_SIGNATURE_LENGTH);

/** Acknowledgement message schema posted by live film players. */
export const acknowledgementSchema = z.discriminatedUnion("type", [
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

/** Token usage report schema posted by live film players. */
export const tokensUsedSchema = z.strictObject({
  type: z.literal("film-tokens-used"),
  id: z.string(),
  paths: z.array(z.string().max(MAX_TOKEN_PATH_LENGTH)).max(MAX_TOKEN_PATHS),
});

/** Control message schema posted from the gallery to a live film player. */
export const filmControlSchema = z.strictObject({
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
