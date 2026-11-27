import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";
import type { storyboardStructureSchema } from "../storyboardStructureSchema";
import type { z } from "zod";

/** The validated structure supplied to cross-field storyboard checks. */
export type StoryboardPlan = z.infer<typeof storyboardStructureSchema>;

/** One authored scene with its scene-specific payload. */
export type StoryboardShot = StoryboardPlan["shots"][number];

/** Reports one validation message in its authored check order. */
export type StoryboardIssue = (message: string) => void;

/** Render-time caption overrides shared with StoryFilm and CaptionOverlay. */
export type StoryboardCaptionOptions = Readonly<{
  fontSize?: number;
  bottom?: number;
  borderWidth?: number;
}>;

/** Scoped theme and render options threaded into storyboard validators. */
export type StoryboardValidationOptions = Readonly<{
  theme?: Readonly<ResolvedVideoTheme>;
  themeSource?: VideoThemeSource;
  captionOptions?: StoryboardCaptionOptions;
}>;
