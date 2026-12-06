import { excludeUndefinedShallow } from "@avandar/utils";
import { z } from "zod";
import {
  VIDEO_THEME_SLUG_PATTERN,
  videoThemePatchSchema,
} from "../../../src/videoTheme/VideoThemeSchemas/VideoThemeSchemas";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/) satisfies z.ZodType;
const optionsSchema = z.strictObject({
  captions: z.boolean().optional(),
  cameraMotion: z.boolean().optional(),
  motionBlur: z.boolean().optional(),
  annotations: z.boolean().optional(),
  schemaVersion: z.literal(1).optional(),
  input: z.unknown().optional(),
  accent: color.optional(),
  background: color.optional(),
  theme: z
    .strictObject({
      id: z.string().regex(VIDEO_THEME_SLUG_PATTERN),
      patch: videoThemePatchSchema.optional(),
      expectedTypographySignature: z.string().min(1).max(128).optional(),
    })
    .optional(),
}) satisfies z.ZodType;

/** The validated options a showcase film request may carry. */
export type FilmOptions = z.infer<typeof optionsSchema>;

/**
 * The options a continuity film's shots take. Colours, sketch roughness, and
 * the camera preset are theme tokens, so they reach the film through `theme`.
 */
function _renderOptions(options: FilmOptions): Record<string, boolean> {
  const { captions, cameraMotion, motionBlur, annotations } = options;
  return excludeUndefinedShallow({
    captions,
    cameraMotion,
    motionBlur,
    annotations,
  });
}

/** Refuses options the film's kind does not take. */
function _assertOptionsFit({
  options,
  isStock,
  isContinuity,
}: Readonly<{
  options: FilmOptions;
  isStock: boolean;
  isContinuity: boolean;
}>): void {
  if (
    !isStock &&
    !isContinuity &&
    Object.keys(options).some((key) => {
      return key !== "captions" && key !== "theme";
    })
  ) {
    throw new Error("Stock options require an Atlas preset");
  }
  if (
    isContinuity &&
    (options.input !== undefined ||
      options.schemaVersion !== undefined ||
      options.accent !== undefined ||
      options.background !== undefined)
  ) {
    throw new Error(
      "Continuity input and colours come from the storyboard and theme",
    );
  }
}

/** Parses and checks the options of a showcase film request. */
export const ShowcaseFilmOptions = {
  /** Parses a raw film request's options, rejecting unknown keys. */
  optionsSchema,
  /** The options a continuity film's shots take, as render flags. */
  renderOptions: _renderOptions,
  /** Refuses options the film's kind does not take. */
  assertOptionsFit: _assertOptionsFit,
};
